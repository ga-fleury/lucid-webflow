// ============================================================================
// Lucid Framework Core: The central namespace and initialization logic.
// This code should be bundled and loaded on every page.
// ============================================================================

// Configuration is loaded from window.LucidConfig (set by the site's config)
// Falls back to sensible defaults if not configured
const _getLucidConfig = () => (typeof window !== 'undefined' && window.LucidConfig) || {};

const LUCID_ENV_DOMAINS = (() => {
  const config = _getLucidConfig();
  return {
    production: config.domains?.production || [],
    stage: config.domains?.staging || config.domains?.stage || [],
    local: config.domains?.local || ['localhost', '127.0.0.1', '::1']
  };
})();

const LUCID_ENVIRONMENTS = (() => {
  const config = _getLucidConfig();
  return {
    production: {
      manifestUrl: config.manifestUrl || null,
      bundleBaseUrl: config.bundleBaseUrl || null
    },
    stage: {
      manifestUrl: config.stageManifestUrl || null,
      bundleBaseUrl: config.stageBundleBaseUrl || null
    },
    local: {
      manifestUrl: null,
      bundleBaseUrl: null
    }
  };
})();

function resolveLucidEnvironment() {
  if (typeof window === 'undefined') {
    return 'production';
  }

  const globalConfig = (window.__LUCID_CONFIG__ = window.__LUCID_CONFIG__ || {});

  const forcedEnv =
    globalConfig.environment ||
    globalConfig.env ||
    window.__LUCID_ENV__ ||
    new URLSearchParams(window.location.search).get('lucid_env');

  if (forcedEnv && LUCID_ENVIRONMENTS[forcedEnv]) {
    globalConfig.environment = forcedEnv;
    window.__LUCID_ENV__ = forcedEnv;
    return forcedEnv;
  }

  const hostname = (window.location && window.location.hostname ? window.location.hostname : '').toLowerCase();
  const matchesDomain = (list) =>
    Array.isArray(list) && list.some((domain) => domain && hostname === domain.toLowerCase());

  if (matchesDomain(LUCID_ENV_DOMAINS.local)) {
    globalConfig.environment = 'local';
    window.__LUCID_ENV__ = 'local';
    return 'local';
  }

  if (matchesDomain(LUCID_ENV_DOMAINS.stage)) {
    globalConfig.environment = 'stage';
    window.__LUCID_ENV__ = 'stage';
    return 'stage';
  }

  if (matchesDomain(LUCID_ENV_DOMAINS.production)) {
    globalConfig.environment = 'production';
    window.__LUCID_ENV__ = 'production';
    return 'production';
  }

  const stageHostPatterns = [
    /(^|\.)stage(\.|-)/,
    /(^|\.)staging(\.|-)/,
    /(^|\.)preview(\.|-)/,
    /\.webflow\.io$/,
    /-stage\b/
  ];

  const isStageHost = stageHostPatterns.some((pattern) => pattern.test(hostname));
  const resolvedEnv = isStageHost ? 'stage' : 'production';

  globalConfig.environment = resolvedEnv;
  window.__LUCID_ENV__ = resolvedEnv;
  return resolvedEnv;
}

const LUCID_ENVIRONMENT = resolveLucidEnvironment();
const LUCID_ENV_DEFAULTS = LUCID_ENVIRONMENTS[LUCID_ENVIRONMENT] || LUCID_ENVIRONMENTS.production;

const LUCID_MANIFEST_URL =
  (typeof window !== 'undefined' &&
    window.__LUCID_CONFIG__ &&
    typeof window.__LUCID_CONFIG__.manifestUrl === 'string' &&
    window.__LUCID_CONFIG__.manifestUrl.trim()) ||
  LUCID_ENV_DEFAULTS.manifestUrl;

if (typeof window !== 'undefined') {
  window.__LUCID_CONFIG__ = window.__LUCID_CONFIG__ || {};
  if (!window.__LUCID_CONFIG__.manifestUrl && LUCID_MANIFEST_URL) {
    window.__LUCID_CONFIG__.manifestUrl = LUCID_MANIFEST_URL;
  }
  if (!window.__LUCID_CONFIG__.bundleBaseUrl && LUCID_ENV_DEFAULTS.bundleBaseUrl) {
    window.__LUCID_CONFIG__.bundleBaseUrl = LUCID_ENV_DEFAULTS.bundleBaseUrl;
  }
}

window.Lucid = {
  /**
   * Framework version for compatibility checking
   */
  version: '1.1.5',

  /**
   * Debug mode flag - automatically enabled on non-production domains
   * Can be overridden by setting window.Lucid.debug = false or via LucidConfig.debug
   */
  debug: (function() {
    if (typeof window === 'undefined' || !window.location) return false;

    // Allow explicit override via LucidConfig
    const config = _getLucidConfig();
    if (typeof config.debug === 'boolean') {
      return config.debug;
    }

    // Allow explicit override via Lucid object
    if (typeof window !== 'undefined' && window.Lucid && typeof window.Lucid.debug === 'boolean') {
      return window.Lucid.debug;
    }

    // Check if current hostname is in production domains list
    const hostname = window.location.hostname.toLowerCase();
    const productionDomains = LUCID_ENV_DOMAINS.production || [];
    const isProd = productionDomains.some(domain =>
      domain && hostname === domain.toLowerCase()
    );
    return !isProd;
  })(),

  /**
   * Log level configuration
   * 0 = silent, 1 = errors only, 2 = warnings + errors, 3 = info + warnings + errors
   */
  logLevel: 1,

  /**
   * A registry for all available module classes.
   * Modules register themselves here.
   */
  modules: {},

  /**
   * Tracks initialized module instances to prevent duplicates
   * and allow for cleanup.
   */
  instances: new WeakMap(),
  __bootstrapStarted: false,

  /**
   * The central Event Bus for decoupled communication between modules.
   */
  bus: {
    events: {},
    
    subscribe(event, callback) {
      if (!this.events[event]) {
        this.events[event] = [];
      }
      this.events[event].push(callback);
    },
    
    unsubscribe(event, callback) {
      if (this.events[event]) {
        this.events[event] = this.events[event].filter(cb => cb !== callback);
      }
    },
    
    publish(event, data = {}) {
      if (this.events[event]) {
        this.events[event].forEach(callback => {
          try {
            callback(data);
          } catch (error) {
            console.error(`Error in event handler for "${event}":`, error);
          }
        });
      }
    }
  },

  /**
   * Logging utility with configurable levels
   * @param {string} level - Log level ('error', 'warn', 'info', 'debug')
   * @param {...any} args - Arguments to log
   */
  log: function(level, ...args) {
    // Handle legacy usage where first arg might not be a level
    if (typeof level !== 'string' || !['error', 'warn', 'info', 'debug'].includes(level)) {
      // Legacy usage: log('message') - treat as info level
      args = [level, ...args];
      level = 'info';
    }

    const levelMap = { error: 1, warn: 2, info: 3, debug: 3 };
    const currentLevel = levelMap[level] || 3;
    
    if (this.logLevel >= currentLevel) {
      const prefix = level === 'error' ? '[Lucid Error]' : 
                    level === 'warn' ? '[Lucid Warning]' : 
                    '[Lucid]';
      console[level === 'error' ? 'error' : level === 'warn' ? 'warn' : 'log'](prefix, ...args);
    }
  },

  /**
   * Convenience methods for different log levels
   */
  logError: function(...args) { this.log('error', ...args); },
  logWarn: function(...args) { this.log('warn', ...args); },
  logInfo: function(...args) { this.log('info', ...args); },
  logDebug: function(...args) { this.log('debug', ...args); },

  /**
   * Runtime configuration for manifest-driven loading and bundle resolution.
   */
  config: {
    manifestUrl: LUCID_MANIFEST_URL,
    bundleBaseUrl:
      typeof window !== 'undefined' && typeof window.__LUCID_BUNDLE_BASE_URL__ === 'string'
        ? window.__LUCID_BUNDLE_BASE_URL__
        : (typeof window !== 'undefined' &&
            window.__LUCID_CONFIG__ &&
            typeof window.__LUCID_CONFIG__.bundleBaseUrl === 'string'
          ? window.__LUCID_CONFIG__.bundleBaseUrl
          : LUCID_ENV_DEFAULTS.bundleBaseUrl),
    manifestCacheTtl: 5 * 60 * 1000,
    hashParamLength: 8,
    vendorReadyTimeout: 4000,
    enablePrefetch: true,  // Enable smart prefetching
    prefetchDelay: 2000,   // Wait 2s after page load before prefetching
    prefetchStagger: 500   // Delay between each prefetch request
  },

  __scriptNonce:
    typeof document !== 'undefined' && document.currentScript && document.currentScript.nonce
      ? document.currentScript.nonce
      : null,

  /**
   * Cached manifest data once loaded from CDN and computed bundle state.
   */
  manifest: null,
  pageBundle: null,
  __manifestPromise: null,
  __bundleLoadPromises: {},
  __vendorBundlePromise: null,

  /**
   * Utility functions for common operations
   */
  utils: {
    /**
     * Throttle function execution
     * @param {Function} func - Function to throttle
     * @param {number} delay - Delay in milliseconds
     * @returns {Function} Throttled function
     */
    throttle: function(func, delay) {
      let timeoutId;
      let lastExecTime = 0;

      return function throttled(...args) {
        const currentTime = Date.now();
        const timeSinceLastExec = currentTime - lastExecTime;
        const execute = () => {
          lastExecTime = Date.now();
          func.apply(this, args);
        };

        if (timeSinceLastExec >= delay) {
          execute();
        } else {
          clearTimeout(timeoutId);
          timeoutId = setTimeout(execute, delay - timeSinceLastExec);
        }
      };
    },

    /**
     * Debounce function execution
     * @param {Function} func - Function to debounce
     * @param {number} delay - Delay in milliseconds
     * @returns {Function} Debounced function
     */
    debounce: function(func, delay) {
      let timeoutId;

      return function debounced(...args) {
        clearTimeout(timeoutId);
        timeoutId = setTimeout(() => {
          func.apply(this, args);
        }, delay);
      };
    },

    /**
     * Get current viewport dimensions
     * @returns {Object} Viewport information
     */
    getViewport: function() {
      return {
        width: window.innerWidth,
        height: window.innerHeight,
        orientation: window.innerWidth > window.innerHeight ? 'landscape' : 'portrait',
        devicePixelRatio: window.devicePixelRatio || 1
      };
    },

    /**
     * Get current breakpoint based on width
     * @returns {string} Current breakpoint name
     */
    getBreakpoint: function() {
      const width = window.innerWidth;
      if (width < 768) return 'mobile';
      if (width < 992) return 'tablet';
      if (width < 1024) return 'desktop';
      if (width < 1216) return 'widescreen';
      if (width < 1408) return 'fullhd';
      return 'ultrahd';
    }
  },

  /**
   * Resize handler configuration and management
   */
  resize: {
    initialized: false,
    throttleDelay: 15,
    lastBreakpoint: null,

    /**
     * Initialize resize handling
     */
    init: function() {
      if (this.initialized) return;


      const lucid = window.Lucid;
      const resizeHandler = lucid.utils.throttle(() => {
        const viewport = lucid.utils.getViewport();
        const breakpoint = lucid.utils.getBreakpoint();

        lucid.logDebug('Resize event:', { ...viewport, breakpoint });

        // Publish resize event with viewport data
        lucid.bus.publish('framework:resize', {
          ...viewport,
          breakpoint: breakpoint,
          timestamp: Date.now()
        });

        // Publish breakpoint change event if changed
        if (this.lastBreakpoint && this.lastBreakpoint !== breakpoint) {
          lucid.logDebug('Breakpoint changed:', this.lastBreakpoint, '→', breakpoint);
          lucid.bus.publish('framework:breakpointChanged', {
            from: this.lastBreakpoint,
            to: breakpoint,
            ...viewport
          });
        }
        this.lastBreakpoint = breakpoint;
      }, this.throttleDelay);

      // Add resize listener
      window.addEventListener('resize', resizeHandler);

      // Store initial breakpoint
      this.lastBreakpoint = lucid.utils.getBreakpoint();

      // Publish initial size event
      const initialViewport = lucid.utils.getViewport();
      lucid.bus.publish('framework:initialSize', {
        ...initialViewport,
        breakpoint: this.lastBreakpoint,
        timestamp: Date.now()
      });

      this.initialized = true;
      window.Lucid.logDebug('Resize handler initialized');
    },

    /**
     * Set throttle delay for resize events
     * @param {number} delay - New delay in milliseconds
     */
    setThrottleDelay: function(delay) {
      this.throttleDelay = delay;
      window.Lucid.logDebug('Resize throttle delay set to:', delay + 'ms');
      // Note: This will take effect on next init() call
    }
  },

  /**
   * Scroll handler configuration and management
   */
  scroll: {
    initialized: false,
    throttleDelay: 15,
    lastScrollY: 0,
    lastDirection: null,

    /**
     * Initialize scroll handling
     */
    init: function() {
      if (this.initialized) {
        window.Lucid.logDebug('Scroll handler already initialized, skipping');
        return;
      }

      const lucid = window.Lucid;
      this.lastScrollY = window.scrollY;

      lucid.logDebug('Initializing scroll handler, initial scrollY:', this.lastScrollY);

      const scrollHandler = lucid.utils.throttle(() => {
        const currentScrollY = window.scrollY;
        const direction = currentScrollY > this.lastScrollY ? 'down' : 'up';
        const delta = currentScrollY - this.lastScrollY;

        // console.log('[Lucid] Scroll event detected:', { scrollY: currentScrollY, direction, delta });

        // Publish scroll event with scroll data
        lucid.bus.publish('framework:scroll', {
          scrollY: currentScrollY,
          direction: direction,
          delta: delta,
          timestamp: Date.now()
        });

        // Publish direction change event if direction changed
        if (this.lastDirection && this.lastDirection !== direction) {
          // this.log('[Lucid] Scroll direction changed:', this.lastDirection, '→', direction);
          lucid.bus.publish('framework:scrollDirectionChanged', {
            from: this.lastDirection,
            to: direction,
            scrollY: currentScrollY
          });
        }

        this.lastScrollY = currentScrollY;
        this.lastDirection = direction;
      }, this.throttleDelay);

      // Add scroll listener
      window.addEventListener('scroll', scrollHandler, { passive: true });
      lucid.logDebug('Scroll listener attached to window');

      // Publish initial scroll position
      lucid.bus.publish('framework:initialScroll', {
        scrollY: this.lastScrollY,
        timestamp: Date.now()
      });

      this.initialized = true;
      lucid.logDebug('Scroll handler initialized successfully');
    },

    /**
     * Set throttle delay for scroll events
     * @param {number} delay - New delay in milliseconds
     */
    setThrottleDelay: function(delay) {
      this.throttleDelay = delay;
      window.Lucid.logDebug('Scroll throttle delay set to:', delay + 'ms');
      // Note: This will take effect on next init() call
    }
  },

  /**
   * Accessibility and performance detection
   * Monitors user preferences and device state to optimize animations
   */
  accessibility: {
    initialized: false,
    prefersReducedMotion: false,
    lowBattery: false,
    batterySupported: false,

    /**
     * Initialize accessibility detection
     */
    init: function() {
      if (this.initialized) {
        window.Lucid.logDebug('Accessibility handler already initialized, skipping');
        return;
      }

      const lucid = window.Lucid;

      // Detect prefers-reduced-motion
      const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
      this.prefersReducedMotion = mediaQuery.matches;

      lucid.logDebug('Accessibility: prefers-reduced-motion =', this.prefersReducedMotion);

      // Listen for changes to reduced motion preference
      const handleMotionChange = (e) => {
        const oldValue = this.prefersReducedMotion;
        this.prefersReducedMotion = e.matches;
        
        lucid.logDebug('Accessibility: prefers-reduced-motion changed to', this.prefersReducedMotion);
        
        lucid.bus.publish('framework:prefersReducedMotionChanged', {
          prefersReducedMotion: this.prefersReducedMotion,
          previous: oldValue,
          timestamp: Date.now()
        });
      };

      // Use the proper method based on browser support
      if (mediaQuery.addEventListener) {
        mediaQuery.addEventListener('change', handleMotionChange);
      } else if (mediaQuery.addListener) {
        // Fallback for older browsers
        mediaQuery.addListener(handleMotionChange);
      }

      // Publish initial state
      lucid.bus.publish('framework:accessibilityState', {
        prefersReducedMotion: this.prefersReducedMotion,
        lowBattery: this.lowBattery,
        batterySupported: this.batterySupported,
        timestamp: Date.now()
      });

      // Detect battery status if available
      if ('getBattery' in navigator) {
        this.batterySupported = true;
        
        navigator.getBattery().then((battery) => {
          // Check initial battery state
          this.updateBatteryState(battery);
          
          // Listen for battery changes
          battery.addEventListener('levelchange', () => {
            this.updateBatteryState(battery);
          });
          
          battery.addEventListener('chargingchange', () => {
            this.updateBatteryState(battery);
          });
        }).catch(error => {
          lucid.logDebug('Accessibility: Battery API error', error);
          this.batterySupported = false;
        });
      } else {
        lucid.logDebug('Accessibility: Battery API not supported');
      }

      this.initialized = true;
      window.Lucid.logDebug('Accessibility handler initialized');
    },

    /**
     * Update battery state and publish changes
     * @param {BatteryManager} battery - Battery manager object
     */
    updateBatteryState: function(battery) {
      const lucid = window.Lucid;
      
      // Consider low battery if:
      // - Battery level is below 20% AND
      // - Device is not charging
      const wasLowBattery = this.lowBattery;
      this.lowBattery = battery.level < 0.20 && !battery.charging;
      
      if (wasLowBattery !== this.lowBattery) {
        lucid.logDebug('Accessibility: lowBattery changed to', this.lowBattery, 
          `(level: ${Math.round(battery.level * 100)}%, charging: ${battery.charging})`);
        
        lucid.bus.publish('framework:lowBatteryChanged', {
          lowBattery: this.lowBattery,
          batteryLevel: battery.level,
          charging: battery.charging,
          previous: wasLowBattery,
          timestamp: Date.now()
        });

        // Also publish updated accessibility state
        lucid.bus.publish('framework:accessibilityState', {
          prefersReducedMotion: this.prefersReducedMotion,
          lowBattery: this.lowBattery,
          batterySupported: this.batterySupported,
          batteryLevel: battery.level,
          charging: battery.charging,
          timestamp: Date.now()
        });
      }
    },

    /**
     * Check if animations should be reduced
     * @returns {boolean} True if animations should be reduced
     */
    shouldReduceMotion: function() {
      return this.prefersReducedMotion || this.lowBattery;
    }
  },

  /**
   * Determine the manifest endpoint that should be used for bundle loading.
   * @returns {string|null}
   */
  getManifestUrl: function() {
    if (this.config.manifestUrl) {
      return this.config.manifestUrl;
    }
    if (this.manifest && typeof this.manifest.manifestUrl === 'string') {
      return this.manifest.manifestUrl;
    }
    return LUCID_MANIFEST_URL;
  },

  /**
   * Resolve the base URL used when constructing bundle URLs.
   * @returns {string|null}
   */
  getBundleBaseUrl: function() {
    if (this.config.bundleBaseUrl) {
      return this.normalizeBundleUrl(this.config.bundleBaseUrl, this.manifest);
    }
    if (typeof window !== 'undefined' && window.__LUCID_CONFIG__) {
      const config = window.__LUCID_CONFIG__;
      if (config && typeof config.bundleBaseUrl === 'string') {
        return this.normalizeBundleUrl(config.bundleBaseUrl, this.manifest);
      }
    }
    if (typeof window !== 'undefined' && typeof window.__LUCID_BUNDLE_BASE_URL__ === 'string') {
      return this.normalizeBundleUrl(window.__LUCID_BUNDLE_BASE_URL__, this.manifest);
    }
    if (this.manifest) {
      if (typeof this.manifest.assetBaseUrl === 'string') {
        return this.normalizeBundleUrl(this.manifest.assetBaseUrl, this.manifest);
      }
      if (typeof this.manifest.bundleBaseUrl === 'string') {
        return this.normalizeBundleUrl(this.manifest.bundleBaseUrl, this.manifest);
      }
    }
    return null;
  },

  /**
   * Update the cached bundle base URL (used when manifest provides one).
   * @param {string|null} url
   */
  setBundleBaseUrl: function(url) {
    if (typeof url === 'string' && url.trim()) {
      const normalized = this.normalizeBundleUrl(url.trim(), this.manifest);
      this.config.bundleBaseUrl = normalized;
      return normalized;
    }
    return null;
  },

  /**
   * Remove site-specific path segments that are not present on the CDN.
   * @param {string} url
   * @param {object|null} manifestContext
   * @returns {string}
   */
  normalizeBundleUrl: function(url, manifestContext = null) {
    if (typeof url !== 'string' || !url) {
      return url;
    }

    const manifestRef = manifestContext || this.manifest;
    const siteId =
      manifestRef && typeof manifestRef.siteId === 'string' ? manifestRef.siteId.trim() : '';

    if (!siteId) {
      return url;
    }

    const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const safeSiteId = escapeRegex(siteId);

    const segmentPattern = new RegExp(`(lucid/scripts/)${safeSiteId}/`, 'g');
    const trailingPattern = new RegExp(`(lucid/scripts/)${safeSiteId}(?=$|[?#])`, 'g');

    let normalized = url.replace(segmentPattern, '$1').replace(trailingPattern, '$1');

    // Collapse accidental double slashes that are not part of the protocol scheme.
    normalized = normalized.replace(/([^:])\/\/+/g, '$1/');

    return normalized;
  },

  /**
   * Ensure page bundle assets are requested from the `/pages` directory.
   * @param {string} value
   * @returns {string}
   */
  ensurePageBundleSuffix: function(value) {
    if (typeof value !== 'string' || !value.trim()) {
      return value;
    }
    if (value.includes('/pages/')) {
      return value;
    }
    const trimmed = value.trim();
    if (trimmed.endsWith('/')) {
      return `${trimmed}pages/`;
    }
    if (!trimmed.includes('/')) {
      return `pages/${trimmed}`;
    }
    const segments = trimmed.split('/');
    const filename = segments.pop();
    if (!filename) {
      segments.push('pages');
      return segments.join('/');
    }
    segments.push('pages', filename);
    return segments.join('/');
  },

  /**
   * For fully-qualified URLs, ensure the `/pages` segment is present before the filename.
   * @param {string} url
   * @returns {string}
   */
  ensurePageBundleUrl: function(url) {
    if (typeof url !== 'string' || !url || url.includes('/pages/')) {
      return url;
    }

    const isAbsolute = /^[a-zA-Z][a-zA-Z\d+\-.]*:/.test(url) || url.startsWith('//');
    if (!isAbsolute) {
      return url.replace(/\/([^\/?#]+)([?#]|$)/, '/pages/$1$2');
    }

    const rewritePath = (pathname) => {
      if (!pathname || pathname.endsWith('/')) {
        return pathname;
      }
      if (pathname.includes('/pages/')) {
        return pathname;
      }
      const segments = pathname.split('/');
      const filename = segments.pop();
      if (!filename) {
        segments.push('pages');
        return segments.join('/');
      }
      segments.push('pages', filename);
      return segments.join('/');
    };

    try {
      const originFallback =
        typeof window !== 'undefined' && window.location && window.location.origin
          ? window.location.origin
          : 'https://example.com';
      const urlObj = new URL(url, originFallback);
      const rewritten = rewritePath(urlObj.pathname);
      if (rewritten && rewritten !== urlObj.pathname) {
        urlObj.pathname = rewritten;
        return urlObj.toString();
      }
    } catch (error) {
      // If URL parsing fails (e.g., malformed relative URL), fall back to regex substitution.
      return url.replace(/\/([^\/?#]+)([?#]|$)/, '/pages/$1$2');
    }

    return url;
  },

  /**
   * Fetch the manifest (with caching) and ensure vendor/global/page bundles are loaded.
   * Safe to invoke multiple times; reuses the pending request.
   * @param {boolean} [force=false]
   * @returns {Promise<void>}
   */
  ensureManifestBundles: function(force = false) {
    if (typeof window === 'undefined') {
      return Promise.resolve();
    }

    if (isDevMode()) {
      this.logDebug('Manifest loader skipped in dev mode');
      return Promise.resolve();
    }

    const manifestUrl = this.getManifestUrl();
    if (!manifestUrl) {
      this.logWarn('No manifest URL configured; manifest loader disabled');
      return Promise.resolve();
    }

    if (!force && this.__manifestPromise) {
      return this.__manifestPromise;
    }

    this.__manifestPromise = this.fetchManifest(manifestUrl)
      .then((payload) => {
        const manifest = this.normalizeManifest(payload);
        if (!manifest) {
          throw new Error('Manifest payload invalid or empty');
        }
        manifest.manifestUrl = manifestUrl;
        this.manifest = manifest;
        window.__LucidManifest = manifest;
        
        // Set global version for debugging
        if (manifest.version) {
          window.VERSION = manifest.version;
          console.info('[Lucid] Manifest version:', manifest.version);
          this.logInfo(`Version: ${manifest.version}`);
        }
        
        if (typeof window !== 'undefined') {
          const globalConfig = (window.__LUCID_CONFIG__ = window.__LUCID_CONFIG__ || {});
          globalConfig.manifestUrl = manifestUrl;
          if (manifest.version) {
            globalConfig.version = manifest.version;
          }
        }

        const derivedBase =
          manifest.assetBaseUrl || manifest.bundleBaseUrl || this.config.bundleBaseUrl;
        const normalizedBase = derivedBase ? this.normalizeBundleUrl(derivedBase, manifest) : null;
        if (normalizedBase) {
          this.config.bundleBaseUrl = normalizedBase;
          if (typeof window !== 'undefined' && window.__LUCID_CONFIG__) {
            window.__LUCID_CONFIG__.bundleBaseUrl = normalizedBase;
          }
        }

        const relativeBundleRoot = manifest && manifest.bundleRoot
          ? manifest.bundleRoot.replace(/^lucid\/scripts\//, '').replace(/\/$/, '')
          : null;

        if (relativeBundleRoot) {
          const currentBase = this.config.bundleBaseUrl || normalizedBase || '';
          const rootUrl = this.joinUrl(currentBase, `${relativeBundleRoot}/`);
          const normalizedRootUrl = this.normalizeBundleUrl(rootUrl, manifest);
          const ensuredRootUrl = normalizedRootUrl.endsWith('/') ? normalizedRootUrl : `${normalizedRootUrl}/`;
          this.config.bundleBaseUrl = ensuredRootUrl;
          if (typeof window !== 'undefined' && window.__LUCID_CONFIG__) {
            window.__LUCID_CONFIG__.bundleBaseUrl = ensuredRootUrl;
          }
        }

        if (
          manifest.vendor &&
          Array.isArray(manifest.vendor.globals) &&
          !Array.isArray(window.__LucidVendorGlobals)
        ) {
          window.__LucidVendorGlobals = manifest.vendor.globals;
          if (typeof window !== 'undefined') {
            const globalConfig = (window.__LUCID_CONFIG__ = window.__LUCID_CONFIG__ || {});
            globalConfig.vendorGlobals = manifest.vendor.globals;
          }
        }

        this.bus.publish('framework:manifestLoaded', { manifest });

        const pageMatch = this.resolvePageFromManifest(manifest);
        if (pageMatch) {
          this.pageBundle = {
            pageId: pageMatch.pageId,
            ...pageMatch.entry
          };
          this.logDebug(`Resolved page bundle "${pageMatch.pageId}" via ${pageMatch.reason}`);
          if (typeof window !== 'undefined') {
            const globalConfig = (window.__LUCID_CONFIG__ = window.__LUCID_CONFIG__ || {});
            globalConfig.pageId = pageMatch.pageId;
            if (pageMatch.entry?.bundleSlug) {
              globalConfig.bundleSlug = pageMatch.entry.bundleSlug;
            }
          }
        } else {
          this.pageBundle = null;
        }

        return this.loadBundlesFromManifest(manifest, pageMatch);
      })
      .catch((error) => {
        this.__manifestPromise = null;
        throw error;
      });

    return this.__manifestPromise;
  },

  /**
   * Fetch manifest JSON with optional sessionStorage caching.
   * @param {string} manifestUrl
   * @returns {Promise<any>}
   */
  fetchManifest: function(manifestUrl) {
    const cached = this.loadManifestFromCache(manifestUrl);
    if (cached) {
      this.logDebug(`Using cached manifest (age ${Math.round(cached.age / 1000)}s)`);
      return Promise.resolve(cached.payload);
    }

    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    let timeoutId = null;
    if (controller) {
      timeoutId = window.setTimeout(() => controller.abort(), 8000);
    }

    return fetch(manifestUrl, {
      credentials: 'omit',
      cache: 'no-cache',
      mode: 'cors',
      signal: controller ? controller.signal : undefined
    })
      .then((response) => {
        if (timeoutId) {
          clearTimeout(timeoutId);
        }
        if (!response.ok) {
          throw new Error(`Manifest request failed: ${response.status} ${response.statusText}`);
        }
        return response.json();
      })
      .then((payload) => {
        this.storeManifestInCache(manifestUrl, payload);
        return payload;
      });
  },

  /**
   * Attempt to read a cached manifest entry from sessionStorage.
   * @param {string} manifestUrl
   * @returns {{payload: any, age: number}|null}
   */
  loadManifestFromCache: function(manifestUrl) {
    if (!this.config.manifestCacheTtl || this.config.manifestCacheTtl <= 0) {
      return null;
    }
    try {
      const storage = window.sessionStorage;
      const cacheKey = this.buildManifestCacheKey(manifestUrl);
      if (!storage || !cacheKey) return null;
      const raw = storage.getItem(cacheKey);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed.timestamp !== 'number') {
        storage.removeItem(cacheKey);
        return null;
      }
      const age = Date.now() - parsed.timestamp;
      if (age > this.config.manifestCacheTtl) {
        storage.removeItem(cacheKey);
        return null;
      }
      return { payload: parsed.payload, age };
    } catch (error) {
      this.logDebug('Manifest cache read failed', error);
      return null;
    }
  },

  /**
   * Persist manifest payload in sessionStorage for quick reloads.
   * @param {string} manifestUrl
   * @param {any} payload
   */
  storeManifestInCache: function(manifestUrl, payload) {
    if (!this.config.manifestCacheTtl || this.config.manifestCacheTtl <= 0) {
      return;
    }
    try {
      const storage = window.sessionStorage;
      const cacheKey = this.buildManifestCacheKey(manifestUrl);
      if (!storage || !cacheKey) return;
      storage.setItem(
        cacheKey,
        JSON.stringify({
          timestamp: Date.now(),
          payload
        })
      );
    } catch (error) {
      this.logDebug('Manifest cache write failed', error);
    }
  },

  /**
   * Build a deterministic cache key for the manifest URL.
   * @param {string} manifestUrl
   * @returns {string|null}
   */
  buildManifestCacheKey: function(manifestUrl) {
    if (!manifestUrl) {
      return null;
    }
    return `lucid:manifest:${manifestUrl}`;
  },

  /**
   * Normalize manifest structure (handles array/object page maps).
   * @param {any} raw
   * @returns {object|null}
   */
  normalizeManifest: function(raw) {
    if (!raw || typeof raw !== 'object') {
      return null;
    }
    const manifest = { ...raw };
    manifest.global = raw.global ? { ...raw.global } : undefined;
    manifest.vendor = raw.vendor ? { ...raw.vendor } : undefined;

    const pagesMap = {};
    const pageList = [];
    const rawPages = raw.pages;

    if (Array.isArray(rawPages)) {
      rawPages.forEach((entry) => {
        if (!entry || !entry.pageId) {
          return;
        }
        const clone = { ...entry };
        pagesMap[entry.pageId] = clone;
        pageList.push({ pageId: entry.pageId, ...clone });
      });
    } else if (rawPages && typeof rawPages === 'object') {
      Object.keys(rawPages).forEach((pageId) => {
        const entry = rawPages[pageId];
        if (!entry) return;
        const clone = { ...entry };
        pagesMap[pageId] = clone;
        pageList.push({ pageId, ...clone });
      });
    }

    manifest.pages = pagesMap;
    manifest.pageList = pageList;
    return manifest;
  },

  /**
   * Identify the correct page bundle based on DOM markers and location.
   * @param {object} manifest
   * @returns {{pageId: string, entry: any, reason: string}|null}
   */
  resolvePageFromManifest: function(manifest) {
    if (!manifest || !Array.isArray(manifest.pageList) || manifest.pageList.length === 0) {
      return null;
    }

    const { ids, slugs, paths } = this.getCandidatePageIdentifiers();

    for (const candidate of ids) {
      const entry = manifest.pages[candidate.value];
      if (entry) {
        return { pageId: candidate.value, entry, reason: candidate.source };
      }
    }

    for (const candidate of slugs) {
      const normalizedSlug = candidate.value.toLowerCase();
      const match = manifest.pageList.find((page) => {
        return (
          (page.bundleSlug && page.bundleSlug.toLowerCase() === normalizedSlug) ||
          (page.slug && typeof page.slug === 'string' && page.slug.toLowerCase() === normalizedSlug)
        );
      });
      if (match) {
        return { pageId: match.pageId, entry: manifest.pages[match.pageId], reason: candidate.source };
      }
    }

    for (const candidate of paths) {
      const normalizedCandidate = this.normalizePath(candidate.value);
      if (!normalizedCandidate) continue;
      
      // First try exact path matching
      const exactMatch = manifest.pageList.find((page) => {
        const candidates = [];
        if (page.primaryPath) candidates.push(page.primaryPath);
        if (Array.isArray(page.paths)) candidates.push(...page.paths);
        if (page.slug) candidates.push(page.slug);
        if (page.bundleSlug) candidates.push(page.bundleSlug);
        return candidates.some((value) => this.normalizePath(value) === normalizedCandidate);
      });
      if (exactMatch) {
        return { pageId: exactMatch.pageId, entry: manifest.pages[exactMatch.pageId], reason: candidate.source };
      }
      
      // Try wildcard pattern matching for collection templates
      const patternMatch = manifest.pageList.find((page) => {
        if (!page.pattern) return false;
        return this.matchPattern(normalizedCandidate, page.pattern);
      });
      if (patternMatch) {
        const matchedEntry = manifest.pages[patternMatch.pageId];
        
        return { 
          pageId: patternMatch.pageId, 
          entry: matchedEntry, 
          reason: `${candidate.source} (pattern: ${patternMatch.pattern})`
        };
      }
    }

    return null;
  },

  /**
   * Gather candidate identifiers from globals, dataset attributes, and meta tags.
   * @returns {{ids: Array<{value: string, source: string}>, slugs: Array<{value: string, source: string}>, paths: Array<{value: string, source: string}>}}
   */
  getCandidatePageIdentifiers: function() {
    const ids = [];
    const slugs = [];
    const paths = [];

    if (typeof window !== 'undefined') {
      if (typeof window.__LUCID_PAGE_ID__ === 'string') {
        ids.push({ value: window.__LUCID_PAGE_ID__, source: 'window.__LUCID_PAGE_ID__' });
      }
      if (typeof window.__LUCID_PAGE_SLUG__ === 'string') {
        slugs.push({ value: window.__LUCID_PAGE_SLUG__, source: 'window.__LUCID_PAGE_SLUG__' });
      }
      if (typeof window.__LUCID_PAGE_PATH__ === 'string') {
        paths.push({ value: window.__LUCID_PAGE_PATH__, source: 'window.__LUCID_PAGE_PATH__' });
      }
    }

    if (typeof document !== 'undefined') {
      const metaId = document.querySelector('meta[name="lucid:page-id"]');
      if (metaId) {
        const content = metaId.getAttribute('content');
        if (content) {
          ids.push({ value: content, source: 'meta[name="lucid:page-id"]' });
        }
      }
      const metaSlug = document.querySelector('meta[name="lucid:page-slug"]');
      if (metaSlug) {
        const content = metaSlug.getAttribute('content');
        if (content) {
          slugs.push({ value: content, source: 'meta[name="lucid:page-slug"]' });
        }
      }
      const metaPath = document.querySelector('meta[name="lucid:page-path"]');
      if (metaPath) {
        const content = metaPath.getAttribute('content');
        if (content) {
          paths.push({ value: content, source: 'meta[name="lucid:page-path"]' });
        }
      }

      const candidates = [document.documentElement, document.body].filter(Boolean);
      candidates.forEach((element) => {
        const idAttr = element.getAttribute('data-lucid-page-id');
        if (idAttr) {
          ids.push({ value: idAttr, source: `${element.tagName.toLowerCase()}[data-lucid-page-id]` });
        }
        const slugAttr = element.getAttribute('data-lucid-page-slug');
        if (slugAttr) {
          slugs.push({
            value: slugAttr,
            source: `${element.tagName.toLowerCase()}[data-lucid-page-slug]`
          });
        }
        const pathAttr = element.getAttribute('data-lucid-page-path');
        if (pathAttr) {
          paths.push({
            value: pathAttr,
            source: `${element.tagName.toLowerCase()}[data-lucid-page-path]`
          });
        }
      });
    }

    if (typeof window !== 'undefined' && window.location && typeof window.location.pathname === 'string') {
      paths.push({ value: window.location.pathname, source: 'window.location.pathname' });
    }

    return { ids, slugs, paths };
  },

  /**
   * Normalize a path (ensures leading slash, strips trailing slash except for root).
   * @param {string} path
   * @returns {string|null}
   */
  normalizePath: function(path) {
    if (!path || typeof path !== 'string') {
      return null;
    }
    let value = path.trim();
    if (!value) {
      return null;
    }
    try {
      value = decodeURIComponent(value);
    } catch (error) {
      // ignore decode errors
    }
    if (!value.startsWith('/')) {
      value = `/${value}`;
    }
    if (value.length > 1 && value.endsWith('/')) {
      value = value.slice(0, -1);
    }
    return value.toLowerCase();
  },

  /**
   * Match a path against a wildcard pattern
   * Supports ** for deep matching (e.g., "/faqs/**" matches "/faqs/anything/nested")
   * @param {string} path - The path to test
   * @param {string} pattern - The pattern to match against
   * @returns {boolean} True if path matches pattern
   */
  matchPattern: function(path, pattern) {
    if (!path || !pattern) return false;
    
    // Normalize both path and pattern
    const normalizedPath = this.normalizePath(path);
    const normalizedPattern = this.normalizePath(pattern);
    
    if (!normalizedPath || !normalizedPattern) return false;
    
    // Exact match
    if (normalizedPath === normalizedPattern) return true;
    
    // Convert glob pattern to regex
    // ** matches any number of path segments (including 0)
    // * matches a single path segment
    let regexPattern = normalizedPattern
      .replace(/[.+?^${}()|[\]\\]/g, '\\$&') // Escape special regex chars
      .replace(/\*\*/g, '___DOUBLESTAR___') // Temporarily replace **
      .replace(/\*/g, '[^/]+') // * matches anything except /
      .replace(/___DOUBLESTAR___/g, '.*'); // ** matches anything including /
    
    // Ensure pattern matches the entire path
    regexPattern = `^${regexPattern}$`;
    
    const regex = new RegExp(regexPattern);
    return regex.test(normalizedPath);
  },

  /**
   * Sequentially load vendor, global, and page bundles derived from the manifest.
   * @param {object} manifest
   * @param {{pageId: string, entry: any}|null} pageMatch
   * @returns {Promise<object>}
   */
  loadBundlesFromManifest: function(manifest, pageMatch) {
    const tasks = [];
    const vendorEntry = manifest.vendor;
    const globalEntry = manifest.global;
    const pageEntry = pageMatch ? pageMatch.entry : null;

    // Note: CSS is now inlined into global.js, no separate styles loading needed

    if (vendorEntry) {
      const vendorUrl = this.buildBundleUrl(vendorEntry, manifest, 'vendor');
      if (vendorUrl) {
        window.__LUCID_VENDOR_URL__ = vendorUrl;
        tasks.push(() => {
          this.__vendorBundlePromise = this.loadBundleScript(vendorUrl, {
            type: 'vendor',
            hash: vendorEntry.hash,
            version: manifest.version
          });
          return this.__vendorBundlePromise.catch((error) => {
            console.error('[Lucid] Vendor bundle failed to load:', error);
          });
        });
      } else {
        console.warn('[Lucid] Unable to derive vendor bundle URL from manifest');
      }
    }

    if (globalEntry) {
      const globalUrl = this.buildBundleUrl(globalEntry, manifest, 'global');
      if (globalUrl) {
        tasks.push(() =>
          this.loadBundleScript(globalUrl, {
            type: 'global',
            hash: globalEntry.hash,
            version: manifest.version
          })
        );
      } else {
        console.error('[Lucid] Unable to derive global bundle URL from manifest');
      }
    } else {
      console.error('[Lucid] Manifest is missing the global bundle entry');
    }

    if (pageEntry) {
      const pageUrl = this.buildBundleUrl(pageEntry, manifest, 'page');
      if (pageUrl) {
        tasks.push(() =>
          this.loadBundleScript(pageUrl, {
            type: 'page',
            hash: pageEntry.hash,
            version: manifest.version,
            pageId: pageMatch.pageId
          })
        );
      } else {
        console.warn('[Lucid] Unable to derive page bundle URL from manifest');
      }
    }

    return tasks
      .reduce(
        (chain, task) =>
          chain.then(() => task()).catch((error) => {
            console.error('[Lucid] Bundle load error:', error);
          }),
        Promise.resolve()
      )
      .then(() => manifest);
  },

  /**
   * Construct an absolute bundle URL with cache-busting query params.
   * @param {object} entry
   * @param {object} manifest
   * @returns {string|null}
   */
  buildBundleUrl: function(entry, manifest, bundleType = null) {
    if (!entry) {
      return null;
    }

    const manifestUrl = this.getManifestUrl();
    let origin = typeof window !== 'undefined' ? window.location.origin : '';

    if (manifestUrl && typeof URL !== 'undefined') {
      try {
        const urlObj = new URL(manifestUrl, origin);
        origin = urlObj.origin;
      } catch (error) {
        // ignore parse errors, fallback to window origin
      }
    }

    const configuredBase = this.getBundleBaseUrl();
    let candidateUrl = null;

    if (entry.hostedUrl) {
      candidateUrl = entry.hostedUrl;
    } else if (entry.cdnUrl) {
      candidateUrl = entry.cdnUrl;
    } else if (configuredBase) {
      let suffix =
        entry.fileName || entry.filename || (entry.bundleSlug ? `${entry.bundleSlug}.js` : null);
      const bundleRoot = manifest && manifest.bundleRoot ? manifest.bundleRoot.replace(/\/$/, '') : null;
      const trimPrefix = (value) => {
        if (!value) return null;
        if (bundleRoot && value.startsWith(bundleRoot)) {
          const remainder = value.slice(bundleRoot.length);
          return remainder.startsWith('/') ? remainder.slice(1) : remainder;
        }
        return value;
      };
      if (!suffix) {
        suffix = trimPrefix(entry.r2Key) || trimPrefix(entry.blobPath) || entry.r2Key || entry.blobPath || '';
      }
      if (bundleType === 'page' && suffix && !/^\s*$/.test(suffix)) {
        suffix = this.ensurePageBundleSuffix(suffix);
      }
      candidateUrl = this.joinUrl(configuredBase, suffix || '');
    } else if (entry.r2Key) {
      const r2Path = bundleType === 'page' ? this.ensurePageBundleSuffix(entry.r2Key) : entry.r2Key;
      candidateUrl = this.joinUrl(`${origin}/`, r2Path);
    } else if (entry.blobPath) {
      const blobPath =
        bundleType === 'page' ? this.ensurePageBundleSuffix(entry.blobPath) : entry.blobPath;
      candidateUrl = this.joinUrl(`${origin}/`, blobPath);
    } else if (entry.bundleSlug) {
      let base = `${origin}/`;
      if (manifestUrl && typeof URL !== 'undefined') {
        try {
          base = new URL('./', manifestUrl).toString();
        } catch (error) {
          // ignore
        }
      }
      const slugFile =
        bundleType === 'page' ? this.ensurePageBundleSuffix(`${entry.bundleSlug}.js`) : `${entry.bundleSlug}.js`;
      candidateUrl = this.joinUrl(base, slugFile);
    }

    if (!candidateUrl) {
      return null;
    }

    candidateUrl = this.normalizeBundleUrl(candidateUrl, manifest);
    if (bundleType === 'page') {
      candidateUrl = this.ensurePageBundleUrl(candidateUrl);
    }

    return this.appendCacheBustingParams(candidateUrl, entry.hash, manifest?.version);
  },

  /**
   * Append version/hash parameters to a bundle URL.
   * @param {string} url
   * @param {string} hash
   * @param {string} version
   * @returns {string}
   */
  appendCacheBustingParams: function(url, hash, version) {
    if (!hash && !version) {
      return url;
    }

    const shortHash =
      hash && typeof hash === 'string'
        ? hash.substring(0, this.config.hashParamLength || 8)
        : null;

    try {
      const urlObj = new URL(url, typeof window !== 'undefined' ? window.location.origin : undefined);
      if (version) {
        urlObj.searchParams.set('v', version);
      }
      if (shortHash) {
        urlObj.searchParams.set('h', shortHash);
      }
      return urlObj.toString();
    } catch (error) {
      const params = [];
      if (version) {
        params.push(`v=${encodeURIComponent(version)}`);
      }
      if (shortHash) {
        params.push(`h=${encodeURIComponent(shortHash)}`);
      }
      if (!params.length) {
        return url;
      }
      const separator = url.indexOf('?') === -1 ? '?' : '&';
      return `${url}${separator}${params.join('&')}`;
    }
  },

  /**
   * Join a base URL with a relative path, tolerating already-absolute inputs.
   * @param {string} base
   * @param {string} path
   * @returns {string}
   */
  joinUrl: function(base, path) {
    if (!base) {
      return path || '';
    }
    if (!path) {
      return base;
    }
    try {
      return new URL(path, base).toString();
    } catch (error) {
      const normalizedBase = base.endsWith('/') ? base : `${base}/`;
      const normalizedPath = path.startsWith('/') ? path.slice(1) : path;
      return `${normalizedBase}${normalizedPath}`;
    }
  },

  /**
   * Dynamically inject a bundle script and return a promise that resolves on load.
   * @param {string} url
   * @param {object} meta
   * @returns {Promise<HTMLScriptElement>}
   */
  loadBundleScript: function(url, meta = {}) {
    if (!url) {
      return Promise.resolve();
    }
    const key = `${meta.type || 'script'}:${url}`;
    if (this.__bundleLoadPromises[key]) {
      return this.__bundleLoadPromises[key];
    }

    if (typeof document === 'undefined') {
      return Promise.reject(new Error('Bundle loader requires a document context'));
    }

    const existing =
      meta.type && document.querySelector(`script[data-lucid-bundle="${meta.type}"]`);
    if (existing) {
      const existingHash = existing.getAttribute('data-lucid-hash');
      const state = existing.getAttribute('data-lucid-state');
      if (!meta.hash || existingHash === meta.hash) {
        if (state === 'loaded') {
          return Promise.resolve(existing);
        }
        return new Promise((resolve, reject) => {
          existing.addEventListener('load', () => resolve(existing), { once: true });
          existing.addEventListener(
            'error',
            () => reject(new Error(`Existing bundle script failed to load: ${url}`)),
            { once: true }
          );
        });
      }
    }

    const promise = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = url;
      script.async = false;
      script.defer = false;
      script.setAttribute('data-lucid-state', 'loading');
      if (meta.type) {
        script.setAttribute('data-lucid', meta.type);
        script.setAttribute('data-lucid-bundle', meta.type);
      }
      if (meta.hash) {
        script.setAttribute('data-lucid-hash', meta.hash);
      }
      if (meta.version) {
        script.setAttribute('data-lucid-version', meta.version);
      }
      if (meta.pageId) {
        script.setAttribute('data-lucid-page-id', meta.pageId);
      }
      if (meta.integrity) {
        script.integrity = meta.integrity;
      }
      if (meta.crossOrigin) {
        script.crossOrigin = meta.crossOrigin;
      } else if (this.getBundleBaseUrl()) {
        script.crossOrigin = 'anonymous';
      }
      if (this.__scriptNonce) {
        script.nonce = this.__scriptNonce;
      }

      script.addEventListener(
        'load',
        () => {
          script.setAttribute('data-lucid-state', 'loaded');
          resolve(script);
        },
        { once: true }
      );
      script.addEventListener(
        'error',
        () => {
          script.setAttribute('data-lucid-state', 'error');
          reject(new Error(`Failed to load bundle script: ${url}`));
        },
        { once: true }
      );

      document.head.appendChild(script);
    });

    this.__bundleLoadPromises[key] = promise;
    return promise;
  },

  /**
   * The primary entry point for the framework.
   * This should be called once the initial DOM is ready.
   */
  init: function() {
    this.logInfo('Lucid Framework initializing...');
    const runBootstrap = () => {
      if (this.__bootstrapStarted) {
        return;
      }
      this.__bootstrapStarted = true;
      this.startupAfterVendors();
    };

    this.ensureManifestBundles()
      .catch((error) => {
        console.error('[Lucid] Manifest preload failed:', error);
      })
      .then(() => this.ensureVendorsReady(this.config.vendorReadyTimeout))
      .then(runBootstrap)
      .catch((error) => {
        console.error('[Lucid] Vendor preload failed:', error);
        runBootstrap();
      });
  },

  ensureVendorsReady: function(timeoutMs = this.config.vendorReadyTimeout) {
    const vendorGlobals = Array.isArray(window.__LucidVendorGlobals)
      ? window.__LucidVendorGlobals.filter(Boolean)
      : ['gsap', 'ScrollTrigger', 'Draggable', 'lottie'];

    const checkNames = [];
    vendorGlobals.forEach((name) => {
      if (!name) return;
      checkNames.push(name);
      if (typeof name === 'string' && name.includes('/')) {
        checkNames.push(name.split('/').pop());
      }
    });
    const globalsToCheck = Array.from(new Set(checkNames.filter(Boolean)));

    const hasAll = () => globalsToCheck.every((name) => typeof window[name] !== 'undefined');
    const reportMissing = () => globalsToCheck.filter((name) => typeof window[name] === 'undefined');
    const effectiveTimeout =
      typeof timeoutMs === 'number' && Number.isFinite(timeoutMs) ? timeoutMs : this.config.vendorReadyTimeout;

    if (hasAll()) {
      return Promise.resolve();
    }

    if (this.__vendorBundlePromise) {
      return this.__vendorBundlePromise
        .catch((error) => {
          console.error('[Lucid] Vendor bundle load failed:', error);
        })
        .then(() => this.waitForVendorGlobals(globalsToCheck, effectiveTimeout));
    }

    const lucid = this;
    const existingScript = document.querySelector('script[data-lucid="vendor"]');
    const vendorScript = existingScript || this.injectVendorScript();
    if (!vendorScript) {
      console.warn('[Lucid] Vendor script tag not found; proceeding without vendor preload.');
      return Promise.resolve();
    }

    if (!vendorScript.hasAttribute('data-lucid')) {
      vendorScript.setAttribute('data-lucid', 'vendor');
    }

    return new Promise((resolve) => {
      let resolved = false;
      const cleanupListeners = () => {
        window.removeEventListener('lucid:vendors-ready', onVendorsReady);
        vendorScript.removeEventListener('error', onError);
        vendorScript.removeEventListener('load', onLoad);
        clearTimeout(timeoutId);
      };
      const finalize = () => {
        if (resolved) return;
        resolved = true;
        lucid.waitForVendorGlobals(globalsToCheck, effectiveTimeout).then(resolve);
      };

      const onVendorsReady = () => {
        const missing = reportMissing();
        if (missing.length) {
          console.warn('[Lucid] Vendor bundle ready but missing globals:', missing.join(', '));
        }
        cleanupListeners();
        finalize();
      };

      const onError = () => {
        console.error('[Lucid] Vendor bundle failed to load:', vendorScript.src);
        cleanupListeners();
        finalize();
      };

      const onLoad = () => {
        vendorScript.setAttribute('data-loaded', 'true');
        if (window.__LucidVendorReady || hasAll()) {
          onVendorsReady();
        }
      };

      window.addEventListener('lucid:vendors-ready', onVendorsReady, { once: true });
      vendorScript.addEventListener('error', onError, { once: true });
      vendorScript.addEventListener('load', onLoad, { once: true });

      const timeoutId = window.setTimeout(() => {
        const missing = reportMissing();
        if (missing.length) {
          console.warn(
            `[Lucid] Vendor bundle timed out after ${effectiveTimeout}ms; missing globals: ${missing.join(', ')}`
          );
        }
        cleanupListeners();
        finalize();
      }, effectiveTimeout);

      if (window.__LucidVendorReady) {
        onVendorsReady();
      } else if (vendorScript.getAttribute('data-loaded') === 'true' && hasAll()) {
        onVendorsReady();
      }
    });
  },

  waitForVendorGlobals: function(globals, timeoutMs) {
    if (!Array.isArray(globals) || globals.length === 0) {
      return Promise.resolve();
    }
    const effectiveTimeout =
      typeof timeoutMs === 'number' && Number.isFinite(timeoutMs) ? timeoutMs : this.config.vendorReadyTimeout;
    const deadline = Date.now() + effectiveTimeout;

    return new Promise((resolve) => {
      const check = () => {
        const missing = globals.filter((name) => typeof window[name] === 'undefined');
        if (missing.length === 0) {
          resolve();
          return;
        }
        if (Date.now() >= deadline) {
          console.warn('[Lucid] Vendor globals missing after timeout:', missing.join(', '));
          resolve();
          return;
        }
        window.setTimeout(check, 50);
      };
      check();
    });
  },

  injectVendorScript: function() {
    const vendorUrl = window.__LUCID_VENDOR_URL__;
    if (!vendorUrl) {
      return null;
    }
    const script = document.createElement('script');
    script.src = vendorUrl;
    script.async = false;
    script.setAttribute('data-lucid', 'vendor');
    document.head.appendChild(script);
    return script;
  },

  startupAfterVendors: function() {
    const vendorGlobals = Array.isArray(window.__LucidVendorGlobals)
      ? window.__LucidVendorGlobals.filter(Boolean)
      : [];
    if (vendorGlobals.length) {
      const missing = vendorGlobals.filter((name) => typeof window[name] === 'undefined');
      if (missing.length) {
        console.warn('[Lucid] Proceeding without vendor globals:', missing.join(', '));
      }
    }

    // Initialize resize, scroll, and accessibility handlers first
    this.resize.init();
    this.scroll.init();
    this.accessibility.init();

    // Set up global event listeners for module interactions
    this.setupGlobalListeners();

    // Initialize all modules found on the initial page load.
    this.initPageModules(document.body);

    // Publish framework ready event
    this.bus.publish('framework:ready');

    this.logInfo('Lucid Framework initialization complete');

    // Start prefetching linked pages in the background
    this.prefetchPageBundles();
  },

  /**
   * Sets up global event listeners for module interactions
   * This allows modules to trigger framework-level actions
   */
  setupGlobalListeners: function() {
    const lucid = this;

    // Listen for resize request from any module
    // Modules can publish 'framework:requestResize' when they change the layout
    this.bus.subscribe('framework:requestResize', function(data) {
      // lucid.log('Resize requested by module', data);

      // Optional delay can be passed in the event data
      const delay = data && data.delay ? data.delay : 50;

      setTimeout(() => {
        // Force a resize event to update all modules
        const viewport = lucid.utils.getViewport();
        const breakpoint = lucid.utils.getBreakpoint();

        lucid.bus.publish('framework:resize', {
          ...viewport,
          breakpoint: breakpoint,
          timestamp: Date.now(),
          trigger: data ? data.source : 'module-request'
        });
      }, delay);
    });

    this.logDebug('Global event listeners initialized');
  },

  /**
   * Scans a container for elements with `data-module` and initializes them.
   * This function is designed to be re-runnable for SPA page transitions.
   * @param {HTMLElement} container - The DOM element to scan for modules. Defaults to document.body.
   */
  initPageModules: function(container = document.body) {
    const moduleElements = container.querySelectorAll('[data-module]');
    this.logDebug(`Found ${moduleElements.length} module element(s)`);

    moduleElements.forEach(element => {
      // Skip if already initialized (either in instances registry or has data-module-initialized attribute)
      if (this.instances.has(element) || element.hasAttribute('data-module-initialized')) {
        // this.logDebug('Module already initialized, skipping:', element);
        return;
      }

      const moduleNames = element.dataset.module;
      if (!moduleNames) return;

      // Support multiple modules per element (space-separated)
      const moduleList = moduleNames.split(' ').filter(name => name.trim());

      moduleList.forEach(moduleName => {
        this.initModule(element, moduleName);
      });
    });
  },

  /**
   * Initialize a single module on an element
   * @param {HTMLElement} element - The DOM element to attach the module to
   * @param {string} moduleName - The name of the module to initialize
   */
  initModule: function(element, moduleName) {
    this.logDebug(`Initializing module: ${moduleName}`);

    // Parse options from data-options attribute if present
    let options = {};
    if (element.dataset.options) {
      try {
        options = JSON.parse(element.dataset.options);
      } catch (error) {
        console.error(`[Lucid] Failed to parse options for module ${moduleName}:`, error);
      }
    }

    // Check if the module class is already registered (for non-dynamic imports)
    if (this.modules[moduleName]) {
      try {
        const ModuleClass = this.modules[moduleName];
        const instance = new ModuleClass(element, options);
        
        // Track the instance
        if (!this.instances.has(element)) {
          this.instances.set(element, []);
        }
        this.instances.get(element).push(instance);

        this.logDebug(`Module ${moduleName} initialized successfully`);
      } catch (error) {
        console.error(`[Lucid] Failed to initialize module ${moduleName}:`, error);
      }
      return;
    }

    // Try to load from manifest first (emergency fallback modules)
    const tryManifestModule = () => {
      if (this.manifest && this.manifest.modules && this.manifest.modules[moduleName]) {
        const moduleInfo = this.manifest.modules[moduleName];
        const moduleUrl = moduleInfo.hostedUrl || this.buildModuleUrl(moduleInfo, moduleName);
        
        if (moduleUrl) {
          this.logDebug(`Loading module ${moduleName} from manifest: ${moduleUrl}`);
          return import(moduleUrl)
            .then(module => {
              const ModuleClass = module.default;
              if (ModuleClass) {
                // Register the module class for future use
                // This prevents duplicate loading attempts for the same module
                this.modules[moduleName] = ModuleClass;
                
                try {
                  const instance = new ModuleClass(element, options);
                  
                  // Track the instance
                  if (!this.instances.has(element)) {
                    this.instances.set(element, []);
                  }
                  this.instances.get(element).push(instance);

                  this.logDebug(`Module ${moduleName} loaded from manifest and initialized`);
                  return true;
                } catch (error) {
                  console.error(`[Lucid] Failed to initialize module ${moduleName} from manifest:`, error);
                  return false;
                }
              } else {
                console.error(`[Lucid] Module ${moduleName} from manifest has no default export`);
                return false;
              }
            })
            .catch(error => {
              console.warn(`[Lucid] Failed to load module ${moduleName} from manifest:`, error);
              return false;
            });
        }
      }
      return Promise.resolve(false);
    };

    // Fallback to dynamic import for code-splitting
    // First try manifest, then compiled modules, then source modules
    const tryPaths = [
      `/lucid/modules-compiled/${moduleName}.js`,
      `/lucid/modules/${moduleName}.js`
    ];

    const tryImport = (paths) => {
      if (paths.length === 0) {
        console.error(`[Lucid] Module not found: ${moduleName}`);
        return;
      }

      const [currentPath, ...remainingPaths] = paths;
      
      const resolvedPath = (function resolveImportPath(path) {
        // If it's already an absolute URL, leave it alone
        if (/^https?:\/\//i.test(path)) {
          return path;
        }

        try {
          const baseOrigin =
            (typeof window !== 'undefined' && window.location && window.location.origin) ||
            (typeof document !== 'undefined' && document.baseURI
              ? new URL(document.baseURI).origin
              : null);

          if (baseOrigin) {
            return new URL(path, baseOrigin).toString();
          }
        } catch (error) {
          console.warn('[Lucid] Failed to resolve import path, falling back to original path:', path, error);
        }

        // Fallback to original path if we can't resolve it
        return path;
      })(currentPath);

      import(resolvedPath)
        .then(module => {
          const ModuleClass = module.default;
          if (ModuleClass) {
            // Register the module class for future use
            // This prevents duplicate loading attempts for the same module
            this.modules[moduleName] = ModuleClass;
            
            try {
              const instance = new ModuleClass(element, options);
              
              // Track the instance
              if (!this.instances.has(element)) {
                this.instances.set(element, []);
              }
              this.instances.get(element).push(instance);

              this.logDebug(`Module ${moduleName} loaded dynamically and initialized`);
            } catch (error) {
              console.error(`[Lucid] Failed to initialize dynamically loaded module ${moduleName}:`, error);
            }
          } else {
            console.error(`[Lucid] Module ${moduleName} has no default export`);
          }
        })
        .catch(error => {
          // Try next path
          if (remainingPaths.length > 0) {
            tryImport(remainingPaths);
          } else {
            console.error(`[Lucid] Failed to load module ${moduleName} (path: ${resolvedPath}):`, error);
          }
        });
    };

    // Try manifest first, then fall back to local paths
    tryManifestModule().then(success => {
      if (!success) {
        tryImport(tryPaths);
      }
    });
  },

  /**
   * Destroy all module instances in a container
   * Useful for cleanup during SPA navigation
   * @param {HTMLElement} container - The container to clean up
   */
  destroyModules: function(container = document.body) {
    const moduleElements = container.querySelectorAll('[data-module]');
    
    moduleElements.forEach(element => {
      const instances = this.instances.get(element);
      if (instances) {
        instances.forEach(instance => {
          if (typeof instance.destroy === 'function') {
            try {
              instance.destroy();
            } catch (error) {
              console.error('[Lucid] Error destroying module:', error);
            }
          }
        });
        this.instances.delete(element);
      }
    });
  },

  /**
   * Register a module class for immediate use (no dynamic import needed)
   * @param {string} name - The module name
   * @param {Function} ModuleClass - The module class constructor
   */
  registerModule: function(name, ModuleClass) {
    this.logDebug(`Registering module: ${name}`);
    this.modules[name] = ModuleClass;
  },

  /**
   * Build a module URL from manifest info
   * @param {object} moduleInfo - Module info from manifest
   * @param {string} moduleName - The module name
   * @returns {string|null} The module URL
   */
  buildModuleUrl: function(moduleInfo, moduleName) {
    if (!moduleInfo) {
      return null;
    }

    // Try to build URL similar to buildBundleUrl logic
    const manifestUrl = this.getManifestUrl();
    let origin = typeof window !== 'undefined' ? window.location.origin : '';

    if (manifestUrl && typeof URL !== 'undefined') {
      try {
        const urlObj = new URL(manifestUrl, origin);
        origin = urlObj.origin;
      } catch (error) {
        // ignore parse errors, fallback to window origin
      }
    }

    const configuredBase = this.getBundleBaseUrl();
    let candidateUrl = null;

    // First try hostedUrl if available
    if (moduleInfo.hostedUrl) {
      candidateUrl = moduleInfo.hostedUrl;
    } 
    // Then try building from baseUrl if available
    else if (configuredBase) {
      // Use blobPath or r2Key as suffix if available (like buildBundleUrl does)
      // This preserves the version directory in the path
      let suffix = moduleInfo.blobPath || moduleInfo.r2Key;
      
      if (suffix) {
        // Trim bundleRoot prefix if it exists (similar to buildBundleUrl logic)
        const bundleRoot = this.manifest && this.manifest.bundleRoot 
          ? this.manifest.bundleRoot.replace(/\/$/, '') 
          : null;
        if (bundleRoot && suffix.startsWith(bundleRoot)) {
          const remainder = suffix.slice(bundleRoot.length);
          suffix = remainder.startsWith('/') ? remainder.slice(1) : remainder;
        }
        candidateUrl = this.joinUrl(configuredBase, suffix);
      } else {
        // Fallback to generic path if blobPath/r2Key not available
        candidateUrl = this.joinUrl(configuredBase, `modules/${moduleName}.js`);
      }
    }
    // Fall back to using blobPath or r2Key from manifest with origin
    else if (moduleInfo.blobPath) {
      candidateUrl = this.joinUrl(`${origin}/`, moduleInfo.blobPath);
    } else if (moduleInfo.r2Key) {
      candidateUrl = this.joinUrl(`${origin}/`, moduleInfo.r2Key);
    }

    if (!candidateUrl) {
      return null;
    }

    // Normalize the URL
    candidateUrl = this.normalizeBundleUrl(candidateUrl, this.manifest);
    
    // Add cache-busting params
    if (moduleInfo.hash || this.manifest?.version) {
      candidateUrl = this.appendCacheBustingParams(candidateUrl, moduleInfo.hash, this.manifest?.version);
    }

    return candidateUrl;
  },

  /**
   * Check if browser conditions are favorable for prefetching
   * @returns {boolean} True if prefetching is allowed
   */
  shouldPrefetch: function() {
    if (!this.config.enablePrefetch) {
      return false;
    }

    // Check if browser supports connection API
    const connection = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
    
    if (connection) {
      // Respect data saver mode
      if (connection.saveData === true) {
        this.logDebug('Prefetch disabled: data saver mode enabled');
        return false;
      }

      // Only prefetch on fast connections (4g or better)
      const effectiveType = connection.effectiveType;
      if (effectiveType && effectiveType !== '4g' && effectiveType !== '5g') {
        this.logDebug('Prefetch disabled: slow connection detected', effectiveType);
        return false;
      }
    }

    return true;
  },

  /**
   * Find page bundles linked from the current page
   * @returns {Array<{pageId: string, entry: object, url: string}>}
   */
  getLinkedPageBundles: function() {
    if (!this.manifest || !this.manifest.pageList) {
      return [];
    }

    const linkedPages = new Set();
    const currentPageId = this.pageBundle?.pageId;

    // Find all internal links on the page
    const links = document.querySelectorAll('a[href]');
    
    links.forEach(link => {
      try {
        const href = link.getAttribute('href');
        if (!href || href.startsWith('#') || href.startsWith('mailto:') || href.startsWith('tel:')) {
          return;
        }

        // Parse URL - handle both relative and absolute
        const url = new URL(href, window.location.origin);
        
        // Skip external links
        if (url.origin !== window.location.origin) {
          return;
        }

        const pathname = this.normalizePath(url.pathname);
        if (!pathname) return;

        // Find matching page in manifest
        const match = this.manifest.pageList.find(page => {
          if (page.pageId === currentPageId) return false; // Skip current page
          
          const candidates = [];
          if (page.primaryPath) candidates.push(this.normalizePath(page.primaryPath));
          if (Array.isArray(page.paths)) {
            page.paths.forEach(p => candidates.push(this.normalizePath(p)));
          }
          if (page.slug) candidates.push(this.normalizePath(page.slug));
          
          return candidates.some(candidate => candidate === pathname);
        });

        if (match && !linkedPages.has(match.pageId)) {
          const entry = this.manifest.pages[match.pageId];
          if (entry) {
            const bundleUrl = this.buildBundleUrl(entry, this.manifest, 'page');
            if (bundleUrl) {
              linkedPages.add(match.pageId);
            }
          }
        }
      } catch (error) {
        // Ignore URL parsing errors
      }
    });

    // Convert to array with full bundle info
    const result = [];
    linkedPages.forEach(pageId => {
      const entry = this.manifest.pages[pageId];
      if (entry) {
        const url = this.buildBundleUrl(entry, this.manifest, 'page');
        if (url) {
          result.push({ pageId, entry, url });
        }
      }
    });

    return result;
  },

  /**
   * Prefetch page bundles for faster navigation
   * Uses link prefetching with connection-aware logic
   */
  prefetchPageBundles: function() {
    if (!this.shouldPrefetch()) {
      return;
    }

    const linkedPages = this.getLinkedPageBundles();
    
    if (linkedPages.length === 0) {
      this.logDebug('No linked pages found for prefetch');
      return;
    }

    this.logDebug(`Prefetching ${linkedPages.length} linked page bundle(s)`);

    // Track what we've already prefetched to avoid duplicates
    if (!this.__prefetchedBundles) {
      this.__prefetchedBundles = new Set();
    }

    // Use requestIdleCallback for non-blocking prefetch
    const prefetchNext = (index) => {
      if (index >= linkedPages.length) {
        this.logDebug('Prefetch complete');
        return;
      }

      const page = linkedPages[index];
      
      // Skip if already prefetched
      if (this.__prefetchedBundles.has(page.url)) {
        prefetchNext(index + 1);
        return;
      }

      const link = document.createElement('link');
      link.rel = 'prefetch';
      link.as = 'script';
      link.href = page.url;
      link.setAttribute('data-lucid-prefetch', page.pageId);
      
      document.head.appendChild(link);
      this.__prefetchedBundles.add(page.url);
      this.logDebug(`Prefetched: ${page.pageId}`);

      // Stagger requests to avoid bandwidth spike
      setTimeout(() => prefetchNext(index + 1), this.config.prefetchStagger);
    };

    // Start prefetching after a delay
    if ('requestIdleCallback' in window) {
      requestIdleCallback(() => prefetchNext(0), { timeout: this.config.prefetchDelay });
    } else {
      setTimeout(() => prefetchNext(0), this.config.prefetchDelay);
    }
  }
};

// ============================================================================
// Trigger the framework initialization once the DOM is loaded.
// ============================================================================

// Check if dev mode is active - if so, let dev mode handle module loading
function isDevMode() {
  if (typeof window !== 'undefined') {
    if (window.__LUCID_ENV__ === 'local') {
      return true;
    }
    if (window.__LUCID_CONFIG__ && window.__LUCID_CONFIG__.environment === 'local') {
      return true;
    }
  }

  const params = new URLSearchParams(window.location.search);
  const devParams = ['dev', 'development', 'local'];
  return devParams.some(param => params.has(param) && params.get(param) !== 'false');
}

if (!isDevMode()) {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
      window.Lucid.init();
    });
  } else {
    // DOM is already loaded
    window.Lucid.init();
  }
} else {
  // Silent - dev mode is handled by lucid-loader.js
}

// ============================================================================
// Export for module systems if available
// ============================================================================
if (typeof module !== 'undefined' && module.exports) {
  module.exports = window.Lucid;
}

