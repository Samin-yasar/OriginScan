/*
 * OriginScan — PWA Integration Module
 * Copyright (C) 2025 Samin Yasar [https://github.com/Samin-yasar]
 *
 * Handles:
 *   - beforeinstallprompt  → custom "Install App" banner
 *   - SW update detection  → "New version available" toast with one-click reload
 *   - Network status       → online/offline banner sync
 *   - appinstalled event   → hide the install banner after install
 *   - ?action=scan         → deep-link shortcut support
 */

// ── Constants ──────────────────────────────────────────────────────────────

const INSTALL_DISMISSED_KEY = 'originscan_install_dismissed';
const INSTALL_COOLDOWN_MS   = 3 * 24 * 60 * 60 * 1000; // 3 days

// ── State ──────────────────────────────────────────────────────────────────

let _deferredPrompt = null;
let _swRegistration = null;

// ── Install Banner ─────────────────────────────────────────────────────────

/**
 * Inject the install banner HTML once and attach event listeners.
 */
function _createInstallBanner() {
  if (document.getElementById('pwa-install-banner')) return;

  const banner = document.createElement('div');
  banner.id = 'pwa-install-banner';
  banner.className = 'pwa-install-banner';
  banner.setAttribute('role', 'complementary');
  banner.setAttribute('aria-label', 'Install OriginScan app');
  banner.innerHTML = `
    <div class="pwa-install-inner">
      <div class="pwa-install-icon" aria-hidden="true">
        <i class="fas fa-mobile-alt"></i>
      </div>
      <div class="pwa-install-text">
        <strong>Install OriginScan</strong>
        <span>Works offline &amp; scans faster</span>
      </div>
      <div class="pwa-install-actions">
        <button id="pwa-install-btn" class="pwa-btn-install" aria-label="Install OriginScan">
          <i class="fas fa-download"></i> Install
        </button>
        <button id="pwa-dismiss-btn" class="pwa-btn-dismiss" aria-label="Dismiss install prompt">
          <i class="fas fa-times"></i>
        </button>
      </div>
    </div>
  `;
  document.body.appendChild(banner);

  document.getElementById('pwa-install-btn').addEventListener('click', _triggerInstall);
  document.getElementById('pwa-dismiss-btn').addEventListener('click', _dismissInstallBanner);
}

function _showInstallBanner() {
  const banner = document.getElementById('pwa-install-banner');
  if (!banner) return;
  // Small delay so the page settles first
  setTimeout(() => banner.classList.add('visible'), 1500);
}

function _hideInstallBanner() {
  const banner = document.getElementById('pwa-install-banner');
  if (banner) banner.classList.remove('visible');
}

function _dismissInstallBanner() {
  _hideInstallBanner();
  localStorage.setItem(INSTALL_DISMISSED_KEY, Date.now().toString());
}

function _wasDismissedRecently() {
  const ts = parseInt(localStorage.getItem(INSTALL_DISMISSED_KEY) || '0', 10);
  return Date.now() - ts < INSTALL_COOLDOWN_MS;
}

async function _triggerInstall() {
  if (!_deferredPrompt) return;
  _hideInstallBanner();
  _deferredPrompt.prompt();
  const { outcome } = await _deferredPrompt.userChoice;
  if (outcome === 'accepted') {
    localStorage.removeItem(INSTALL_DISMISSED_KEY);
  }
  _deferredPrompt = null;
}

// ── SW Update Toast ────────────────────────────────────────────────────────

function _showUpdateToast() {
  const existing = document.getElementById('pwa-update-toast');
  if (existing) return;

  const toast = document.createElement('div');
  toast.id = 'pwa-update-toast';
  toast.className = 'pwa-update-toast';
  toast.setAttribute('role', 'status');
  toast.setAttribute('aria-live', 'polite');
  toast.innerHTML = `
    <div class="pwa-update-inner">
      <i class="fas fa-sync-alt pwa-update-icon"></i>
      <div class="pwa-update-text">
        <strong>Update ready</strong>
        <span>A new version of OriginScan is available.</span>
      </div>
      <div class="pwa-update-actions">
        <button id="pwa-reload-btn" class="pwa-btn-reload">Reload</button>
        <button id="pwa-update-dismiss-btn" class="pwa-btn-dismiss" aria-label="Dismiss">
          <i class="fas fa-times"></i>
        </button>
      </div>
    </div>
  `;
  document.body.appendChild(toast);

  requestAnimationFrame(() => toast.classList.add('visible'));

  document.getElementById('pwa-reload-btn').addEventListener('click', () => {
    if (_swRegistration && _swRegistration.waiting) {
      _swRegistration.waiting.postMessage({ type: 'SKIP_WAITING' });
    }
    window.location.reload();
  });

  document.getElementById('pwa-update-dismiss-btn').addEventListener('click', () => {
    toast.classList.remove('visible');
    setTimeout(() => toast.remove(), 400);
  });
}

// ── Network Status ─────────────────────────────────────────────────────────

function _syncOfflineBanner() {
  const banner = document.getElementById('offline-banner');
  if (!banner) return;
  if (navigator.onLine) {
    banner.style.display = 'none';
  } else {
    banner.style.display = '';
  }
}

// ── SW Registration & Lifecycle ────────────────────────────────────────────

async function _registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return;

  try {
    const reg = await navigator.serviceWorker.register('./sw.js', { scope: './' });
    _swRegistration = reg;
    console.log('[PWA] SW registered, scope:', reg.scope);

    const _trackWaiting = (sw) => {
      if (!sw) return;
      sw.addEventListener('statechange', () => {
        if (sw.state === 'installed' && navigator.serviceWorker.controller) {
          _showUpdateToast();
        }
      });
    };

    if (reg.waiting && navigator.serviceWorker.controller) {
      _showUpdateToast();
    }

    reg.addEventListener('updatefound', () => {
      _trackWaiting(reg.installing);
    });

    // When the new SW takes control, reload silently
    let refreshing = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (refreshing) return;
      refreshing = true;
      window.location.reload();
    });

    // Check for updates every 30 minutes while the tab is visible
    setInterval(() => {
      if (!document.hidden) reg.update();
    }, 30 * 60 * 1000);

  } catch (err) {
    console.warn('[PWA] SW registration failed:', err);
  }
}

// ── Deep-link: ?action=scan ────────────────────────────────────────────────

function _handleDeepLinks() {
  const params = new URLSearchParams(window.location.search);
  if (params.get('action') === 'scan') {
    window.addEventListener('load', () => {
      setTimeout(() => {
        document.getElementById('start-scan')?.click();
      }, 800);
    });
  }
}

// ── Main Initialisation ────────────────────────────────────────────────────

export function initPWA() {
  // 1. Handle beforeinstallprompt
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    _deferredPrompt = e;

    if (!_wasDismissedRecently()) {
      _createInstallBanner();
      _showInstallBanner();
    }
  });

  // 2. Hide banner after successful install
  window.addEventListener('appinstalled', () => {
    _hideInstallBanner();
    _deferredPrompt = null;
    console.log('[PWA] App installed successfully');
  });

  // 3. Network status
  _syncOfflineBanner();
  window.addEventListener('online',  _syncOfflineBanner);
  window.addEventListener('offline', _syncOfflineBanner);

  // 4. Service Worker
  _registerServiceWorker();

  // 5. Deep links
  _handleDeepLinks();
}
