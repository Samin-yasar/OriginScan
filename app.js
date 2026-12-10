/*
 * OriginScan - Improved Mobile Scanner
 * Copyright (C) 2025 Samin Yasar [https://github.com/Samin-yasar]
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 *
 * This program is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of
 * MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 * GNU General Public License for more details.
 *
 * You should have received a copy of the GNU General Public License
 * along with this program. If not, see <https://www.gnu.org/licenses/>.
 */
import { lookup } from './js/core/engine.js';
import { fetchProductData } from './js/core/product-api.js';
import { validateBarcode } from './js/core/validator.js';
import { initPWA } from './js/pwa.js';
import {
  BarcodeDetector as BarcodeDetectorPolyfill,
  setZXingModuleOverrides,
  prepareZXingModule
} from './js/vendor/barcode-detector.js';

// Load ZXing WebAssembly locally — zero external CDN requests.
setZXingModuleOverrides({
  locateFile: (path, prefix) => {
    if (path.endsWith('.wasm')) return './js/vendor/zxing_reader.wasm';
    return prefix + path;
  }
});

document.addEventListener('DOMContentLoaded', () => {

  // --- DOM Elements ---
  const htmlRoot = document.getElementById('html-root');
  const scannerErrorElement = document.getElementById('scanner-error');
  const scannerRecoveryNotice = document.getElementById('scanner-recovery-notice');
  const manualInputErrorElement = document.getElementById('manual-input-error');
  const countryInfoDisplay = document.getElementById('country-info');
  const placeholderState = countryInfoDisplay.querySelector('.placeholder-state');
  const countryResultDisplay = document.getElementById('country-result');
  const countryFlagElement = document.getElementById('country-flag');
  const countryNameElement = document.getElementById('country-name');
  const countryCodeElement = document.getElementById('country-code');
  const countryRegionElement = document.getElementById('country-region');
  const countryPopulationElement = document.getElementById('country-population');
  const countryCurrencyElement = document.getElementById('country-currency');
  const scanCountElement = document.getElementById('scan-count');
  const scanStatusIndicator = document.querySelector('#scan-status .status-indicator');
  const scanStatusText = document.querySelector('#scan-status span');
  const startScanBtn = document.getElementById('start-scan');
  const stopScanBtn = document.getElementById('stop-scan');
  const switchCameraBtn = document.getElementById('switch-camera');
  const enhanceScanBtn = document.getElementById('enhance-scan-btn');
  const manualInput = document.getElementById('manual-input');
  const clearInputBtn = document.getElementById('clear-input');
  const checkManualBtn = document.getElementById('check-manual');
  const shareResultBtn = document.getElementById('share-result');
  const clearResultBtn = document.getElementById('clear-result');
  const helpBtn = document.getElementById('help-btn');
  const helpModal = document.getElementById('help-modal');
  const closeHelpModalBtn = document.getElementById('close-help');
  const changelogBtn = document.getElementById('changelog-btn');
  const changelogModal = document.getElementById('changelog-modal');
  const closeChangelogBtn = document.getElementById('close-changelog');
  const loadingOverlay = document.getElementById('loading-overlay');
  const toastContainer = document.getElementById('toast-container');
  const reportSuspiciousBtn = document.getElementById('report-suspicious');
  const exportDataBtn = document.getElementById('export-data');
  const clearHistoryBtn = document.getElementById('clear-history');
  const scanHistoryList = document.getElementById('scan-history-list');
  const mapElement = document.getElementById('map');
  const zoomInBtn = document.getElementById('zoom-in');
  const zoomOutBtn = document.getElementById('zoom-out');
  const resetViewBtn = document.getElementById('reset-view');
  const readerElement = document.getElementById('reader');
  const scannerVideo = document.getElementById('scanner-video');
  const mode1dBtn = document.getElementById('mode-1d');
  const modeAllBtn = document.getElementById('mode-all');
  const reticleHint = document.querySelector('.reticle-hint');
  const cameraSelect = document.getElementById('camera-select');
  const openScanHistoryBtn = document.getElementById('open-scan-history');
  const importFromFileBtn = document.getElementById('import-from-file-btn');
  const barcodeFileInput = document.getElementById('barcode-file-input');
  const fileInputErrorElement = document.getElementById('file-input-error');
  const reportModal = document.getElementById('report-modal');
  const closeReportModalBtn = document.getElementById('close-report');
  const reportBarcodeInput = document.getElementById('report-barcode');
  const reportForm = document.getElementById('report-form');
  const thankYouModal = document.getElementById('thank-you-modal');
  const closeThankYouModalBtn = document.getElementById('close-thank-you');
  const dismissThankYouBtn = document.getElementById('dismiss-thank-you');
  const accessibilityFab = document.querySelector('.accessibility-fab');
  const accessibilityBtn = document.getElementById('accessibility-btn');
  const darkModeToggle = document.getElementById('dark-mode-toggle');
  const decreaseTextBtn = document.getElementById('decrease-text');
  const resetTextBtn = document.getElementById('reset-text');
  const increaseTextBtn = document.getElementById('increase-text');
  const invertColorsToggle = document.getElementById('invert-colors-toggle');
  const highlightLinksToggle = document.getElementById('highlight-links-toggle');
  const readingGuideToggle = document.getElementById('reading-guide-toggle');
  const readingGuide = document.getElementById('reading-guide');
  const resetAccessibilityBtn = document.getElementById('reset-accessibility');

  // --- Global State Variables ---
  const FORMATS_1D = ['ean_13', 'upc_a', 'ean_8', 'upc_e', 'code_128'];
  const FORMATS_ALL = [
    'ean_13', 'upc_a', 'ean_8', 'upc_e', 'code_128',
    'code_39', 'code_93', 'codabar',
    'qr_code', 'data_matrix', 'aztec', 'pdf417'
  ];

  let scanCount = parseInt(localStorage.getItem('scanCount') || '0');
  let cameras = [];
  let currentCameraIndex = 0;
  let isScanning = false;
  let isStartingScanner = false;
  let scanMode = '1d';
  let lastScannedBarcode = null;
  let activeLookupId = 0;
  let activeStream = null;
  let activeDetector = null;
  let scanLoopTimer = null;
  let scanCanvas = null;
  let scanCtx = null;
  let wakeLock = null;
  let nativeFormatsCache = null;
  let map = null;
  let currentCountryMarkers = []; // Array of active Leaflet markers
  const countryMarkerMap = new Map(); // Mapping from country name -> Leaflet marker
  let scanTimeout = null; // For debouncing scans
  let lastSuccessfulScan = null; // To prevent duplicate scans

  // Torch / flashlight & camera zoom state
  let isTorchOn = false;
  let activeCameraTrack = null; // MediaStreamTrack for torch/zoom control
  let currentZoom = 1;
  let minZoom = 1;
  let maxZoom = 1;
  let initialPinchDistance = null;
  let initialZoomOnPinch = 1;

  // Web Audio context — created on first use (must be after a user gesture on iOS)
  let _audioCtx = null;
  function _getAudioCtx() {
    if (!_audioCtx) _audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    return _audioCtx;
  }

  /**
   * Plays a two-tone confirmation chime synthesized entirely by the Web Audio API.
   * No audio files needed, zero network cost, and a pleasant 80ms sound.
   */
  function playBeep() {
    try {
      const ctx  = _getAudioCtx();
      const now  = ctx.currentTime;

      // First tone: short high ping (1760 Hz — musical A6)
      const osc1  = ctx.createOscillator();
      const gain1 = ctx.createGain();
      osc1.connect(gain1);
      gain1.connect(ctx.destination);
      osc1.type            = 'sine';
      osc1.frequency.value = 1760;
      gain1.gain.setValueAtTime(0.35, now);
      gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
      osc1.start(now);
      osc1.stop(now + 0.08);

      // Second tone: slightly lower follow-through (2093 Hz — C7) with slight delay
      const osc2  = ctx.createOscillator();
      const gain2 = ctx.createGain();
      osc2.connect(gain2);
      gain2.connect(ctx.destination);
      osc2.type            = 'sine';
      osc2.frequency.value = 2093;
      gain2.gain.setValueAtTime(0, now + 0.06);
      gain2.gain.setValueAtTime(0.25, now + 0.065);
      gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      osc2.start(now + 0.06);
      osc2.stop(now + 0.17);

    } catch (err) {
      // Silently degrade on unsupported or restricted browsers
      console.warn('[OriginScan] Audio beep failed:', err.message);
    }
  }

  // --- Accessibility Constants ---
  const FONT_STEP = 1;
  const MIN_FONT_SIZE = 12;
  const MAX_FONT_SIZE = 24;
  const DEFAULT_FONT_SIZE = 16;

  // --- Mobile Detection ---
  const isMobile = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);
  const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent);

  // --- Initializations ---
  function initializeApp() {
    updateScanCountUI();
    updateScanStatus('Ready to scan', 'ready');
    initializeCameras();
    initializeAccessibility();
    renderScanHistory();
    resetProductOriginDisplay();
    initializeMap();
    handleUrlParameters();

    // Show/hide the offline banner based on live connectivity
    const offlineBanner = document.getElementById('offline-banner');
    function updateOfflineBanner() {
      if (!offlineBanner) return;
      if (navigator.onLine) {
        offlineBanner.style.display = 'none';
      } else {
        offlineBanner.style.display = 'flex';
      }
    }
    updateOfflineBanner(); // check on load
    window.addEventListener('online',  updateOfflineBanner);
    window.addEventListener('offline', updateOfflineBanner);

    // Mobile-specific initialization
    if (isMobile) {
      optimizeForMobile();
    }
  }

  // --- Mobile Optimization ---
  function optimizeForMobile() {
    // Prevent zoom on double tap
    document.addEventListener('touchstart', function(e) {
      if (e.touches.length > 1) {
        e.preventDefault();
      }
    });

    // Prevent zoom on input focus (iOS)
    if (isIOS) {
      const inputs = document.querySelectorAll('input, select, textarea');
      inputs.forEach(input => {
        input.addEventListener('focus', function() {
          this.style.fontSize = '16px';
        });
        input.addEventListener('blur', function() {
          this.style.fontSize = '';
        });
      });
    }

    // Add mobile-specific classes
    document.body.classList.add('mobile-device');
    if (isIOS) {
      document.body.classList.add('ios-device');
    }
  }

  // --- Image Enhancement ---
  function applyContrastAndGrayscale(imageData, contrast) {
    const data = imageData.data;
    const factor = (259 * (contrast * 255 + 259)) / (255 * (259 - contrast * 255));
    for (let i = 0; i < data.length; i += 4) {
      const r = data[i],
        g = data[i + 1],
        b = data[i + 2];
      const gray = 0.299 * r + 0.587 * g + 0.114 * b;
      let contrastedValue = factor * (gray - 128) + 128;
      contrastedValue = Math.max(0, Math.min(255, contrastedValue));
      data[i] = data[i + 1] = data[i + 2] = contrastedValue;
    }
  }

  function applySharpen(ctx, width, height) {
    const imageData = ctx.getImageData(0, 0, width, height);
    const src = imageData.data;
    const dst = new Uint8ClampedArray(src.length);
    const weights = [0, -1, 0, -1, 5, -1, 0, -1, 0];
    const side = Math.round(Math.sqrt(weights.length));
    const halfSide = Math.floor(side / 2);
    
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const dstOff = (y * width + x) * 4;
        let r = 0, g = 0, b = 0;
        
        for (let cy = 0; cy < side; cy++) {
          for (let cx = 0; cx < side; cx++) {
            const scy = y + cy - halfSide;
            const scx = x + cx - halfSide;
            if (scy >= 0 && scy < height && scx >= 0 && scx < width) {
              const srcOff = (scy * width + scx) * 4;
              const wt = weights[cy * side + cx];
              r += src[srcOff] * wt;
              g += src[srcOff + 1] * wt;
              b += src[srcOff + 2] * wt;
            }
          }
        }
        
        dst[dstOff] = Math.max(0, Math.min(255, r));
        dst[dstOff + 1] = Math.max(0, Math.min(255, g));
        dst[dstOff + 2] = Math.max(0, Math.min(255, b));
        dst[dstOff + 3] = src[dstOff + 3];
      }
    }
    
    ctx.putImageData(new ImageData(dst, width, height), 0, 0);
  }

  function enhanceFrameForScanning(video) {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    
    ctx.drawImage(video, 0, 0);
    
    // Apply image enhancements
    const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    applyContrastAndGrayscale(imageData, 0.3);
    ctx.putImageData(imageData, 0, 0);
    applySharpen(ctx, canvas.width, canvas.height);
    
    return canvas.toDataURL('image/png');
  }

  async function handleEnhanceAndScan() {
    if (!isScanning) {
      showToast('Start the scanner first!', 'warning');
      return;
    }
    
    const video = readerElement.querySelector('video');
    if (!video) {
      showToast('Could not find video stream.', 'error');
      return;
    }
    
    toggleLoadingOverlay(true);
    showToast('Enhancing image...', 'info');
    
    try {
      const enhancedDataUrl = enhanceFrameForScanning(video);
      const blob = await (await fetch(enhancedDataUrl)).blob();
      const imageFile = new File([blob], 'enhanced-frame.png', { type: blob.type });
      
      const decodedText = await detectBarcodeFromFile(imageFile);
      await handleBarcodeSubmission(decodedText);
    } catch (err) {
      console.error('Enhanced scan failed:', err);
      updateErrorElement(scannerErrorElement, 'Could not decode barcode from enhanced image.');
      showToast('Enhancement failed to find a barcode.', 'error');
    } finally {
      toggleLoadingOverlay(false);
    }
  }

  // --- Utility Functions ---
  function showToast(message, type = 'info') {
    if (!toastContainer) return;
    
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    const iconClass = {
      success: 'fa-check-circle',
      error: 'fa-exclamation-circle',
      warning: 'fa-exclamation-triangle',
      info: 'fa-info-circle'
    }[type] || 'fa-info-circle';
    
    const icon = document.createElement('i');
    icon.className = `fas ${iconClass}`;
    icon.setAttribute('aria-hidden', 'true');

    const msgSpan = document.createElement('span');
    msgSpan.className = 'toast-message';
    msgSpan.textContent = String(message ?? '');

    const closeBtn = document.createElement('button');
    closeBtn.className = 'toast-close-btn';
    closeBtn.setAttribute('aria-label', 'Dismiss notification');
    closeBtn.textContent = '×';

    toast.append(icon, ' ', msgSpan, ' ', closeBtn);
    toastContainer.appendChild(toast);
    
    const dismissToast = () => {
      if (!toast.isConnected) return;
      toast.classList.add('fade-out');
      toast.addEventListener('animationend', () => toast.remove(), { once: true });
      setTimeout(() => toast.remove(), 600);
    };

    const autoHideTimer = setTimeout(dismissToast, 4500);

    closeBtn.addEventListener('click', () => {
      clearTimeout(autoHideTimer);
      dismissToast();
    });
  }

  function toggleLoadingOverlay(show) {
    if (loadingOverlay) loadingOverlay.style.display = show ? 'flex' : 'none';
  }

  function updateScanCountUI() {
    if (scanCountElement) scanCountElement.textContent = scanCount;
  }

  function updateScanStatus(text, statusType) {
    if (scanStatusText) scanStatusText.textContent = text;
    if (scanStatusIndicator) {
      scanStatusIndicator.className = 'status-indicator';
      scanStatusIndicator.classList.add(statusType);
    }
  }

  function updateErrorElement(element, message) {
    if (element) {
      element.textContent = message;
      element.style.display = message ? 'block' : 'none';
    }
  }

  function showCameraRecoveryNotice(message) {
    if (!scannerRecoveryNotice) return;
    scannerRecoveryNotice.textContent = message;
    scannerRecoveryNotice.style.display = message ? 'block' : 'none';
    if (message && manualInput) {
      manualInput.focus({ preventScroll: true });
    }
  }

  function findMatchedSharedMember(gs1, product) {
    if (!gs1 || !Array.isArray(gs1.countries) || gs1.countries.length < 2 || !product || !product.found) {
      return null;
    }
    const haystack = [product.declaredOrigin, product.saleCountries]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
    if (!haystack) return null;

    return gs1.countries.find(member => {
      const candidates = [member.name, member.apiName]
        .filter(Boolean)
        .map(s => s.toLowerCase());
      return candidates.some(term => haystack.includes(term));
    }) || null;
  }

  function updateGs1Explainer(gs1, product) {
    const matchedSharedMember = findMatchedSharedMember(gs1, product);
    const gs1PlainExplainer = document.getElementById('gs1-plain-explainer');
    if (!gs1PlainExplainer) return;

    if (gs1 && gs1.found && gs1.type === 'country' && Array.isArray(gs1.countries) && gs1.countries.length > 1) {
      const names = gs1.countries.map(c => c.name);
      const formattedList = names.length === 2
        ? `${names[0]} and ${names[1]}`
        : `${names.slice(0, -1).join(', ')}, and ${names[names.length - 1]}`;
      gs1PlainExplainer.textContent = matchedSharedMember
        ? `This GS1 prefix block is shared by ${formattedList}. Product metadata points to ${matchedSharedMember.name}, though the prefix alone cannot distinguish between them.`
        : `This GS1 prefix block is shared by ${formattedList}. The barcode prefix alone cannot tell which nation issued it.`;
    } else if (gs1 && gs1.found && gs1.type === 'country') {
      gs1PlainExplainer.textContent = `This barcode number was issued by the GS1 member office in ${gs1.country}. It identifies where the code was registered—not necessarily where the product was made.`;
    } else if (gs1 && gs1.found && gs1.note) {
      gs1PlainExplainer.textContent = gs1.note;
    } else {
      gs1PlainExplainer.textContent = 'This prefix is not assigned to a national GS1 office in the offline registry.';
    }
    gs1PlainExplainer.style.display = 'block';
  }

  function renderMultiCountryCards(gs1, countryDetails, product) {
    const multiCountrySection = document.getElementById('multi-country-section');
    const multiCountryCards = document.getElementById('multi-country-cards');
    if (!multiCountrySection || !multiCountryCards) return;

    const matchedSharedMember = findMatchedSharedMember(gs1, product);
    const isMulti = (gs1 && gs1.countries && gs1.countries.length > 1);
    if (!isMulti) {
      multiCountrySection.style.display = 'none';
      return;
    }

    multiCountryCards.replaceChildren();
    const memberData = (countryDetails && countryDetails.members) ? countryDetails.members : gs1.countries;

    memberData.forEach(member => {
      const card = document.createElement('div');
      const isMatched = Boolean(
        matchedSharedMember &&
        (member.name === matchedSharedMember.name || member.apiName === matchedSharedMember.apiName)
      );
      card.className = isMatched ? 'multi-country-card multi-country-card--matched' : 'multi-country-card';

      const popStr = member.population ? member.population.toLocaleString() : 'N/A';
      const capStr = member.capital || 'N/A';
      const currStr = member.currencies || gs1.currency || 'EUR';

      const header = document.createElement('div');
      header.className = 'multi-country-card-header';
      const flagSpan = document.createElement('span');
      flagSpan.className = 'multi-country-card-flag';
      flagSpan.textContent = member.flag || '';
      const nameSpan = document.createElement('span');
      nameSpan.className = 'multi-country-card-name';
      nameSpan.textContent = member.name || '';
      header.append(flagSpan, nameSpan);

      if (isMatched) {
        const matchBadge = document.createElement('span');
        matchBadge.className = 'multi-country-match-badge';
        matchBadge.textContent = 'Matched in product data';
        card.append(header, matchBadge);
      } else {
        card.append(header);
      }

      const meta = document.createElement('div');
      meta.className = 'multi-country-card-meta';
      const addMetaRow = (labelText, valueText) => {
        const row = document.createElement('div');
        const label = document.createElement('span');
        label.className = 'label';
        label.textContent = labelText;
        const value = document.createElement('span');
        value.className = 'value';
        value.textContent = valueText;
        row.append(label, ' ', value);
        meta.appendChild(row);
      };
      addMetaRow('Capital:', capStr);
      addMetaRow('Population:', popStr);
      addMetaRow('Currency:', currStr);

      const mapBtn = document.createElement('button');
      mapBtn.className = 'btn-country-map';
      mapBtn.title = `Center ${member.name} on map`;
      const mapIcon = document.createElement('i');
      mapIcon.className = 'fas fa-map-marker-alt';
      mapIcon.setAttribute('aria-hidden', 'true');
      mapBtn.append(mapIcon, ' View on Map');
      mapBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        focusCountryOnMap(member.apiName || member.name);
      });

      card.append(meta, mapBtn);
      multiCountryCards.appendChild(card);
    });

    multiCountrySection.style.display = 'block';
  }

  function renderProductSection(gs1, product, { isPending = false, isOffline = false } = {}) {
    const productPanel = document.getElementById('product-preview');
    const productLoading = document.getElementById('product-loading');
    const productLoadingText = document.getElementById('product-loading-text');
    const productEmptyNote = document.getElementById('product-empty-note');
    const productInner = document.getElementById('product-preview-inner');
    const bookMetaEl = document.getElementById('product-book-meta');
    if (!productPanel) return;

    productPanel.style.display = 'block';

    if (isPending) {
      if (productLoadingText) {
        const isIsbn = gs1 && (gs1.prefix === '978' || gs1.prefix === '979' || gs1.type === 'special');
        productLoadingText.textContent = isIsbn
          ? 'Checking Open Library & book databases…'
          : 'Checking open product databases…';
      }
      if (productLoading) productLoading.style.display = 'flex';
      if (productEmptyNote) productEmptyNote.style.display = 'none';
      if (productInner) productInner.style.display = 'none';
      if (bookMetaEl) bookMetaEl.style.display = 'none';
      return;
    }

    if (productLoading) productLoading.style.display = 'none';

    if (product && product.found) {
      if (productEmptyNote) productEmptyNote.style.display = 'none';
      if (productInner) productInner.style.display = 'flex';

      const productName = document.getElementById('product-name-display');
      const productBrand = document.getElementById('product-brand-display');
      const productImg = document.getElementById('product-image');
      const productOriginBadge = document.getElementById('product-origin-badge');
      const productLink = document.getElementById('product-off-link');

      if (productName) productName.textContent = product.name || 'Name not available';
      if (productBrand) {
        productBrand.textContent = product.author ? `by ${product.author}` : (product.brand || '');
      }

      if (productImg) {
        if (product.imageUrl) {
          productImg.src = product.imageUrl;
          productImg.style.display = 'block';
        } else {
          productImg.style.display = 'none';
        }
      }

      const productOriginNote = document.getElementById('product-origin-note');
      if (productOriginBadge) {
        if (product.declaredOrigin) {
          productOriginBadge.textContent = `📍 Reported origin: ${product.declaredOrigin}`;
          productOriginBadge.style.display = 'inline-block';
          if (productOriginNote) productOriginNote.style.display = 'block';
        } else {
          productOriginBadge.style.display = 'none';
          if (productOriginNote) productOriginNote.style.display = 'none';
        }
      }

      let sourceBadge = document.getElementById('product-source-badge');
      if (!sourceBadge) {
        sourceBadge = document.createElement('div');
        sourceBadge.id = 'product-source-badge';
        if (productBrand && productBrand.parentNode) {
          productBrand.parentNode.insertBefore(sourceBadge, productBrand.nextSibling);
        }
      }
      if (sourceBadge && product.sourceLabel) {
        sourceBadge.className = `product-source-badge src-${product.source}`;
        sourceBadge.textContent = `Source: ${product.sourceLabel}`;
        sourceBadge.style.display = 'inline-flex';
      }

      let bookMeta = bookMetaEl;
      if (product.source === 'openlibrary' && (product.publisher || product.publishedYear)) {
        if (!bookMeta) {
          bookMeta = document.createElement('div');
          bookMeta.id = 'product-book-meta';
          bookMeta.className = 'product-book-meta';
          productPanel.appendChild(bookMeta);
        }
        bookMeta.replaceChildren();
        if (product.publisher) {
          const pubSpan = document.createElement('span');
          const strong = document.createElement('strong');
          strong.textContent = 'Publisher:';
          pubSpan.append(strong, ` ${product.publisher}`);
          bookMeta.appendChild(pubSpan);
        }
        if (product.publishedYear) {
          const yearSpan = document.createElement('span');
          const strong = document.createElement('strong');
          strong.textContent = 'Year:';
          yearSpan.append(strong, ` ${product.publishedYear}`);
          bookMeta.appendChild(yearSpan);
        }
        bookMeta.style.display = 'flex';
      } else if (bookMeta) {
        bookMeta.style.display = 'none';
      }

      const productLinkText = document.getElementById('product-off-link-text');
      if (productLink && product.productUrl) {
        const sourceName = product.sourceLabel || 'database';
        productLink.href = product.productUrl;
        productLink.title = `View on ${sourceName}`;
        if (productLinkText) productLinkText.textContent = `View on ${sourceName}`;
        productLink.style.display = 'inline-flex';
      } else if (productLink) {
        productLink.style.display = 'none';
      }
      return;
    }

    if (productInner) productInner.style.display = 'none';
    if (bookMetaEl) bookMetaEl.style.display = 'none';
    if (productEmptyNote) {
      productEmptyNote.textContent = isOffline
        ? 'Offline — product database lookup skipped. GS1 registration country resolved locally.'
        : 'No matching entry found in open product databases yet.';
      productEmptyNote.style.display = 'block';
    }
  }

  function displayScanResult(result, { isPendingProduct = false, isOfflineProduct = false } = {}) {
    if (placeholderState) placeholderState.style.display = 'none';
    if (countryResultDisplay) {
      countryResultDisplay.style.display = 'none';
      void countryResultDisplay.offsetWidth;
      countryResultDisplay.style.display = 'block';
    }
    if (shareResultBtn) shareResultBtn.style.display = 'inline-flex';
    if (clearResultBtn) clearResultBtn.style.display = 'inline-flex';

    const gs1 = result.gs1;
    const product = result.product;
    const countryDetails = result.countryDetails;
    const barcode = result.cleanCode;

    // ── GS1 registration country (always present) ──
    countryFlagElement.textContent = gs1 ? gs1.flag : '❓';
    countryNameElement.textContent = gs1 ? gs1.country : 'Unknown Origin';
    countryCodeElement.textContent = `GS1 Prefix: ${barcode.slice(0, 3)} · ${result.format}`;

    updateGs1Explainer(gs1, product);

    // ── Checksum warning ──
    const checksumWarning = document.getElementById('checksum-warning');
    if (checksumWarning) {
      if (!result.checksumOk) {
        checksumWarning.textContent = result.error || 'Check digit mismatch — the barcode may be misread.';
        checksumWarning.style.display = 'block';
      } else {
        checksumWarning.style.display = 'none';
      }
    }

    // ── GS1 note (for special/restricted prefixes) ──
    const gs1NoteEl = document.getElementById('gs1-note');
    if (gs1NoteEl) {
      if (gs1 && gs1.note) {
        gs1NoteEl.textContent = gs1.note;
        gs1NoteEl.style.display = 'block';
      } else {
        gs1NoteEl.style.display = 'none';
      }
    }

    // ── Country stats (Tier 1/3) ──
    countryRegionElement.textContent = gs1 ? gs1.region : 'N/A';
    if (countryDetails) {
      if (countryDetails.isMultiCountry && countryDetails.population) {
        countryPopulationElement.textContent = `${countryDetails.population.toLocaleString()} (Joint)`;
      } else {
        countryPopulationElement.textContent = countryDetails.population
          ? countryDetails.population.toLocaleString() : 'N/A';
      }
      countryCurrencyElement.textContent = countryDetails.currencies || (gs1 ? gs1.currency : 'N/A');
    } else {
      countryPopulationElement.textContent = 'N/A';
      countryCurrencyElement.textContent = gs1 ? gs1.currency : 'N/A';
    }

    // ── Multi-country breakdown panel (for shared prefixes like Belgium & Luxembourg) ──
    renderMultiCountryCards(gs1, countryDetails, product);

    // ── Product metadata panel (Tier 2 — multi-database) ──
    renderProductSection(gs1, product, { isPending: isPendingProduct, isOffline: isOfflineProduct });

    // ── Save to history ──
    const historyEntry = {
      barcode,
      country: gs1 ? gs1.country : 'Unknown',
      flag: gs1 ? gs1.flag : '❓',
      productName: product && product.found ? product.name : null,
      timestamp: new Date().toLocaleString()
    };
    addScanToHistory(historyEntry);

    // On stacked mobile/tablet layouts, scroll the result card into view
    if (window.innerWidth <= 992) {
      const resultsCard = document.querySelector('.results-card');
      if (resultsCard) {
        resultsCard.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }
  }

  function purgeBarcodeFromUrl() {
    if (!window.history || typeof window.history.replaceState !== 'function') return;
    const url = new URL(window.location.href);
    if (!url.searchParams.has('barcode')) return;
    url.searchParams.delete('barcode');
    const cleanSearch = url.searchParams.toString();
    const cleanUrl = url.pathname + (cleanSearch ? `?${cleanSearch}` : '') + url.hash;
    window.history.replaceState({}, document.title, cleanUrl);
  }

  function resetProductOriginDisplay() {
    activeLookupId++;
    if (placeholderState) placeholderState.style.display = 'block';
    if (countryResultDisplay) countryResultDisplay.style.display = 'none';
    if (shareResultBtn) shareResultBtn.style.display = 'none';
    if (clearResultBtn) clearResultBtn.style.display = 'none';
    lastScannedBarcode = null;
    if (manualInput) manualInput.value = '';
    if (barcodeFileInput) barcodeFileInput.value = '';
    purgeBarcodeFromUrl();
    clearAllErrors();
    updateScanStatus('Ready to scan', 'ready');
    showMapLocation('World');
    if (window.innerWidth <= 992) {
      const scannerCard = document.querySelector('.scanner-card');
      if (scannerCard) scannerCard.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  function handleUrlParameters() {
    const urlParams = new URLSearchParams(window.location.search);
    const barcodeFromUrl = urlParams.get('barcode');
    if (barcodeFromUrl) {
      if (manualInput) {
        manualInput.value = barcodeFromUrl;
      }
      purgeBarcodeFromUrl();
      setTimeout(() => handleBarcodeSubmission(barcodeFromUrl), 500);
    }
  }

  // --- Map Logic ---
  function initializeMap() {
    if (!mapElement) return;
    if (map) map.remove();
    
    map = L.map('map', {
      scrollWheelZoom: false,
      dragging: !L.Browser.mobile,
      tap: !L.Browser.mobile
    }).setView([20, 0], 2);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
    }).addTo(map);

    new ResizeObserver(() => map && map.invalidateSize()).observe(mapElement);
  }

  function _clearMapMarkers() {
    if (!map) return;
    currentCountryMarkers.forEach(m => {
      try { map.removeLayer(m); } catch (e) { /* ignore */ }
    });
    currentCountryMarkers = [];
    countryMarkerMap.clear();
  }

  async function showMapLocation(countryApiName, memberCountries = null, preferredCoords = null) {
    if (!map) return;
    _clearMapMarkers();

    if ((!countryApiName || countryApiName === 'World' || countryApiName === 'Unknown') && (!memberCountries || memberCountries.length === 0)) {
      map.setView([20, 0], 2);
      return;
    }

    toggleLoadingOverlay(true);

    try {
      if (memberCountries && memberCountries.length > 1) {
        // Multi-country / joint prefix (e.g. Belgium & Luxembourg)
        const coordsList = await Promise.all(
          memberCountries.map(async (m) => {
            let coords = (m.latlng && m.latlng.length === 2) ? m.latlng : null;
            if (!coords) {
              coords = await getCountryCoordinates(m.apiName || m.name);
            }
            return { ...m, coords };
          })
        );

        const validMembers = coordsList.filter(item => item.coords);

        if (validMembers.length > 0) {
          validMembers.forEach(item => {
            const marker = L.marker(item.coords).addTo(map);
            const popInfo = item.population ? `<br>Population: ${item.population.toLocaleString()}` : '';
            const capInfo = item.capital ? `<br>Capital: ${item.capital}` : '';
            marker.bindPopup(`<b>${item.flag || ''} ${item.name}</b>${capInfo}${popInfo}<br><small style="color:var(--primary)">GS1 Shared Prefix Member</small>`);

            currentCountryMarkers.push(marker);
            countryMarkerMap.set(item.name, marker);
            if (item.apiName) countryMarkerMap.set(item.apiName, marker);
          });

          const group = L.featureGroup(currentCountryMarkers);
          map.fitBounds(group.getBounds().pad(0.35));
          showToast(`Map updated for ${validMembers.map(m => m.name).join(' & ')}`, 'info');
        } else {
          map.setView([20, 0], 2);
          showToast('Could not find map locations for member countries.', 'warning');
        }
      } else {
        // Single country
        const countryCoords = (preferredCoords && preferredCoords.length === 2)
          ? preferredCoords
          : await getCountryCoordinates(countryApiName);
        if (countryCoords) {
          const marker = L.marker(countryCoords).addTo(map)
            .bindPopup(`<b>${countryApiName}</b>`).openPopup();
          currentCountryMarkers.push(marker);
          countryMarkerMap.set(countryApiName, marker);
          map.setView(countryCoords, 5);
          showToast(`Map updated for ${countryApiName}`, 'info');
        } else {
          map.setView([20, 0], 2);
          showToast(`Could not find map location for ${countryApiName}.`, 'warning');
        }
      }
    } finally {
      toggleLoadingOverlay(false);
    }
  }

  function focusCountryOnMap(countryName) {
    if (!map) return;
    const marker = countryMarkerMap.get(countryName);
    if (marker) {
      map.flyTo(marker.getLatLng(), 6, { duration: 1.2 });
      setTimeout(() => marker.openPopup(), 1200);
      showToast(`Focused map on ${countryName}`, 'info');
    }
  }

  async function getCountryCoordinates(country) {
    try {
      const response = await fetch(`https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(country)}&format=json&limit=1`, {
        headers: { 'User-Agent': 'OriginScan/1.2 (github.com/samin-yasar/OriginScan)' }
      });
      const data = await response.json();
      if (data && data.length > 0) {
        return [parseFloat(data[0].lat), parseFloat(data[0].lon)];
      }
    } catch (error) {
      console.warn(`Failed to fetch coordinates for ${country}:`, error);
    }
    return null;
  }

  // --- Core Barcode Logic ---
  async function handleBarcodeSubmission(barcodeValue) {
    clearAllErrors();
    
    if (!barcodeValue) {
      updateErrorElement(manualInputErrorElement, 'Please enter a barcode number.');
      return;
    }

    const validation = validateBarcode(barcodeValue);
    if (!validation.isValid && validation.format === 'Unknown') {
      const errorMsg = validation.error || 'Enter a valid barcode (EAN-13, UPC-A, EAN-8) or scan a product QR/barcode.';
      updateErrorElement(isScanning ? scannerErrorElement : manualInputErrorElement, errorMsg);
      showToast(errorMsg, 'error');
      if (isScanning) scheduleNextScanFrame();
      return;
    }

    const cleanBarcode = validation.cleanCode;

    // Prevent duplicate scans within 3 seconds
    if (lastSuccessfulScan === cleanBarcode && scanTimeout) {
      return;
    }

    if (isScanning) await stopScanner();
    if (manualInput) manualInput.value = cleanBarcode;
    
    lastSuccessfulScan = cleanBarcode;
    await processBarcode(cleanBarcode);
    
    // Clear the duplicate prevention after 3 seconds
    if (scanTimeout) clearTimeout(scanTimeout);
    scanTimeout = setTimeout(() => {
      lastSuccessfulScan = null;
      scanTimeout = null;
    }, 3000);
  }

  function setupTapToFocus() {
    const video = readerElement.querySelector('video');
    if (!video) return;

    setTimeout(() => {
      const stream = video.srcObject;
      if (!stream) return;
      
      const track = stream.getVideoTracks()[0];
      if (!track) return;
      
      const capabilities = track.getCapabilities();

      if (capabilities.focusMode && capabilities.focusMode.includes('manual')) {
        video.addEventListener('click', (event) => {
          const rect = video.getBoundingClientRect();
          const x = event.clientX - rect.left;
          const y = event.clientY - rect.top;

          const focusPoint = {
            x: x / rect.width,
            y: y / rect.height,
          };

          showToast('Focusing...', 'info');

          track.applyConstraints({
            advanced: [{ focusMode: 'manual', focusPoint: focusPoint }]
          }).catch(err => console.warn('Tap-to-focus failed:', err));
        });
        showToast('Tap to focus is enabled.', 'info');
      }
    }, 1000);
  }

  // --- Native / WASM BarcodeDetector Engine ---
  async function createBarcodeDetector(mode = scanMode) {
    const formats = mode === '1d' ? FORMATS_1D : FORMATS_ALL;

    if ('BarcodeDetector' in window && typeof window.BarcodeDetector.getSupportedFormats === 'function') {
      try {
        if (!nativeFormatsCache) {
          nativeFormatsCache = await window.BarcodeDetector.getSupportedFormats();
        }
        const supported = formats.filter(f => nativeFormatsCache.includes(f));
        if (supported.includes('ean_13') && supported.includes('upc_a') && (mode === '1d' || supported.includes('qr_code'))) {
          return new window.BarcodeDetector({ formats: supported });
        }
      } catch (e) {
        console.warn('Native BarcodeDetector check failed, falling back to local WASM:', e);
      }
    }

    await prepareZXingModule();
    return new BarcodeDetectorPolyfill({ formats });
  }

  async function detectBarcodeFromFile(imageFile) {
    const detector = await createBarcodeDetector('all');
    let results = [];

    if (typeof createImageBitmap === 'function') {
      const bitmap = await createImageBitmap(imageFile);
      try {
        results = await detector.detect(bitmap);
      } finally {
        if (typeof bitmap.close === 'function') bitmap.close();
      }
    } else {
      const url = URL.createObjectURL(imageFile);
      try {
        const img = await new Promise((resolve, reject) => {
          const el = new Image();
          el.onload = () => resolve(el);
          el.onerror = reject;
          el.src = url;
        });
        results = await detector.detect(img);
      } finally {
        URL.revokeObjectURL(url);
      }
    }

    if (!results || results.length === 0 || !results[0].rawValue) {
      throw new Error('No barcode found in image.');
    }
    return results[0].rawValue;
  }

  async function setScanMode(mode) {
    if (mode !== '1d' && mode !== 'all') return;
    scanMode = mode;
    if (readerElement) readerElement.dataset.scanMode = mode;
    if (mode1dBtn) {
      mode1dBtn.classList.toggle('active', mode === '1d');
      mode1dBtn.setAttribute('aria-pressed', String(mode === '1d'));
    }
    if (modeAllBtn) {
      modeAllBtn.classList.toggle('active', mode === 'all');
      modeAllBtn.setAttribute('aria-pressed', String(mode === 'all'));
    }
    if (reticleHint) {
      reticleHint.textContent = mode === '1d'
        ? 'Align barcode inside the strip'
        : 'Position 1D or 2D code in frame';
    }
    if (isScanning) {
      activeDetector = await createBarcodeDetector(scanMode);
    }
  }

  function getMobileOptimizedConstraints(useDeviceId = true) {
    const selectedCam = cameras[currentCameraIndex];
    const deviceFilter = (useDeviceId && selectedCam && selectedCam.deviceId)
      ? { deviceId: { exact: selectedCam.deviceId } }
      : { facingMode: { ideal: 'environment' } };

    if (isMobile) {
      return {
        ...deviceFilter,
        width: { min: 640, ideal: 1920 },
        height: { min: 480, ideal: 1080 },
        focusMode: { ideal: 'continuous' },
        exposureMode: { ideal: 'continuous' },
        whiteBalanceMode: { ideal: 'continuous' }
      };
    }

    return {
      ...deviceFilter,
      width: { min: 1280, ideal: 1920 },
      height: { min: 720, ideal: 1080 }
    };
  }

  function scheduleNextScanFrame() {
    if (!isScanning) return;
    scanLoopTimer = setTimeout(scanFrameLoop, 66); // ~15 FPS without queuing frames
  }

  async function scanFrameLoop() {
    if (!isScanning || !scannerVideo || !activeDetector) return;

    if (scannerVideo.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA &&
        scannerVideo.videoWidth > 0 &&
        scannerVideo.videoHeight > 0) {
      try {
        if (!scanCanvas) {
          scanCanvas = document.createElement('canvas');
          scanCtx = scanCanvas.getContext('2d', { willReadFrequently: true });
        }

        const vw = scannerVideo.videoWidth;
        const vh = scannerVideo.videoHeight;
        // Crop to the central reticle strip in 1D mode for faster, sharper linear decoding
        const cropW = Math.round(vw * (scanMode === '1d' ? 0.90 : 0.85));
        const cropH = Math.round(vh * (scanMode === '1d' ? 0.38 : 0.70));
        const sx = Math.round((vw - cropW) / 2);
        const sy = Math.round((vh - cropH) / 2);

        if (scanCanvas.width !== cropW || scanCanvas.height !== cropH) {
          scanCanvas.width = cropW;
          scanCanvas.height = cropH;
        }

        scanCtx.drawImage(scannerVideo, sx, sy, cropW, cropH, 0, 0, cropW, cropH);
        const results = await activeDetector.detect(scanCanvas);

        if (isScanning && results && results.length > 0 && results[0].rawValue) {
          onScanSuccess(results[0].rawValue);
          return;
        }
      } catch (err) {
        onScanFailure(err);
      }
    }

    scheduleNextScanFrame();
  }

  function _syncCameraSelect() {
    if (!cameraSelect) return;
    cameraSelect.replaceChildren();
    if (cameras.length < 2) {
      cameraSelect.style.display = 'none';
      return;
    }
    cameras.forEach((cam, idx) => {
      const opt = document.createElement('option');
      opt.value = String(idx);
      opt.textContent = cam.label || `Camera ${idx + 1}`;
      cameraSelect.appendChild(opt);
    });
    cameraSelect.value = String(currentCameraIndex);
    cameraSelect.style.display = isScanning ? 'inline-block' : 'none';
  }

  async function _refreshCameraList() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.enumerateDevices) return;
    const devices = await navigator.mediaDevices.enumerateDevices();
    cameras = devices.filter(d => d.kind === 'videoinput');
    if (cameras.length > 0 && currentCameraIndex >= cameras.length) {
      currentCameraIndex = 0;
    }
    if (switchCameraBtn && isScanning) {
      switchCameraBtn.style.display = cameras.length > 1 ? 'inline-flex' : 'none';
    }
    _syncCameraSelect();
  }

  async function startScanner() {
    if (isScanning || isStartingScanner) return;
    isStartingScanner = true;

    clearAllErrors();

    if (!readerElement || !scannerVideo) {
      isStartingScanner = false;
      updateErrorElement(scannerErrorElement, "Scanner display area not found.");
      return;
    }

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      isStartingScanner = false;
      showCameraRecoveryNotice('Camera scanning is unavailable in this browser. You can enter a barcode below or upload a barcode photo.');
      updateScanStatus('Manual / upload ready', 'ready');
      return;
    }

    try {
      // Request camera immediately inside the user gesture for iOS Safari compatibility
      const constraints = getMobileOptimizedConstraints(cameras.some(c => Boolean(c.deviceId)));
      activeStream = await navigator.mediaDevices.getUserMedia({ video: constraints, audio: false });
    } catch (err) {
      if (err.name === 'OverconstrainedError' || err.name === 'NotFoundError') {
        try {
          activeStream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: { ideal: 'environment' } },
            audio: false
          });
        } catch (fallbackErr) {
          isStartingScanner = false;
          console.warn("Camera unavailable, falling back to manual/upload:", fallbackErr);
          showCameraRecoveryNotice('No camera was detected. Enter a barcode number below or upload an image to check its origin.');
          updateScanStatus('Manual / upload ready', 'ready');
          return;
        }
      } else if (err.name === 'NotAllowedError') {
        isStartingScanner = false;
        showCameraRecoveryNotice('Camera permission was declined. You can allow access anytime, or type a barcode / upload an image below.');
        updateScanStatus('Manual / upload ready', 'ready');
        return;
      } else if (err.name === 'NotReadableError') {
        isStartingScanner = false;
        updateErrorElement(scannerErrorElement, 'Camera is already in use by another application.');
        updateScanStatus('Scanner failed', 'error');
        return;
      } else {
        isStartingScanner = false;
        console.error("Failed to start scanner:", err);
        updateErrorElement(scannerErrorElement, `Scanner failed: ${err.message}`);
        updateScanStatus('Scanner failed', 'error');
        return;
      }
    }

    try {
      scannerVideo.setAttribute('playsinline', '');
      scannerVideo.muted = true;
      scannerVideo.srcObject = activeStream;
      scannerVideo.style.display = 'block';
      await scannerVideo.play();

      activeDetector = await createBarcodeDetector(scanMode);
      await _refreshCameraList();

      isScanning = true;
      updateScanStatus('Scanning...', 'scanning');

      if (readerElement) readerElement.classList.add('active');
      if (startScanBtn) startScanBtn.style.display = 'none';
      if (stopScanBtn) stopScanBtn.style.display = 'inline-flex';
      if (switchCameraBtn) switchCameraBtn.style.display = cameras.length > 1 ? 'inline-flex' : 'none';
      if (enhanceScanBtn) enhanceScanBtn.style.display = 'inline-flex';

      setupTapToFocus();
      setTimeout(_detectCameraHardwareSupport, 400);

      if (isMobile) {
        if ('wakeLock' in navigator) {
          navigator.wakeLock.request('screen').then(wl => { wakeLock = wl; }).catch(() => {});
        }
        showToast('Scanner started. Align barcode inside the strip.', 'info');
      }

      scheduleNextScanFrame();
    } catch (startErr) {
      console.error('Error initializing video/detector:', startErr);
      if (activeStream) {
        activeStream.getTracks().forEach(t => t.stop());
        activeStream = null;
      }
      scannerVideo.srcObject = null;
      scannerVideo.style.display = 'none';
      updateErrorElement(scannerErrorElement, `Unable to start camera: ${startErr.message}`);
      updateScanStatus('Scanner failed', 'error');
    } finally {
      isStartingScanner = false;
    }
  }

  async function stopScanner() {
    if (!isScanning && !activeStream) return;

    isScanning = false;
    if (scanLoopTimer) {
      clearTimeout(scanLoopTimer);
      scanLoopTimer = null;
    }

    if (activeStream) {
      activeStream.getTracks().forEach(t => t.stop());
      activeStream = null;
    }

    if (scannerVideo) {
      scannerVideo.pause();
      scannerVideo.srcObject = null;
      scannerVideo.style.display = 'none';
    }

    // Restore UI controls immediately before releasing wakeLock
    updateScanStatus('Scan stopped', 'ready');

    if (readerElement) readerElement.classList.remove('active');
    if (startScanBtn) startScanBtn.style.display = 'inline-flex';
    if (stopScanBtn) stopScanBtn.style.display = 'none';
    if (switchCameraBtn) switchCameraBtn.style.display = 'none';
    if (cameraSelect) cameraSelect.style.display = 'none';
    if (enhanceScanBtn) enhanceScanBtn.style.display = 'none';

    _resetTorch();
    _resetZoom();

    if (wakeLock) {
      const wl = wakeLock;
      wakeLock = null;
      wl.release().catch(() => {});
    }
  }

  function onScanSuccess(decodedText) {
    if (!isScanning) return;

    console.log(`Raw barcode from camera: "${decodedText}"`);

    // Distinct double-pulse haptic: two quick bursts with a 30ms gap
    if (navigator.vibrate) {
      navigator.vibrate([40, 30, 40]);
    }

    // Synthesized audio confirmation chime
    playBeep();

    handleBarcodeSubmission(decodedText);
  }

  function onScanFailure(error) {
    // Only log non-routine errors
    if (isScanning && !String(error).includes('NotFoundException') && !String(error).includes('No MultiFormat Readers')) {
      console.warn(`Scan error: ${error}`);
    }
  }

  async function processBarcode(barcode) {
    const lookupId = ++activeLookupId;
    lastScannedBarcode = barcode;
    console.log(`[OriginScan] Processing barcode: "${barcode}"`);

    const isOnline = typeof navigator === 'undefined' || navigator.onLine !== false;

    try {
      // Phase 1 (0 ms): instant offline GS1 + bundled country resolution
      const result = await lookup(barcode, { fetchProduct: false });
      if (lookupId !== activeLookupId) return;

      displayScanResult(result, {
        isPendingProduct: isOnline,
        isOfflineProduct: !isOnline
      });

      // Update map immediately using GS1 country name (or member nations if shared prefix)
      if (result.gs1 && result.gs1.countries && result.gs1.countries.length > 1) {
        const members = result.countryDetails?.members || result.gs1.countries;
        await showMapLocation(null, members);
      } else if (result.gs1 && result.gs1.apiName) {
        await showMapLocation(result.gs1.apiName, null, result.countryDetails?.latlng || null);
      } else {
        showMapLocation('World');
      }

      if (result.gs1 && result.gs1.found && result.gs1.type === 'country') {
        scanCount++;
        localStorage.setItem('scanCount', scanCount);
        updateScanCountUI();
        showToast(`Scanned: ${result.gs1.country}`, 'success');
        updateScanStatus('Scan successful', 'ready');
      } else if (result.gs1 && result.gs1.found) {
        scanCount++;
        localStorage.setItem('scanCount', scanCount);
        updateScanCountUI();
        showToast(`Scanned: ${result.gs1.country}`, 'info');
        updateScanStatus('Scan complete', 'ready');
      } else {
        showToast('Could not determine origin for this barcode.', 'warning');
        updateScanStatus('Unknown origin', 'error');
      }

      if (!result.checksumOk) {
        showToast('⚠️ Check digit mismatch — the barcode may be misread.', 'warning');
      }

      // Phase 2 (background): fetch Tier 2 product metadata with race guard
      if (isOnline && result.cleanCode) {
        try {
          const product = await fetchProductData(result.cleanCode, result.gs1?.type || 'country');
          if (lookupId !== activeLookupId) return;

          renderProductSection(result.gs1, product);

          if (product && product.found) {
            updateGs1Explainer(result.gs1, product);
            renderMultiCountryCards(result.gs1, result.countryDetails, product);
            const matched = findMatchedSharedMember(result.gs1, product);
            if (matched) focusCountryOnMap(matched.apiName || matched.name);
          }
        } catch (apiErr) {
          if (lookupId !== activeLookupId) return;
          console.warn('[OriginScan] Background product lookup failed:', apiErr.message);
          renderProductSection(result.gs1, null);
        }
      }
    } catch (err) {
      console.error('[OriginScan] processBarcode error:', err);
      showToast('An error occurred during lookup. Please try again.', 'error');
      updateScanStatus('Lookup error', 'error');
    }
  }

  // --- Improved Camera Initialization ---
  async function initializeCameras() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.enumerateDevices) {
      showCameraRecoveryNotice('Camera scanning is unavailable here—enter a barcode below or upload a photo.');
      updateScanStatus('Manual / upload ready', 'ready');
      if (startScanBtn) startScanBtn.disabled = true;
      return;
    }
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      cameras = (devices || []).filter(d => d.kind === 'videoinput');
      if (cameras.length > 0) {
        // Prefer main rear camera (avoid ultra-wide/macro/tele lenses that blur 1D barcodes)
        const mainBackIndex = cameras.findIndex(d => {
          const label = (d.label || '').toLowerCase();
          return (label.includes('back') || label.includes('rear') || label.includes('environment')) &&
                 !label.includes('ultra') && !label.includes('0.5') && !label.includes('macro') && !label.includes('tele');
        });
        const anyBackIndex = cameras.findIndex(d => {
          const label = (d.label || '').toLowerCase();
          return label.includes('back') || label.includes('rear') || label.includes('environment');
        });
        currentCameraIndex = mainBackIndex !== -1 ? mainBackIndex : (anyBackIndex !== -1 ? anyBackIndex : 0);
      }
      if (startScanBtn) startScanBtn.disabled = false;
    } catch (err) {
      showCameraRecoveryNotice('Camera access is currently unavailable. Enter a barcode below or upload an image instead.');
      updateScanStatus('Manual / upload ready', 'ready');
    }
  }

  // --- Functions from old app.js ---
  async function selectCameraByIndex(nextIndex) {
    if (cameras.length < 2) return;
    const idx = Number(nextIndex);
    if (!Number.isInteger(idx) || idx < 0 || idx >= cameras.length || idx === currentCameraIndex) return;
    _resetTorch();
    _resetZoom();
    await stopScanner();
    currentCameraIndex = idx;
    showToast(`Switching to ${cameras[currentCameraIndex].label || `camera ${currentCameraIndex + 1}`}`, 'info');
    setTimeout(startScanner, 100);
  }

  async function switchCamera() {
    if (cameras.length < 2) return;
    await selectCameraByIndex((currentCameraIndex + 1) % cameras.length);
  }

  // ── Camera Hardware Helpers (Torch, Zoom, Autofocus) ────────────────────

  /**
   * After the scanner starts, grab the active video track and check whether
   * the hardware advertises torch or zoom support.
   */
  function _detectCameraHardwareSupport() {
    const torchBtn = document.getElementById('toggle-torch');
    const zoomBtn = document.getElementById('toggle-zoom');

    try {
      const video = readerElement ? readerElement.querySelector('video') : null;
      if (!video || !video.srcObject) return;

      const [track] = video.srcObject.getVideoTracks();
      activeCameraTrack = track || null;

      if (!activeCameraTrack) return;

      const capabilities = activeCameraTrack.getCapabilities ? activeCameraTrack.getCapabilities() : {};

      // Torch detection
      if (torchBtn) {
        if (capabilities.torch) {
          torchBtn.style.display = 'inline-flex';
          torchBtn.setAttribute('aria-pressed', 'false');
          torchBtn.classList.remove('torch-active');
        } else {
          torchBtn.style.display = 'none';
        }
      }

      // Optical / Digital Zoom detection
      if (zoomBtn) {
        if (capabilities.zoom && capabilities.zoom.max > capabilities.zoom.min) {
          minZoom = capabilities.zoom.min || 1;
          maxZoom = capabilities.zoom.max || 1;
          currentZoom = minZoom;
          zoomBtn.style.display = 'inline-flex';
          zoomBtn.querySelector('span').textContent = `${minZoom}x`;
          zoomBtn.classList.remove('zoom-active');

          // Attach pinch-to-zoom touch gesture on the viewfinder
          _setupPinchToZoom(video, activeCameraTrack, capabilities);
        } else {
          zoomBtn.style.display = 'none';
        }
      }
    } catch (err) {
      console.warn('[OriginScan] Hardware capability detection failed:', err.message);
    }
  }

  // Alias for backwards compatibility
  const _detectTorchSupport = _detectCameraHardwareSupport;

  /**
   * Toggles the physical torch on/off via the MediaStreamTrack constraints API.
   */
  async function toggleTorch() {
    const torchBtn = document.getElementById('toggle-torch');
    if (!activeCameraTrack) return;

    try {
      isTorchOn = !isTorchOn;
      await activeCameraTrack.applyConstraints({ advanced: [{ torch: isTorchOn }] });

      if (torchBtn) {
        torchBtn.classList.toggle('torch-active', isTorchOn);
        torchBtn.setAttribute('aria-pressed', String(isTorchOn));
        torchBtn.querySelector('span').textContent = isTorchOn ? 'Torch On' : 'Torch';
      }
      showToast(isTorchOn ? 'Flashlight on' : 'Flashlight off', 'info');
    } catch (err) {
      console.warn('[OriginScan] Could not toggle torch:', err.message);
      showToast('Torch not supported on this device.', 'warning');
      isTorchOn = false;
    }
  }

  /**
   * Turns the torch off and hides the button.
   */
  function _resetTorch() {
    isTorchOn = false;
    const torchBtn = document.getElementById('toggle-torch');
    if (torchBtn) {
      torchBtn.style.display = 'none';
      torchBtn.classList.remove('torch-active');
      torchBtn.setAttribute('aria-pressed', 'false');
      torchBtn.querySelector('span').textContent = 'Torch';
    }
  }

  /**
   * Applies a specific zoom level to the active camera track.
   */
  async function _applyZoom(targetZoom) {
    if (!activeCameraTrack || maxZoom <= minZoom) return;
    try {
      const clamped = Math.min(maxZoom, Math.max(minZoom, targetZoom));
      await activeCameraTrack.applyConstraints({ advanced: [{ zoom: clamped }] });
      currentZoom = clamped;
      const zoomBtn = document.getElementById('toggle-zoom');
      if (zoomBtn) {
        const displayZoom = clamped.toFixed(1).replace(/\.0$/, '');
        zoomBtn.querySelector('span').textContent = `${displayZoom}x`;
        zoomBtn.classList.toggle('zoom-active', clamped > minZoom);
      }
    } catch (err) {
      console.warn('[OriginScan] Zoom constraint failed:', err.message);
    }
  }

  /**
   * Toggles between 1x (minZoom) and 2x (or maximum zoom).
   * Allows mobile users to stay at optimal focal distance (~15-20cm) while enlarging barcodes.
   */
  async function toggleZoom() {
    if (!activeCameraTrack || maxZoom <= minZoom) return;
    const target2x = Math.min(2.0, maxZoom);
    const nextZoom = (currentZoom >= target2x) ? minZoom : target2x;
    await _applyZoom(nextZoom);
    const label = nextZoom.toFixed(1).replace(/\.0$/, '');
    showToast(`Camera zoom set to ${label}x`, 'info');
  }

  /**
   * Resets zoom state when scanner stops or camera switches.
   */
  function _resetZoom() {
    currentZoom = 1;
    minZoom = 1;
    maxZoom = 1;
    const zoomBtn = document.getElementById('toggle-zoom');
    if (zoomBtn) {
      zoomBtn.style.display = 'none';
      zoomBtn.classList.remove('zoom-active');
      zoomBtn.querySelector('span').textContent = '1x';
    }
  }

  /**
   * Enables pinch-to-zoom gesture on the camera viewfinder element.
   */
  function _setupPinchToZoom(video, track, capabilities) {
    if (!readerElement) return;

    readerElement.addEventListener('touchstart', (e) => {
      if (e.touches.length === 2) {
        initialPinchDistance = Math.hypot(
          e.touches[0].clientX - e.touches[1].clientX,
          e.touches[0].clientY - e.touches[1].clientY
        );
        initialZoomOnPinch = currentZoom;
      }
    }, { passive: true });

    readerElement.addEventListener('touchmove', async (e) => {
      if (e.touches.length === 2 && initialPinchDistance) {
        const dist = Math.hypot(
          e.touches[0].clientX - e.touches[1].clientX,
          e.touches[0].clientY - e.touches[1].clientY
        );
        const scale = dist / initialPinchDistance;
        const newZoom = Math.min(maxZoom, Math.max(minZoom, initialZoomOnPinch * scale));
        await _applyZoom(newZoom);
      }
    }, { passive: true });

    readerElement.addEventListener('touchend', () => {
      initialPinchDistance = null;
    }, { passive: true });
  }

  async function handleFileInput(e) {
    if (e.target.files.length === 0) return;
    const imageFile = e.target.files[0];
    clearAllErrors();
    toggleLoadingOverlay(true);

    try {
      if (isScanning) await stopScanner();

      const decodedText = await detectBarcodeFromFile(imageFile);
      await handleBarcodeSubmission(decodedText);
    } catch (err) {
      updateErrorElement(fileInputErrorElement, `Error processing image. No barcode found.`);
      showToast('Failed to scan barcode from file.', 'error');
    } finally {
      toggleLoadingOverlay(false);
      if (barcodeFileInput) barcodeFileInput.value = ''; // Reset file input
    }
  }

  function clearManualInput() {
    if (manualInput) manualInput.value = '';
    updateErrorElement(manualInputErrorElement, '');
  }

  function clearAllErrors() {
    updateErrorElement(scannerErrorElement, '');
    showCameraRecoveryNotice('');
    updateErrorElement(manualInputErrorElement, '');
    updateErrorElement(fileInputErrorElement, '');
  }

  function openModal(modal) {
    if (modal) modal.classList.add('active');
  }

  function closeModal(modal) {
    if (modal) modal.classList.remove('active');
  }

  function loadScanHistory() {
    return JSON.parse(localStorage.getItem('scanHistory')) || [];
  }

  function saveScanHistory(history) {
    localStorage.setItem('scanHistory', JSON.stringify(history));
  }

  function addScanToHistory(scanItem) {
    let history = loadScanHistory();
    history.unshift(scanItem);
    if (history.length > 20) history.pop();
    saveScanHistory(history);
    renderScanHistory();
  }

  function renderScanHistory() {
    if (!scanHistoryList) return;
    scanHistoryList.replaceChildren();
    const history = loadScanHistory();

    if (history.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'empty-state';
      const icon = document.createElement('i');
      icon.className = 'fas fa-barcode';
      const p = document.createElement('p');
      p.textContent = 'No recent scans';
      empty.append(icon, p);
      scanHistoryList.appendChild(empty);
      return;
    }

    history.forEach((item, index) => {
      const el = document.createElement('div');
      el.className = 'scan-item';

      const info = document.createElement('div');
      info.className = 'scan-info';
      const flag = document.createElement('div');
      flag.className = 'scan-country-flag';
      flag.textContent = item.flag || '❓';
      const details = document.createElement('div');
      details.className = 'scan-details';
      const countrySpan = document.createElement('span');
      countrySpan.textContent = item.country || 'Unknown';
      const metaSmall = document.createElement('small');
      metaSmall.textContent = `${item.barcode || ''} | ${item.timestamp || ''}`;
      details.append(countrySpan, metaSmall);
      info.append(flag, details);

      const actions = document.createElement('div');
      actions.className = 'scan-actions';

      const viewBtn = document.createElement('button');
      viewBtn.className = 'scan-action-btn view-details-btn';
      viewBtn.title = 'View Details';
      viewBtn.setAttribute('aria-label', 'View Details');
      const eyeIcon = document.createElement('i');
      eyeIcon.className = 'fas fa-eye';
      viewBtn.appendChild(eyeIcon);
      viewBtn.addEventListener('click', () => {
        handleBarcodeSubmission(String(item.barcode || ''));
        window.scrollTo({ top: 0, behavior: 'smooth' });
      });

      const delBtn = document.createElement('button');
      delBtn.className = 'scan-action-btn delete-scan-btn';
      delBtn.title = 'Delete Scan';
      delBtn.setAttribute('aria-label', 'Delete Scan');
      const trashIcon = document.createElement('i');
      trashIcon.className = 'fas fa-trash-alt';
      delBtn.appendChild(trashIcon);
      delBtn.addEventListener('click', () => deleteScanHistoryItem(index));

      actions.append(viewBtn, delBtn);
      el.append(info, actions);
      scanHistoryList.appendChild(el);
    });
  }

  function deleteScanHistoryItem(index) {
    let history = loadScanHistory();
    history.splice(index, 1);
    saveScanHistory(history);
    renderScanHistory();
    showToast('Scan history item deleted.', 'info');
  }

  function clearAllScanHistory() {
    saveScanHistory([]);
    renderScanHistory();
    showToast('All scan history cleared!', 'info');
  }

  function exportScanHistory() {
    const history = loadScanHistory();
    if (history.length === 0) {
      showToast('No scan history to export.', 'info');
      return;
    }
    const jsonString = JSON.stringify(history, null, 2);
    const blob = new Blob([jsonString], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `scan-history-${new Date().toISOString().slice(0,10)}.json`;
    document.body.appendChild(a);
a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast('Scan history exported!', 'success');
  }

  async function shareResult() {
    const country = countryNameElement ? countryNameElement.textContent : 'N/A';
    const barcode = lastScannedBarcode || 'N/A';
    const shareUrl = `https://originscan.samin-yasar.dev?barcode=${barcode}`;
    const shareText = `I scanned a product from ${country}! Barcode: ${barcode}. Check it out on OriginScan.`;

    if (navigator.share) {
      try {
        await navigator.share({ title: 'OriginScan Result', text: shareText, url: shareUrl });
      } catch (err) {
        console.error('Share failed:', err);
      }
    } else {
      navigator.clipboard.writeText(`${shareText} ${shareUrl}`).then(() => {
        showToast('Result copied to clipboard!', 'success');
      }).catch(err => {
        showToast('Failed to copy result.', 'error');
      });
    }
  }

  async function handleReportSubmit(e) {
    e.preventDefault();
    toggleLoadingOverlay(true);
    try {
      const response = await fetch(reportForm.action, {
        method: reportForm.method,
        body: new FormData(reportForm),
        headers: { 'Accept': 'application/json' }
      });
      if (response.ok) {
        showToast('Report sent! Thank you.', 'success');
        closeModal(reportModal);
        reportForm.reset();
        openModal(thankYouModal);
      } else {
        throw new Error('Form submission failed');
      }
    } catch (error) {
      showToast('Error sending report. Please try again.', 'error');
    } finally {
      toggleLoadingOverlay(false);
    }
  }

  // --- Accessibility ---
  function applyAccessibilitySetting(key, value) {
    localStorage.setItem(key, value);
    updateUIForAccessibility();
  }

  function updateUIForAccessibility() {
    const isDarkMode = localStorage.getItem('darkMode') === 'true';
    document.body.classList.toggle('dark', isDarkMode);
    if (darkModeToggle) {
      darkModeToggle.classList.toggle('active', isDarkMode);
      darkModeToggle.querySelector('i').className = isDarkMode ? 'fas fa-sun' : 'fas fa-moon';
    }

    const fontSize = parseInt(localStorage.getItem('fontSize') || DEFAULT_FONT_SIZE);
    htmlRoot.style.fontSize = `${fontSize}px`;

    const invertColors = localStorage.getItem('invertColors') === 'true';
    document.body.classList.toggle('invert-colors', invertColors);
    if (invertColorsToggle) invertColorsToggle.classList.toggle('active', invertColors);

    const highlightLinks = localStorage.getItem('highlightLinks') === 'true';
    document.body.classList.toggle('highlight-links', highlightLinks);
    if (highlightLinksToggle) highlightLinksToggle.classList.toggle('active', highlightLinks);

    const readingGuideActive = localStorage.getItem('readingGuide') === 'true';
    document.body.classList.toggle('reading-guide-active', readingGuideActive);
    if (readingGuide) readingGuide.style.display = readingGuideActive ? 'block' : 'none';
    if (readingGuideToggle) readingGuideToggle.classList.toggle('active', readingGuideActive);
  }

  function initializeAccessibility() {
    if (accessibilityBtn && accessibilityFab) {
      accessibilityBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        accessibilityFab.classList.toggle('open');
      });
      document.addEventListener('click', (e) => {
        if (!accessibilityFab.contains(e.target) && !accessibilityBtn.contains(e.target)) {
          accessibilityFab.classList.remove('open');
        }
      });
    }

    if (darkModeToggle) darkModeToggle.addEventListener('click', () => applyAccessibilitySetting('darkMode', !document.body.classList.contains('dark')));
    if (increaseTextBtn) increaseTextBtn.addEventListener('click', () => applyAccessibilitySetting('fontSize', Math.min(MAX_FONT_SIZE, parseInt(htmlRoot.style.fontSize || DEFAULT_FONT_SIZE) + FONT_STEP)));
    if (decreaseTextBtn) decreaseTextBtn.addEventListener('click', () => applyAccessibilitySetting('fontSize', Math.max(MIN_FONT_SIZE, parseInt(htmlRoot.style.fontSize || DEFAULT_FONT_SIZE) - FONT_STEP)));
    if (resetTextBtn) resetTextBtn.addEventListener('click', () => applyAccessibilitySetting('fontSize', DEFAULT_FONT_SIZE));
    if (invertColorsToggle) invertColorsToggle.addEventListener('click', () => applyAccessibilitySetting('invertColors', localStorage.getItem('invertColors') !== 'true'));
    if (highlightLinksToggle) highlightLinksToggle.addEventListener('click', () => applyAccessibilitySetting('highlightLinks', localStorage.getItem('highlightLinks') !== 'true'));
    if (readingGuideToggle) readingGuideToggle.addEventListener('click', () => applyAccessibilitySetting('readingGuide', localStorage.getItem('readingGuide') !== 'true'));

    if (readingGuide) window.addEventListener('mousemove', (e) => {
      if (localStorage.getItem('readingGuide') === 'true') readingGuide.style.transform = `translateY(${e.clientY}px)`;
    });

    if (resetAccessibilityBtn) resetAccessibilityBtn.addEventListener('click', () => {
      ['darkMode', 'fontSize', 'invertColors', 'highlightLinks', 'readingGuide'].forEach(key => localStorage.removeItem(key));
      updateUIForAccessibility();
      showToast('Accessibility settings reset.', 'info');
    });

    updateUIForAccessibility();
  }

  // --- Clipboard Paste Handler ---
  // Lets desktop users paste a barcode number directly with Cmd+V / Ctrl+V.
  // If the pasted content looks like a barcode (all digits, right length), we
  // populate the manual input and trigger a lookup automatically.
  function setupPasteHandler() {
    document.addEventListener('paste', (e) => {
      // Don't interfere if the user is pasting into the manual input itself
      if (document.activeElement === manualInput) return;

      const text = (e.clipboardData || window.clipboardData).getData('text');
      if (!text) return;

      const digits = text.trim().replace(/\D/g, '');
      if (digits.length >= 8 && digits.length <= 14) {
        e.preventDefault();
        if (manualInput) manualInput.value = digits;
        handleBarcodeSubmission(digits);
        showToast('Barcode pasted from clipboard!', 'info');
      }
    });
  }

  // --- Event Listeners Setup ---
  function setupEventListeners() {
    // Scanner
    if (startScanBtn) startScanBtn.addEventListener('click', startScanner);
    if (stopScanBtn) stopScanBtn.addEventListener('click', stopScanner);
    if (switchCameraBtn) switchCameraBtn.addEventListener('click', switchCamera);
    if (cameraSelect) cameraSelect.addEventListener('change', (e) => selectCameraByIndex(e.target.value));
    if (openScanHistoryBtn) {
      openScanHistoryBtn.addEventListener('click', () => {
        const historyDetails = document.getElementById('scan-history');
        if (historyDetails) historyDetails.open = true;
        if (scanHistoryList) scanHistoryList.scrollIntoView({ behavior: 'smooth' });
      });
    }
    if (mode1dBtn) mode1dBtn.addEventListener('click', () => setScanMode('1d'));
    if (modeAllBtn) modeAllBtn.addEventListener('click', () => setScanMode('all'));
    if (importFromFileBtn) importFromFileBtn.addEventListener('click', () => barcodeFileInput.click());
    if (barcodeFileInput) barcodeFileInput.addEventListener('change', handleFileInput);
    if (enhanceScanBtn) enhanceScanBtn.addEventListener('click', handleEnhanceAndScan);

    // Torch toggle — button is only shown when hardware supports it
    const torchBtn = document.getElementById('toggle-torch');
    if (torchBtn) torchBtn.addEventListener('click', toggleTorch);

    // Zoom toggle — button is only shown when camera hardware supports zoom
    const zoomBtn = document.getElementById('toggle-zoom');
    if (zoomBtn) zoomBtn.addEventListener('click', toggleZoom);

    // Manual Input
    if (checkManualBtn) checkManualBtn.addEventListener('click', () => handleBarcodeSubmission(manualInput.value));
    if (clearInputBtn) clearInputBtn.addEventListener('click', clearManualInput);
    if (manualInput) manualInput.addEventListener('keypress', (e) => {
      if (e.key === 'Enter') handleBarcodeSubmission(manualInput.value);
    });
    document.querySelectorAll('.example-chip').forEach(chip => {
      chip.addEventListener('click', () => {
        const code = chip.dataset.barcode;
        if (!code) return;
        if (manualInput) manualInput.value = code;
        handleBarcodeSubmission(code);
      });
    });

    // Map Controls
    if (zoomInBtn) zoomInBtn.addEventListener('click', () => map && map.zoomIn());
    if (zoomOutBtn) zoomOutBtn.addEventListener('click', () => map && map.zoomOut());
    if (resetViewBtn) resetViewBtn.addEventListener('click', () => showMapLocation('World'));

    // Modals
    if (helpBtn) helpBtn.addEventListener('click', () => openModal(helpModal));
    if (closeHelpModalBtn) closeHelpModalBtn.addEventListener('click', () => closeModal(helpModal));
    if (helpModal) helpModal.addEventListener('click', (e) => e.target === helpModal && closeModal(helpModal));
    if (changelogBtn) changelogBtn.addEventListener('click', () => openModal(changelogModal));
    if (closeChangelogBtn) closeChangelogBtn.addEventListener('click', () => closeModal(changelogModal));
    if (changelogModal) changelogModal.addEventListener('click', (e) => e.target === changelogModal && closeModal(changelogModal));

    // Report Modal
    if (reportSuspiciousBtn) reportSuspiciousBtn.addEventListener('click', () => {
      if (reportBarcodeInput) reportBarcodeInput.value = lastScannedBarcode || '';
      openModal(reportModal);
    });
    if (closeReportModalBtn) closeReportModalBtn.addEventListener('click', () => closeModal(reportModal));
    if (reportModal) reportModal.addEventListener('click', (e) => e.target === reportModal && closeModal(reportModal));
    if (reportForm) reportForm.addEventListener('submit', handleReportSubmit);

    // Thank You Modal
    if (closeThankYouModalBtn) closeThankYouModalBtn.addEventListener('click', () => closeModal(thankYouModal));
    if (dismissThankYouBtn) dismissThankYouBtn.addEventListener('click', () => closeModal(thankYouModal));
    if (thankYouModal) thankYouModal.addEventListener('click', (e) => e.target === thankYouModal && closeModal(thankYouModal));

    // Keyboard support: Escape closes any active modal
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        [reportModal, helpModal, changelogModal, thankYouModal].forEach(m => {
          if (m && m.classList.contains('active')) closeModal(m);
        });
      }
    });

    // Actions
    if (shareResultBtn) shareResultBtn.addEventListener('click', shareResult);
    if (clearResultBtn) clearResultBtn.addEventListener('click', resetProductOriginDisplay);
    if (clearHistoryBtn) clearHistoryBtn.addEventListener('click', clearAllScanHistory);
    if (exportDataBtn) exportDataBtn.addEventListener('click', exportScanHistory);

    // Global error handler
    window.onerror = (message, source, lineno, colno, error) => {
      console.error('Global error:', { message, source, lineno, colno, error });
      updateErrorElement(scannerErrorElement, `An unexpected error occurred. Please refresh the page.`);
    };
  }

  // --- App Entry Point ---
  initializeApp();
  setupEventListeners();
  setupPasteHandler();
  initPWA();

})
