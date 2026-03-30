var __defProp = Object.defineProperty;
var __defNormalProp = (obj, key, value) => key in obj ? __defProp(obj, key, { enumerable: true, configurable: true, writable: true, value }) : obj[key] = value;
var __publicField = (obj, key, value) => __defNormalProp(obj, typeof key !== "symbol" ? key + "" : key, value);
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { DEFAULT_PARAMS, FlutedImageInstance } from "./FlutedImageInstance";
gsap.registerPlugin(ScrollTrigger);
const MOBILE_BREAKPOINT_MAX_WIDTH = 768;
const DEFAULT_CONFIG = {
  ...DEFAULT_PARAMS,
  amp: 0.055,
  freq: 45,
  driftSpeed: 0.335,
  chromaticAberration: 0.1,
  highlight: 0.01,
  shadow: 0,
  highlightFocus: 6,
  bevelIntensity: 0.01,
  bevelWidth: 0.05,
  stainScale: 0.5,
  stainIntensity: 0,
  noiseInfluence: 0,
  colorBleed: 0,
  maskFeather: 0.01,
  fluteAngle: 1 * Math.PI / 180,
  diagonalDirection: -1,
  zoomAmount: 0,
  maskRevealStart: 0.2,
  maskRevealEnd: 0.5,
  scrollStartOffset: 0,
  scrollEndOffset: 0,
  frequencyDesktop: DEFAULT_PARAMS.freq,
  frequencyMobile: DEFAULT_PARAMS.freq,
  disableMaskOnScroll: false,
  disableDrift: false,
  disableZoomOnScroll: false
};
const DEFAULT_ATTRIBUTE = "data-fluted-image";
const DEBUG_PREFIX = "[FlutieDebug]";
function debugLog(message, payload) {
  if (!isDebugLoggingEnabled()) {
    return;
  }
  if (payload) {
    console.log(`${DEBUG_PREFIX} ${message}`, payload);
  } else {
    console.log(`${DEBUG_PREFIX} ${message}`);
  }
}
function isDebugLoggingEnabled() {
  if (typeof window === "undefined") {
    return false;
  }
  if (window.FLUTED_IMAGE_DEBUG === true) {
    return true;
  }
  if (window.FLUTED_IMAGE_DEBUG === false) {
    return false;
  }
  return Boolean(window.__flutedImageDebugActive);
}
class FlutedImageManager {
  constructor(config, options = {}) {
    __publicField(this, "config");
    __publicField(this, "options");
    __publicField(this, "instances", /* @__PURE__ */ new Map());
    __publicField(this, "observer", null);
    __publicField(this, "normalizationDiagonal", null);
    __publicField(this, "pendingMounts", /* @__PURE__ */ new Map());
    __publicField(this, "refreshHandle", null);
    __publicField(this, "contentObserver", null);
    __publicField(this, "contentRefreshTimeout", null);
    __publicField(this, "lastDocumentHeight", 0);
    __publicField(this, "lastRefreshTime", 0);
    __publicField(this, "REFRESH_DEBOUNCE_MS", 500);
    __publicField(this, "REFRESH_COOLDOWN_MS", 1e3);
    __publicField(this, "HEIGHT_CHANGE_THRESHOLD", 50);
    this.config = { ...DEFAULT_CONFIG, ...config };
    this.options = { attribute: DEFAULT_ATTRIBUTE, autoStart: true, ...options };
    this.syncDerivedConfig();
    this.initContentObserver();
  }
  init(root = document) {
    const selector = `img[${this.options.attribute}]`;
    const images = Array.from(root.querySelectorAll(selector));
    images.forEach((image) => this.mountImage(image));
    if (!this.observer) {
      this.observer = new MutationObserver((mutations) => {
        for (const mutation of mutations) {
          mutation.addedNodes.forEach((node) => {
            if (!(node instanceof Element)) {
              return;
            }
            if (node.matches?.(selector) && node instanceof HTMLImageElement) {
              this.mountImage(node);
            }
            node.querySelectorAll?.(selector).forEach((child) => {
              if (child instanceof HTMLImageElement) {
                this.mountImage(child);
              }
            });
          });
          mutation.removedNodes.forEach((node) => {
            if (!(node instanceof Element)) {
              return;
            }
            if (node.matches?.(selector) && node instanceof HTMLImageElement) {
              this.unmountImage(node);
            }
            node.querySelectorAll?.(selector).forEach((child) => {
              if (child instanceof HTMLImageElement) {
                this.unmountImage(child);
              }
            });
          });
        }
      });
      this.observer.observe(root, { childList: true, subtree: true });
    }
  }
  /**
   * Initialize fluting effect for a single image element.
   * This method is designed to be called by a framework that handles
   * finding and passing individual image elements.
   * 
   * @param image - The HTMLImageElement to apply the fluting effect to
   * @param overrides - Optional per-instance config overrides
   * 
   * @example
   * // Framework usage:
   * const manager = new FlutedImageManager()
   * const images = document.querySelectorAll('img[data-fluted-image]')
   * images.forEach(image => manager.initSingleImage(image))
   * 
   * // With per-instance overrides:
   * manager.initSingleImage(image, { disableMaskOnScroll: true })
   */
  initSingleImage(image, overrides) {
    debugLog("manager.initSingleImage", {
      alreadyMounted: this.instances.has(image),
      src: image.currentSrc || image.src,
      width: image.naturalWidth,
      height: image.naturalHeight,
      hasOverrides: Boolean(overrides && Object.keys(overrides).length > 0),
      overrides: overrides || {}
    });
    this.mountImage(image, overrides);
  }
  destroy() {
    this.instances.forEach(({ surface, scrollTrigger }) => {
      scrollTrigger.kill();
      surface.destroy();
    });
    this.instances.clear();
    this.normalizationDiagonal = null;
    this.pendingMounts.forEach(({ surface }) => {
      surface.destroy();
    });
    this.pendingMounts.clear();
    if (this.refreshHandle !== null && typeof window !== "undefined") {
      window.cancelAnimationFrame(this.refreshHandle);
    }
    this.refreshHandle = null;
    if (this.contentRefreshTimeout !== null && typeof window !== "undefined") {
      window.clearTimeout(this.contentRefreshTimeout);
    }
    this.contentRefreshTimeout = null;
    if (this.observer) {
      this.observer.disconnect();
      this.observer = null;
    }
    if (this.contentObserver) {
      this.contentObserver.disconnect();
      this.contentObserver = null;
    }
  }
  initContentObserver() {
    if (typeof window === "undefined" || typeof ResizeObserver === "undefined") {
      return;
    }
    this.lastDocumentHeight = document.documentElement?.scrollHeight || 0;
    this.contentObserver = new ResizeObserver(() => {
      const currentHeight = document.documentElement?.scrollHeight || 0;
      const heightDiff = Math.abs(currentHeight - this.lastDocumentHeight);
      if (currentHeight > 0 && heightDiff >= this.HEIGHT_CHANGE_THRESHOLD) {
        debugLog("Document height changed significantly", {
          previousHeight: this.lastDocumentHeight,
          currentHeight,
          difference: currentHeight - this.lastDocumentHeight,
          threshold: this.HEIGHT_CHANGE_THRESHOLD
        });
        this.lastDocumentHeight = currentHeight;
        this.debouncedRefreshScrollTriggers();
      }
    });
    const attachObserver = () => {
      if (document.body && this.contentObserver) {
        this.contentObserver.observe(document.body);
        debugLog("Content observer initialized", {
          initialHeight: this.lastDocumentHeight,
          debounceMs: this.REFRESH_DEBOUNCE_MS,
          cooldownMs: this.REFRESH_COOLDOWN_MS,
          threshold: this.HEIGHT_CHANGE_THRESHOLD
        });
      } else if (typeof window !== "undefined") {
        setTimeout(attachObserver, 10);
      }
    };
    attachObserver();
  }
  debouncedRefreshScrollTriggers() {
    if (this.contentRefreshTimeout !== null && typeof window !== "undefined") {
      window.clearTimeout(this.contentRefreshTimeout);
    }
    this.contentRefreshTimeout = window.setTimeout(() => {
      this.contentRefreshTimeout = null;
      const now = performance.now();
      const timeSinceLastRefresh = now - this.lastRefreshTime;
      if (timeSinceLastRefresh < this.REFRESH_COOLDOWN_MS) {
        debugLog("ScrollTrigger refresh skipped (cooldown active)", {
          timeSinceLastRefresh: Math.round(timeSinceLastRefresh),
          cooldownMs: this.REFRESH_COOLDOWN_MS
        });
        return;
      }
      this.lastRefreshTime = now;
      debugLog("Refreshing ScrollTriggers due to content change", {
        timeSinceLastRefresh: Math.round(timeSinceLastRefresh)
      });
      this.scheduleScrollTriggerRefresh();
    }, this.REFRESH_DEBOUNCE_MS);
  }
  refresh() {
    const frequencyChanged = this.syncDerivedConfig();
    ScrollTrigger.refresh();
    this.instances.forEach(({ surface, scrollTrigger, overrides }) => {
      if (frequencyChanged) {
        const shaderParams = this.extractShaderParams(overrides);
        surface.syncParameters(shaderParams);
        const shouldAnimate = this.shouldAnimate(overrides);
        surface.setAnimationActive(shouldAnimate && scrollTrigger.isActive);
      }
      surface.forceRender();
    });
    this.updateNormalizationReference();
  }
  handleDprChange() {
    const frequencyChanged = this.syncDerivedConfig();
    this.instances.forEach(({ surface, scrollTrigger, overrides }) => {
      surface.handleDprChange();
      if (frequencyChanged) {
        const shaderParams = this.extractShaderParams(overrides);
        surface.syncParameters(shaderParams);
        surface.forceRender();
        const shouldAnimate = this.shouldAnimate(overrides);
        surface.setAnimationActive(shouldAnimate && scrollTrigger.isActive);
      }
    });
    this.updateNormalizationReference();
  }
  /**
   * Manually refresh ScrollTrigger positions.
   * Useful after dynamic content loads or layout changes.
   */
  refreshScrollTriggers() {
    debugLog("Manual ScrollTrigger refresh requested");
    this.scheduleScrollTriggerRefresh();
  }
  getConfig() {
    this.syncDerivedConfig();
    return { ...this.config };
  }
  updateConfig(partial) {
    Object.assign(this.config, partial);
    const frequencyChanged = this.syncDerivedConfig();
    const maskUpdateRequested = partial.maskRevealStart !== void 0 || partial.maskRevealEnd !== void 0 || partial.disableMaskOnScroll !== void 0;
    const zoomUpdateRequested = partial.disableZoomOnScroll !== void 0;
    const scrollOffsetUpdateRequested = partial.scrollStartOffset !== void 0 || partial.scrollEndOffset !== void 0;
    const animationToggleRequested = partial.disableDrift !== void 0 || frequencyChanged;
    this.instances.forEach(({ surface, scrollTrigger, overrides }) => {
      const shaderParams = this.extractShaderParams(overrides);
      surface.syncParameters(shaderParams);
      surface.forceRender();
      if (maskUpdateRequested) {
        const progress = this.resolveEffectiveMaskProgress(scrollTrigger.progress, overrides);
        surface.setMaskProgress(progress);
      }
      if (zoomUpdateRequested) {
        const effectiveDisableZoom = overrides.disableZoomOnScroll ?? this.config.disableZoomOnScroll;
        const zoomEnabled = !effectiveDisableZoom;
        surface.setZoomEnabled(zoomEnabled);
      }
      if (scrollOffsetUpdateRequested) {
        scrollTrigger.vars.start = this.computeScrollStart();
        scrollTrigger.vars.end = this.computeScrollEnd();
      }
      if (animationToggleRequested) {
        const shouldAnimate = this.shouldAnimate(overrides);
        surface.setAnimationActive(shouldAnimate && scrollTrigger.isActive);
      }
    });
    if (maskUpdateRequested || scrollOffsetUpdateRequested) {
      this.scheduleScrollTriggerRefresh();
    }
  }
  mountImage(image, overrides) {
    const instanceOverrides = overrides || {};
    debugLog("manager.mountImage start", {
      alreadyMounted: this.instances.has(image),
      src: image.currentSrc || image.src,
      overrides: instanceOverrides
    });
    if (this.instances.has(image) || this.pendingMounts.has(image)) {
      return;
    }
    debugLog("manager.mountImage creating FlutedImageInstance", {
      naturalWidth: image.naturalWidth,
      naturalHeight: image.naturalHeight
    });
    const surface = new FlutedImageInstance(image, this.extractShaderParams(instanceOverrides), {
      onReady: () => {
        debugLog("manager.mountImage surface ready", {
          displayDiagonal: surface.getDisplayDiagonal()
        });
      },
      onError: (_instance, error) => {
        debugLog("manager.mountImage surface error", {
          message: error instanceof Error ? error.message : "unknown"
        });
        this.instances.delete(image);
        this.pendingMounts.delete(image);
        this.updateNormalizationReference();
      }
    });
    this.pendingMounts.set(image, { surface });
    surface.init().then(() => {
      const pending = this.pendingMounts.get(image);
      if (!pending) {
        return;
      }
      debugLog("manager.mountImage init resolved", {
        note: "Mask progress will be set by ScrollTrigger"
      });
      surface.forceRender();
      try {
        this.createScrollTrigger(image, surface, instanceOverrides);
      } catch (error) {
        debugLog("manager.mountImage createScrollTrigger error", {
          message: error instanceof Error ? error.message : "unknown"
        });
        surface.destroy();
        this.pendingMounts.delete(image);
        this.updateNormalizationReference();
        return;
      }
      this.pendingMounts.delete(image);
    }).catch((error) => {
      debugLog("manager.mountImage init rejected", {
        message: error instanceof Error ? error.message : "unknown"
      });
      surface.destroy();
      this.pendingMounts.delete(image);
      this.updateNormalizationReference();
    });
  }
  createScrollTrigger(image, surface, overrides) {
    const triggerElement = image.parentElement ?? image;
    const start = this.computeScrollStart();
    const end = this.computeScrollEnd();
    const triggerRect = triggerElement.getBoundingClientRect();
    const effectiveDisableMask = overrides.disableMaskOnScroll ?? this.config.disableMaskOnScroll;
    const effectiveDisableZoom = overrides.disableZoomOnScroll ?? this.config.disableZoomOnScroll;
    const effectiveDisableDrift = overrides.disableDrift ?? this.config.disableDrift;
    const effectiveDriftSpeed = this.resolveEffectiveDriftSpeed(overrides);
    const effectiveFrequency = this.resolveEffectiveFrequency(overrides);
    const effectiveFreqDesktop = overrides.frequencyDesktop ?? this.config.frequencyDesktop;
    const effectiveFreqMobile = overrides.frequencyMobile ?? this.config.frequencyMobile;
    debugLog("manager.createScrollTrigger", {
      triggerTag: triggerElement.tagName,
      start,
      end,
      triggerTop: triggerRect.top,
      triggerBottom: triggerRect.bottom,
      viewportHeight: typeof window !== "undefined" ? window.innerHeight : 0,
      src: image.currentSrc || image.src,
      overrides,
      effectiveDisableMask,
      effectiveDisableZoom,
      effectiveDisableDrift,
      effectiveDriftSpeed,
      effectiveFrequency,
      effectiveFreqDesktop,
      effectiveFreqMobile
    });
    const scrollTrigger = ScrollTrigger.create({
      trigger: triggerElement,
      start,
      end,
      scrub: true,
      onEnter: () => surface.setAnimationActive(this.shouldAnimate(overrides)),
      onEnterBack: () => surface.setAnimationActive(this.shouldAnimate(overrides)),
      onLeave: () => surface.setAnimationActive(false),
      onLeaveBack: () => surface.setAnimationActive(false),
      onUpdate: (self) => {
        const maskProgress = this.resolveEffectiveMaskProgress(self.progress, overrides);
        surface.setMaskProgress(maskProgress);
        debugLog("manager.scrollTrigger.onUpdate", {
          src: image.currentSrc || image.src,
          rawProgress: self.progress,
          maskProgress,
          disableMaskOnScroll: effectiveDisableMask,
          disableZoomOnScroll: effectiveDisableZoom,
          effectiveDisableDrift: overrides.disableDrift ?? this.config.disableDrift,
          effectiveFrequency: this.resolveEffectiveFrequency(overrides),
          triggerTop: triggerElement.getBoundingClientRect().top
        });
        if (!this.shouldAnimate(overrides)) {
          surface.setAnimationActive(false);
        }
      },
      onRefresh: () => {
        surface.handleDprChange();
        surface.forceRender();
      }
    });
    surface.setAnimationActive(this.shouldAnimate(overrides) && scrollTrigger.isActive);
    surface.setMaskProgress(this.resolveEffectiveMaskProgress(scrollTrigger.progress, overrides));
    surface.setZoomEnabled(!effectiveDisableZoom);
    surface.forceRender();
    this.instances.set(image, {
      image,
      surface,
      scrollTrigger,
      overrides
    });
    if (this.normalizationDiagonal) {
      surface.setNormalizationDiagonal(this.normalizationDiagonal);
    }
    this.scheduleScrollTriggerRefresh();
    this.updateNormalizationReference();
    debugLog("manager.createScrollTrigger completed", {
      progress: scrollTrigger.progress,
      isActive: scrollTrigger.isActive,
      initialMaskProgress: this.resolveEffectiveMaskProgress(scrollTrigger.progress, overrides),
      disableMaskOnScroll: effectiveDisableMask,
      disableZoomOnScroll: effectiveDisableZoom
    });
  }
  unmountImage(image) {
    let removedInstance = false;
    const record = this.instances.get(image);
    if (record) {
      record.scrollTrigger.kill();
      record.surface.destroy();
      this.instances.delete(image);
      removedInstance = true;
    }
    const pending = this.pendingMounts.get(image);
    if (pending) {
      pending.surface.destroy();
      this.pendingMounts.delete(image);
    }
    if (removedInstance) {
      this.updateNormalizationReference();
      this.scheduleScrollTriggerRefresh();
    }
  }
  scheduleScrollTriggerRefresh() {
    if (typeof window === "undefined" || typeof window.requestAnimationFrame !== "function") {
      ScrollTrigger.refresh();
      return;
    }
    if (this.refreshHandle !== null) {
      return;
    }
    this.refreshHandle = window.requestAnimationFrame(() => {
      this.refreshHandle = null;
      ScrollTrigger.refresh();
    });
  }
  evaluateMaskValue(rawProgress) {
    const start = Math.min(Math.max(this.config.maskRevealStart, 0), 0.99);
    const end = Math.min(Math.max(this.config.maskRevealEnd, start + 0.01), 1);
    const range = Math.max(1e-4, end - start);
    const normalized = (rawProgress - start) / range;
    const clamped = gsap.utils.clamp(0, 1, normalized);
    return 1 - clamped;
  }
  isMobileViewport() {
    if (typeof window === "undefined") {
      return false;
    }
    if (typeof window.matchMedia === "function") {
      return window.matchMedia(`(max-width: ${MOBILE_BREAKPOINT_MAX_WIDTH}px)`).matches;
    }
    const width = window.innerWidth || document.documentElement?.clientWidth || 0;
    if (!Number.isFinite(width) || width <= 0) {
      return false;
    }
    return width <= MOBILE_BREAKPOINT_MAX_WIDTH;
  }
  resolveFrequencyForViewport(isMobile, overrides) {
    const effectiveFreqDesktop = overrides?.frequencyDesktop ?? this.config.frequencyDesktop;
    const effectiveFreqMobile = overrides?.frequencyMobile ?? this.config.frequencyMobile;
    const candidate = isMobile ? effectiveFreqMobile : effectiveFreqDesktop;
    if (typeof candidate === "number" && Number.isFinite(candidate)) {
      return candidate;
    }
    return DEFAULT_CONFIG.freq;
  }
  syncDerivedConfig() {
    const isMobile = this.isMobileViewport();
    const nextFrequency = this.resolveFrequencyForViewport(isMobile);
    const frequencyChanged = this.config.freq !== nextFrequency;
    this.config.freq = nextFrequency;
    return frequencyChanged;
  }
  resolveEffectiveFrequency(overrides) {
    const isMobile = this.isMobileViewport();
    return this.resolveFrequencyForViewport(isMobile, overrides);
  }
  resolveEffectiveMaskProgress(rawProgress, overrides) {
    const effectiveDisableMask = overrides?.disableMaskOnScroll ?? this.config.disableMaskOnScroll;
    if (effectiveDisableMask) {
      return 1;
    }
    return this.evaluateMaskValue(rawProgress);
  }
  resolveEffectiveDriftSpeed(overrides) {
    const effectiveDisableDrift = overrides?.disableDrift ?? this.config.disableDrift;
    if (effectiveDisableDrift) {
      return 0;
    }
    return this.config.driftSpeed;
  }
  shouldAnimate(overrides) {
    const effectiveDisableDrift = overrides?.disableDrift ?? this.config.disableDrift;
    return !effectiveDisableDrift;
  }
  computeScrollStart() {
    const offset = this.config.scrollStartOffset || 0;
    if (offset === 0) {
      return "top bottom";
    }
    const absOffset = Math.abs(offset);
    const modifier = offset >= 0 ? "+=" : "-=";
    const value = `top bottom${modifier}${absOffset}`;
    debugLog("manager.computeScrollStart", {
      offset,
      value
    });
    return value;
  }
  computeScrollEnd() {
    const offset = this.config.scrollEndOffset || 0;
    if (offset === 0) {
      return "bottom top";
    }
    const absOffset = Math.abs(offset);
    const modifier = offset >= 0 ? "+=" : "-=";
    const value = `bottom top${modifier}${absOffset}`;
    debugLog("manager.computeScrollEnd", {
      offset,
      value
    });
    return value;
  }
  updateNormalizationReference() {
    let minDiagonal = Infinity;
    this.instances.forEach(({ surface }) => {
      const diagonal = surface.getDisplayDiagonal();
      if (diagonal > 0 && diagonal < minDiagonal) {
        minDiagonal = diagonal;
      }
    });
    if (!Number.isFinite(minDiagonal) || minDiagonal === Infinity) {
      this.normalizationDiagonal = null;
      return;
    }
    if (this.normalizationDiagonal === minDiagonal) {
      return;
    }
    this.normalizationDiagonal = minDiagonal;
    this.instances.forEach(({ surface }) => {
      surface.setNormalizationDiagonal(minDiagonal);
    });
    debugLog("manager.updateNormalizationReference", {
      minDiagonal
    });
  }
  extractShaderParams(overrides) {
    this.syncDerivedConfig();
    const {
      amp,
      chromaticAberration,
      highlight,
      shadow,
      highlightFocus,
      bevelIntensity,
      bevelWidth,
      stainScale,
      stainIntensity,
      noiseInfluence,
      colorBleed,
      maskFeather,
      fluteAngle,
      diagonalDirection,
      zoomAmount
    } = this.config;
    const freq = this.resolveEffectiveFrequency(overrides);
    const driftSpeed = this.resolveEffectiveDriftSpeed(overrides);
    return {
      amp,
      freq,
      driftSpeed,
      chromaticAberration,
      highlight,
      shadow,
      highlightFocus,
      bevelIntensity,
      bevelWidth,
      stainScale,
      stainIntensity,
      noiseInfluence,
      colorBleed,
      maskFeather,
      fluteAngle,
      diagonalDirection,
      zoomAmount
    };
  }
}
export {
  FlutedImageManager
};
