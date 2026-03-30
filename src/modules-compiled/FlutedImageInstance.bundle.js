/* DEV MODE - FlutedImageInstance - Not minified */
"use strict";
var __FlutedImageInstance_temp = (() => {
  var __defProp = Object.defineProperty;
  var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __hasOwnProp = Object.prototype.hasOwnProperty;
  var __defNormalProp = (obj, key, value) => key in obj ? __defProp(obj, key, { enumerable: true, configurable: true, writable: true, value }) : obj[key] = value;
  var __export = (target, all) => {
    for (var name in all)
      __defProp(target, name, { get: all[name], enumerable: true });
  };
  var __copyProps = (to, from, except, desc) => {
    if (from && typeof from === "object" || typeof from === "function") {
      for (let key of __getOwnPropNames(from))
        if (!__hasOwnProp.call(to, key) && key !== except)
          __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
    }
    return to;
  };
  var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);
  var __publicField = (obj, key, value) => __defNormalProp(obj, typeof key !== "symbol" ? key + "" : key, value);

  // src/modules/flutieImages/FlutedImageInstance.ts
  var FlutedImageInstance_exports = {};
  __export(FlutedImageInstance_exports, {
    DEFAULT_PARAMS: () => DEFAULT_PARAMS,
    FlutedImageInstance: () => FlutedImageInstance
  });

  // src/modules/flutieImages/shaders.ts
  var vertexShaderSource = `
    #ifdef GL_FRAGMENT_PRECISION_HIGH
        precision highp float;
    #else
        precision mediump float;
    #endif

    attribute vec2 a_position;
    attribute vec2 a_texCoord;

    varying vec2 v_texCoord;

    void main() {
        gl_Position = vec4(a_position, 0.0, 1.0);
        v_texCoord = a_texCoord;
    }
`;
  var fragmentShaderSource = `
    #ifdef GL_FRAGMENT_PRECISION_HIGH
        precision highp float;
    #else
        precision mediump float;
    #endif

    uniform sampler2D u_image;
    uniform vec2 u_resolution;
    uniform vec2 u_imageResolution;
    uniform float u_time;
    uniform float u_amp;
    uniform float u_freq;
    uniform float u_driftSpeed;
    uniform float u_chromaticAberration;
    uniform float u_highlight;
    uniform float u_shadow;
    uniform float u_highlightFocus;
    uniform float u_bevelIntensity;
    uniform float u_bevelWidth;
    uniform float u_stainScale;
    uniform float u_stainIntensity;
    uniform float u_noiseInfluence;
    uniform float u_colorBleed;
    uniform float u_fluteAngle;
    uniform float u_diagonalDirection;
    uniform float u_maskProgress;
    uniform float u_maskFeather;
    uniform float u_zoomAmount;
    uniform float u_zoomProgress;

    varying vec2 v_texCoord;

    vec3 mod289(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
    vec2 mod289(vec2 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
    vec3 permute(vec3 x) { return mod289(((x*34.0)+1.0)*x); }

    float snoise(vec2 v) {
        const vec4 C = vec4(0.211324865405187, 0.366025403784439,
                            -0.577350269189626, 0.024390243902439);
        vec2 i  = floor(v + dot(v, C.yy));
        vec2 x0 = v - i + dot(i, C.xx);
        vec2 i1 = (x0.x > x0.y) ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
        vec4 x12 = x0.xyxy + C.xxzz;
        x12.xy -= i1;
        i = mod289(i);
        vec3 p = permute(permute(i.y + vec3(0.0, i1.y, 1.0)) + i.x + vec3(0.0, i1.x, 1.0));
        vec3 m = max(0.5 - vec3(dot(x0,x0), dot(x12.xy,x12.xy), dot(x12.zw,x12.zw)), 0.0);
        m = m*m;
        m = m*m;
        vec3 x = 2.0 * fract(p * C.www) - 1.0;
        vec3 h = abs(x) - 0.5;
        vec3 ox = floor(x + 0.5);
        vec3 a0 = x - ox;
        m *= 1.79284291400159 - 0.85373472095314 * (a0*a0 + h*h);
        vec3 g;
        g.x  = a0.x  * x0.x  + h.x  * x0.y;
        g.yz = a0.yz * x12.xz + h.yz * x12.yw;
        return 130.0 * dot(m, g);
    }

    vec2 correctUV(vec2 uv, vec2 canvasRes, vec2 imageRes) {
        float canvasRatio = canvasRes.x / max(canvasRes.y, 0.0001);
        float imageRatio = imageRes.x / max(imageRes.y, 0.0001);
        vec2 corrected = uv;
        if (imageRatio > canvasRatio) {
            float scale = canvasRatio / imageRatio;
            corrected.x = (uv.x - 0.5) * scale + 0.5;
        } else {
            float scale = imageRatio / canvasRatio;
            corrected.y = (uv.y - 0.5) * scale + 0.5;
        }
        return clamp(corrected, 0.0, 1.0);
    }

    float calculateDiagonalCoord(vec2 uv, float angle, float direction, vec2 resolution) {
        float cosAngle = cos(angle);
        float sinAngle = sin(angle);
        vec2 baseDir = (direction > 0.0) ? normalize(vec2(-1.0, 1.0)) : normalize(vec2(1.0, 1.0));
        vec2 rotatedDir = vec2(
            baseDir.x * cosAngle - baseDir.y * sinAngle,
            baseDir.x * sinAngle + baseDir.y * cosAngle
        );
        float minDim = min(resolution.x, resolution.y);
        vec2 aspectScale = vec2(resolution.x / max(minDim, 0.0001), resolution.y / max(minDim, 0.0001));
        vec2 centered = (uv - 0.5) * 2.0 * aspectScale;
        float diagonal = dot(centered, rotatedDir);
        float maxDistance = length(aspectScale);
        return clamp((diagonal + maxDistance) / (2.0 * maxDistance) * 2.0, 0.0, 2.0);
    }

    float computeZoomFactor() {
        float progress = clamp(u_zoomProgress, 0.0, 1.0);
        return max(0.01, 1.0 + u_zoomAmount * progress);
    }

    vec2 applyZoom(vec2 uv, float factor) {
        vec2 center = vec2(0.5);
        vec2 adjusted = (uv - center) / factor + center;
        return clamp(adjusted, 0.0, 1.0);
    }

    vec3 sampleFlutedColor(vec2 uv, vec2 canvasRes, vec2 imageRes) {
        vec2 corrected = correctUV(uv, canvasRes, imageRes);
        float zoomFactor = computeZoomFactor();
        vec2 zoomed = applyZoom(corrected, zoomFactor);
        float diagCoord = calculateDiagonalCoord(uv, u_fluteAngle, u_diagonalDirection, canvasRes);

        float drift = u_time * u_driftSpeed;
        float wavePattern = fract(diagCoord * u_freq * 0.1 + drift);
        float wave = (wavePattern - 0.5) * 2.0;

        float baseDistortion = wave * u_amp;
        float staticNoise = snoise(zoomed * u_stainScale) * u_amp * u_stainIntensity * u_noiseInfluence;
        float bevelMask = exp(-pow(wave - 0.75, 2.0) / (2.0 * pow(max(u_bevelWidth, 0.0001), 2.0)));
        float bevelDistortion = bevelMask * u_bevelIntensity;
        float distortionAmount = baseDistortion + staticNoise + bevelDistortion;

        vec2 distortionDir = normalize(vec2(u_diagonalDirection > 0.0 ? -1.0 : 1.0, 1.0));
        vec2 distortionVec = distortionDir * distortionAmount;
        float caOffset = u_amp * u_chromaticAberration;

        vec2 uvR = clamp(zoomed + distortionVec - distortionDir * caOffset, 0.0, 1.0);
        vec2 uvG = clamp(zoomed + distortionVec, 0.0, 1.0);
        vec2 uvB = clamp(zoomed + distortionVec + distortionDir * caOffset, 0.0, 1.0);

        vec3 color;
        color.r = texture2D(u_image, uvR).r;
        color.g = texture2D(u_image, uvG).g;
        color.b = texture2D(u_image, uvB).b;

        float highlight = pow(max(0.0, wave), u_highlightFocus) * u_highlight;
        float shadow = pow(max(0.0, -wave), 4.0) * u_shadow * 0.5;
        color += highlight;
        color -= shadow;

        return clamp(color, 0.0, 1.0);
    }

    vec3 sampleOriginal(vec2 uv, vec2 canvasRes, vec2 imageRes) {
        vec2 corrected = correctUV(uv, canvasRes, imageRes);
        float zoomFactor = computeZoomFactor();
        vec2 zoomed = applyZoom(corrected, zoomFactor);
        return texture2D(u_image, zoomed).rgb;
    }

    float computeMask(vec2 uv) {
        float diag = calculateDiagonalCoord(uv, u_fluteAngle, u_diagonalDirection, u_resolution) * 0.5;
        float front = clamp(u_maskProgress, 0.0, 1.0);

        if (front <= 0.001) {
            return 1.0;
        }

        if (front >= 0.999) {
            return 0.0;
        }

        float feather = max(u_maskFeather, 0.0001);
        float start = clamp(front - feather, -0.5, 1.5);
        float end = clamp(front + feather, 0.0, 2.0);
        float mask = smoothstep(start, end, diag);
        return clamp(mask, 0.0, 1.0);
    }

    void main() {
        vec2 uv = v_texCoord;

        vec3 fluted = sampleFlutedColor(uv, u_resolution, u_imageResolution);
        vec3 original = sampleOriginal(uv, u_resolution, u_imageResolution);

        float flutedAverage = (fluted.r + fluted.g + fluted.b) / 3.0;
        vec3 flutedAdjusted = mix(fluted, vec3(flutedAverage), clamp(u_colorBleed, 0.0, 1.0));

        float mask = computeMask(uv);
        vec3 color = mix(flutedAdjusted, original, mask);

        gl_FragColor = vec4(clamp(color, 0.0, 1.0), 1.0);
    }
`;
  function createShader(gl, type, source) {
    const shader = gl.createShader(type);
    if (!shader) {
      console.error("Failed to create shader");
      return null;
    }
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      console.error("Shader compilation error:", gl.getShaderInfoLog(shader));
      gl.deleteShader(shader);
      return null;
    }
    return shader;
  }
  function createProgram(gl, vertexShader, fragmentShader) {
    if (!vertexShader || !fragmentShader) {
      console.error("Cannot create program without both shaders");
      return null;
    }
    const program = gl.createProgram();
    if (!program) {
      console.error("Failed to create program");
      return null;
    }
    gl.attachShader(program, vertexShader);
    gl.attachShader(program, fragmentShader);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      console.error("Program link error:", gl.getProgramInfoLog(program));
      gl.deleteProgram(program);
      return null;
    }
    return program;
  }
  if (typeof window !== "undefined") {
    window.flutedImageVertexShader = vertexShaderSource;
    window.flutedImageFragmentShader = fragmentShaderSource;
    window.flutedImageCreateShader = createShader;
    window.flutedImageCreateProgram = createProgram;
  }

  // src/modules/flutieImages/FlutedImageInstance.ts
  var DEFAULT_PARAMS = {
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
    zoomAmount: 0
  };
  var DEBUG_PREFIX = "[FlutieDebug]";
  var SAFARI_MAX_SURFACE_DIMENSION = 1024;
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
  function waitForImage(image) {
    if (image.complete && image.naturalWidth > 0) {
      debugLog("instance.waitForImage immediate", {
        src: image.currentSrc || image.src,
        naturalWidth: image.naturalWidth,
        naturalHeight: image.naturalHeight
      });
      return Promise.resolve();
    }
    debugLog("instance.waitForImage pending load", {
      src: image.currentSrc || image.src,
      complete: image.complete,
      naturalWidth: image.naturalWidth,
      naturalHeight: image.naturalHeight
    });
    return new Promise((resolve, reject) => {
      const cleanup = () => {
        image.removeEventListener("load", handleLoad);
        image.removeEventListener("error", handleError);
      };
      const handleLoad = () => {
        cleanup();
        debugLog("instance.waitForImage load event", {
          src: image.currentSrc || image.src,
          naturalWidth: image.naturalWidth,
          naturalHeight: image.naturalHeight
        });
        resolve();
      };
      const handleError = (event) => {
        cleanup();
        debugLog("instance.waitForImage error event", {
          src: image.currentSrc || image.src
        });
        reject(event);
      };
      image.addEventListener("load", handleLoad, { once: true });
      image.addEventListener("error", handleError, { once: true });
    });
  }
  function detectMobileSafari() {
    if (typeof navigator === "undefined") {
      return false;
    }
    const ua = navigator.userAgent || "";
    const isIOS = /iP(ad|hone|od)/.test(ua);
    const isTouchMac = /Macintosh/.test(ua) && typeof document !== "undefined" && "ontouchend" in document;
    return isIOS || isTouchMac;
  }
  var FlutedImageInstance = class {
    constructor(image, params, hooks = {}) {
      __publicField(this, "image");
      __publicField(this, "params");
      __publicField(this, "canvas", null);
      __publicField(this, "surface", null);
      __publicField(this, "controlsButton", null);
      __publicField(this, "gl", null);
      __publicField(this, "program", null);
      __publicField(this, "uniformLocations", null);
      __publicField(this, "texture", null);
      __publicField(this, "vertexBuffer", null);
      __publicField(this, "uvBuffer", null);
      __publicField(this, "rafHandle", null);
      __publicField(this, "animationActive", true);
      __publicField(this, "startTime", performance.now());
      __publicField(this, "maskProgress", 0);
      __publicField(this, "needsRender", true);
      __publicField(this, "disposed", false);
      __publicField(this, "hooks");
      __publicField(this, "resizeObserver", null);
      __publicField(this, "fallbackResizeCleanup", null);
      __publicField(this, "dpr", window.devicePixelRatio || 1);
      __publicField(this, "normalizationDiagonal", 1);
      __publicField(this, "displayDiagonal", 0);
      __publicField(this, "zoomProgress", 0);
      __publicField(this, "zoomEnabled", true);
      __publicField(this, "hasHostPositionOverride", false);
      __publicField(this, "hasHostOverflowOverride", false);
      __publicField(this, "hostPositionPrev", null);
      __publicField(this, "hostOverflowPrev", null);
      __publicField(this, "originalImageOpacity", null);
      __publicField(this, "originalImageVisibility", null);
      __publicField(this, "host", null);
      __publicField(this, "preferredBorderRadius", "");
      __publicField(this, "textureSource", null);
      __publicField(this, "debugLoggedFirstRender", false);
      __publicField(this, "isMobileSafari");
      __publicField(this, "tick", () => {
        if (this.disposed) {
          this.rafHandle = null;
          return;
        }
        this.rafHandle = null;
        if (this.animationActive || this.needsRender) {
          this.render();
        }
        if (this.animationActive || this.needsRender) {
          this.ensureTicking();
        }
      });
      this.image = image;
      this.params = { ...params };
      this.hooks = hooks;
      this.isMobileSafari = detectMobileSafari();
      debugLog("instance.constructor", {
        src: image.currentSrc || image.src,
        naturalWidth: image.naturalWidth,
        naturalHeight: image.naturalHeight
      });
    }
    async init() {
      try {
        debugLog("instance.init start");
        await waitForImage(this.image);
        debugLog("instance.init image ready");
        this.textureSource = this.image;
        this.prepareDom();
        debugLog("instance.init DOM prepared", {
          hostTag: this.host?.tagName
        });
        this.createContext();
        debugLog("instance.init context created", {
          hasProgram: Boolean(this.program)
        });
        this.createGeometry();
        debugLog("instance.init geometry created");
        await this.createTexture();
        this.updateViewport();
        debugLog("instance.init viewport updated", {
          width: this.canvas?.width,
          height: this.canvas?.height
        });
        this.startAnimationLoop();
        debugLog("instance.init animation loop started");
        this.hooks.onReady?.(this);
        debugLog("instance.init complete");
      } catch (error) {
        debugLog("instance.init error", {
          message: error instanceof Error ? error.message : "unknown"
        });
        this.hooks.onError?.(this, error);
        throw error;
      }
    }
    destroy() {
      debugLog("instance.destroy", {
        disposed: this.disposed
      });
      this.disposed = true;
      if (this.rafHandle !== null) {
        cancelAnimationFrame(this.rafHandle);
        this.rafHandle = null;
      }
      if (this.resizeObserver) {
        this.resizeObserver.disconnect();
        this.resizeObserver = null;
      }
      if (this.fallbackResizeCleanup) {
        this.fallbackResizeCleanup();
        this.fallbackResizeCleanup = null;
      }
      if (this.gl && this.program) {
        this.gl.deleteProgram(this.program);
      }
      if (this.gl && this.texture) {
        this.gl.deleteTexture(this.texture);
      }
      if (this.gl && this.vertexBuffer) {
        this.gl.deleteBuffer(this.vertexBuffer);
      }
      if (this.gl && this.uvBuffer) {
        this.gl.deleteBuffer(this.uvBuffer);
      }
      if (this.canvas && this.canvas.parentElement) {
        this.canvas.parentElement.remove();
      }
      if (this.host && this.hasHostPositionOverride) {
        if (this.hostPositionPrev) {
          this.host.style.position = this.hostPositionPrev;
        } else {
          this.host.style.removeProperty("position");
        }
      }
      if (this.host && this.hasHostOverflowOverride) {
        if (this.hostOverflowPrev) {
          this.host.style.overflow = this.hostOverflowPrev;
        } else {
          this.host.style.removeProperty("overflow");
        }
      }
      this.restoreImageStyles();
      this.gl = null;
      this.canvas = null;
      this.surface = null;
      this.controlsButton = null;
      this.program = null;
      this.uniformLocations = null;
      this.texture = null;
      this.vertexBuffer = null;
      this.uvBuffer = null;
      this.textureSource = null;
    }
    setMaskProgress(progress) {
      const clamped = Math.max(0, Math.min(1, progress));
      if (clamped !== this.maskProgress) {
        this.maskProgress = clamped;
        this.needsRender = true;
        this.ensureTicking();
      }
    }
    syncParameters(params) {
      this.params = { ...params };
      debugLog("instance.syncParameters", params);
      this.needsRender = true;
      this.ensureTicking();
    }
    setNormalizationDiagonal(diagonal) {
      if (!Number.isFinite(diagonal) || diagonal <= 0) {
        return;
      }
      if (this.normalizationDiagonal !== diagonal) {
        debugLog("instance.setNormalizationDiagonal", {
          previous: this.normalizationDiagonal,
          next: diagonal
        });
        this.normalizationDiagonal = diagonal;
        this.needsRender = true;
        this.ensureTicking();
      }
    }
    getDisplayDiagonal() {
      return this.displayDiagonal;
    }
    computeZoomProgress() {
      if (typeof window === "undefined") {
        return 0;
      }
      const { width: imageWidth, height: imageHeight } = this.getUntransformedImageDimensions();
      if (imageWidth === 0 || imageHeight === 0) {
        return 0;
      }
      const rect = this.image.getBoundingClientRect();
      const viewportHeight = window.innerHeight || document.documentElement?.clientHeight || 0;
      if (viewportHeight <= 0) {
        return 0;
      }
      const startThreshold = viewportHeight * 0.8;
      const distance = startThreshold - rect.top;
      const totalTravel = startThreshold + imageHeight;
      if (totalTravel <= 0) {
        return 1;
      }
      const progress = distance / totalTravel;
      return Math.min(1, Math.max(0, progress));
    }
    forceRender() {
      debugLog("instance.forceRender invoked");
      this.needsRender = true;
      this.ensureTicking();
    }
    handleDprChange() {
      const devicePixelRatio = window.devicePixelRatio || 1;
      this.dpr = this.isMobileSafari ? Math.min(devicePixelRatio, 2) : devicePixelRatio;
      debugLog("instance.handleDprChange", {
        dpr: this.dpr
      });
      this.updateViewport();
      this.ensureTicking();
    }
    setAnimationActive(active) {
      if (this.animationActive === active) {
        return;
      }
      debugLog("instance.setAnimationActive", {
        previous: this.animationActive,
        next: active
      });
      this.animationActive = active;
      if (active) {
        this.ensureTicking();
      }
    }
    setZoomEnabled(enabled) {
      if (this.zoomEnabled === enabled) {
        return;
      }
      debugLog("instance.setZoomEnabled", {
        previous: this.zoomEnabled,
        next: enabled
      });
      this.zoomEnabled = enabled;
      this.needsRender = true;
      this.ensureTicking();
    }
    prepareDom() {
      const host = this.image.parentElement;
      if (!host) {
        throw new Error("FlutedImageInstance requires the image to have a parent element.");
      }
      this.host = host;
      debugLog("instance.prepareDom host resolved", {
        hostTag: host.tagName
      });
      const computed = window.getComputedStyle(host);
      if (computed.position === "static") {
        this.hasHostPositionOverride = true;
        this.hostPositionPrev = host.style.position || null;
        host.style.position = "relative";
        debugLog("instance.prepareDom applied position override");
      }
      if (computed.overflow !== "hidden") {
        this.hasHostOverflowOverride = true;
        this.hostOverflowPrev = host.style.overflow || null;
        host.style.overflow = "hidden";
        debugLog("instance.prepareDom applied overflow override");
      }
      this.originalImageOpacity = this.image.style.opacity || null;
      this.originalImageVisibility = this.image.style.visibility || null;
      this.image.style.opacity = "0";
      this.image.style.visibility = "hidden";
      const overlay = document.createElement("div");
      overlay.className = "fluted-image-surface";
      overlay.style.position = "absolute";
      overlay.style.top = "0";
      overlay.style.left = "0";
      overlay.style.width = "100%";
      overlay.style.height = "100%";
      overlay.style.pointerEvents = "none";
      overlay.style.zIndex = "1";
      overlay.style.display = "block";
      overlay.style.transform = "translateZ(0)";
      this.canvas = document.createElement("canvas");
      this.canvas.className = "fluted-image-canvas";
      this.canvas.style.width = "100%";
      this.canvas.style.height = "100%";
      this.canvas.style.display = "block";
      if (this.isMobileSafari) {
        this.canvas.style.setProperty("-webkit-transform", "translate3d(0,0,0)");
      }
      this.preferredBorderRadius = this.resolveBorderRadius();
      if (this.preferredBorderRadius) {
        overlay.style.borderRadius = this.preferredBorderRadius;
        this.canvas.style.borderRadius = this.preferredBorderRadius;
        debugLog("instance.prepareDom applied border radius", {
          preferredBorderRadius: this.preferredBorderRadius
        });
      }
      overlay.appendChild(this.canvas);
      host.appendChild(overlay);
      this.surface = overlay;
      this.createControlsButton();
      debugLog("instance.prepareDom overlay appended");
      if (typeof window !== "undefined" && "ResizeObserver" in window) {
        this.resizeObserver = new ResizeObserver(() => {
          this.updateViewport();
          this.ensureTicking();
        });
        this.resizeObserver.observe(this.image);
        debugLog("instance.prepareDom resize observer attached to image");
      } else if (typeof window !== "undefined") {
        const handleResize = () => {
          this.updateViewport();
          this.ensureTicking();
        };
        window.addEventListener("resize", handleResize, { passive: true });
        window.addEventListener("orientationchange", handleResize, { passive: true });
        this.fallbackResizeCleanup = () => {
          window.removeEventListener("resize", handleResize);
          window.removeEventListener("orientationchange", handleResize);
        };
        handleResize();
        debugLog("instance.prepareDom resize observer fallback", {
          reason: "ResizeObserver unavailable"
        });
      }
    }
    restoreImageStyles() {
      if (this.originalImageOpacity !== null) {
        this.image.style.opacity = this.originalImageOpacity;
      } else {
        this.image.style.removeProperty("opacity");
      }
      if (this.originalImageVisibility !== null) {
        this.image.style.visibility = this.originalImageVisibility;
      } else {
        this.image.style.removeProperty("visibility");
      }
    }
    resolveBorderRadius() {
      const elements = [];
      elements.push(this.image);
      if (this.host) {
        elements.push(this.host);
      }
      for (const el of elements) {
        const style = window.getComputedStyle(el);
        const radiusProps = [
          style.borderTopLeftRadius,
          style.borderTopRightRadius,
          style.borderBottomRightRadius,
          style.borderBottomLeftRadius
        ];
        const hasRadius = radiusProps.some((val) => {
          return val !== "0px" && val !== "0";
        });
        if (hasRadius) {
          return `${style.borderTopLeftRadius} ${style.borderTopRightRadius} ${style.borderBottomRightRadius} ${style.borderBottomLeftRadius}`;
        }
      }
      return "";
    }
    createContext() {
      if (!this.canvas) {
        throw new Error("Canvas not created");
      }
      const contextOptions = this.isMobileSafari ? {
        alpha: false,
        antialias: false,
        depth: false,
        stencil: false,
        preserveDrawingBuffer: false,
        powerPreference: "default"
      } : {
        alpha: true,
        antialias: true,
        depth: false,
        stencil: false,
        preserveDrawingBuffer: false,
        powerPreference: "high-performance"
      };
      const gl = this.canvas.getContext("webgl2", contextOptions) || this.canvas.getContext("webgl", contextOptions) || this.canvas.getContext("experimental-webgl", contextOptions);
      if (!gl) {
        throw new Error("Unable to create WebGL context for fluted image surface");
      }
      this.gl = gl;
      const contextType = typeof WebGL2RenderingContext !== "undefined" && gl instanceof WebGL2RenderingContext ? "webgl2" : "webgl";
      debugLog("instance.createContext acquired WebGL context", {
        contextType,
        isMobileSafari: this.isMobileSafari
      });
      const vertexShader = createShader(gl, gl.VERTEX_SHADER, vertexShaderSource);
      const fragmentShader = createShader(gl, gl.FRAGMENT_SHADER, fragmentShaderSource);
      this.program = createProgram(gl, vertexShader, fragmentShader);
      if (!this.program) {
        throw new Error("Failed to create WebGL program for fluted image surface");
      }
      this.uniformLocations = {
        time: gl.getUniformLocation(this.program, "u_time"),
        resolution: gl.getUniformLocation(this.program, "u_resolution"),
        imageResolution: gl.getUniformLocation(this.program, "u_imageResolution"),
        amp: gl.getUniformLocation(this.program, "u_amp"),
        freq: gl.getUniformLocation(this.program, "u_freq"),
        driftSpeed: gl.getUniformLocation(this.program, "u_driftSpeed"),
        chromaticAberration: gl.getUniformLocation(this.program, "u_chromaticAberration"),
        highlight: gl.getUniformLocation(this.program, "u_highlight"),
        shadow: gl.getUniformLocation(this.program, "u_shadow"),
        highlightFocus: gl.getUniformLocation(this.program, "u_highlightFocus"),
        bevelIntensity: gl.getUniformLocation(this.program, "u_bevelIntensity"),
        bevelWidth: gl.getUniformLocation(this.program, "u_bevelWidth"),
        stainScale: gl.getUniformLocation(this.program, "u_stainScale"),
        stainIntensity: gl.getUniformLocation(this.program, "u_stainIntensity"),
        noiseInfluence: gl.getUniformLocation(this.program, "u_noiseInfluence"),
        colorBleed: gl.getUniformLocation(this.program, "u_colorBleed"),
        maskProgress: gl.getUniformLocation(this.program, "u_maskProgress"),
        maskFeather: gl.getUniformLocation(this.program, "u_maskFeather"),
        fluteAngle: gl.getUniformLocation(this.program, "u_fluteAngle"),
        diagonalDirection: gl.getUniformLocation(this.program, "u_diagonalDirection"),
        zoomAmount: gl.getUniformLocation(this.program, "u_zoomAmount"),
        zoomProgress: gl.getUniformLocation(this.program, "u_zoomProgress")
      };
      gl.useProgram(this.program);
      const textureIndex = 0;
      const samplerLocation = gl.getUniformLocation(this.program, "u_image");
      if (samplerLocation) {
        gl.uniform1i(samplerLocation, textureIndex);
      }
      debugLog("instance.createContext program configured", {
        hasUniformLocations: Boolean(this.uniformLocations)
      });
    }
    createGeometry() {
      if (!this.gl || !this.program) {
        throw new Error("WebGL context not ready");
      }
      const gl = this.gl;
      const positions = new Float32Array([
        -1,
        -1,
        1,
        -1,
        -1,
        1,
        -1,
        1,
        1,
        -1,
        1,
        1
      ]);
      const texCoords = new Float32Array([
        0,
        0,
        1,
        0,
        0,
        1,
        0,
        1,
        1,
        0,
        1,
        1
      ]);
      const positionLocation = gl.getAttribLocation(this.program, "a_position");
      const texCoordLocation = gl.getAttribLocation(this.program, "a_texCoord");
      this.vertexBuffer = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, this.vertexBuffer);
      gl.bufferData(gl.ARRAY_BUFFER, positions, gl.STATIC_DRAW);
      gl.enableVertexAttribArray(positionLocation);
      gl.vertexAttribPointer(positionLocation, 2, gl.FLOAT, false, 0, 0);
      this.uvBuffer = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, this.uvBuffer);
      gl.bufferData(gl.ARRAY_BUFFER, texCoords, gl.STATIC_DRAW);
      gl.enableVertexAttribArray(texCoordLocation);
      gl.vertexAttribPointer(texCoordLocation, 2, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ARRAY_BUFFER, null);
      debugLog("instance.createGeometry buffers initialized");
    }
    createControlsButton() {
      if (this.params.driftSpeed <= 0) {
        return;
      }
      const controlsContainer = document.createElement("div");
      controlsContainer.className = "flute-media-controls";
      controlsContainer.style.position = "absolute";
      controlsContainer.style.bottom = "12px";
      controlsContainer.style.right = "12px";
      controlsContainer.style.zIndex = "2";
      controlsContainer.style.pointerEvents = "auto";
      const playPauseContainer = document.createElement("div");
      playPauseContainer.className = "flute-play-pause-container";
      const button = document.createElement("button");
      button.className = "flute-play-pause-button";
      button.setAttribute("type", "button");
      button.setAttribute("aria-label", "Pause animation");
      button.setAttribute("aria-pressed", "false");
      button.style.background = "rgba(255, 255, 255, 0)";
      button.style.border = "1px solid rgba(255, 255, 255, 0.6)";
      button.style.borderRadius = "50%";
      button.style.width = "32px";
      button.style.height = "32px";
      button.style.cursor = "pointer";
      button.style.display = "flex";
      button.style.alignItems = "center";
      button.style.justifyContent = "center";
      button.style.color = "white";
      button.style.transition = "background-color 0.2s ease";
      const playIcon = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      playIcon.setAttribute("class", "flute-play-icon");
      playIcon.setAttribute("viewBox", "0 0 24 24");
      playIcon.setAttribute("fill", "white");
      playIcon.setAttribute("aria-hidden", "true");
      playIcon.style.width = "16px";
      playIcon.style.height = "16px";
      playIcon.style.display = "none";
      const playPath = document.createElementNS("http://www.w3.org/2000/svg", "path");
      playPath.setAttribute("d", "M8 5v14l11-7z");
      playIcon.appendChild(playPath);
      const pauseIcon = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      pauseIcon.setAttribute("class", "flute-pause-icon");
      pauseIcon.setAttribute("viewBox", "0 0 24 24");
      pauseIcon.setAttribute("fill", "white");
      pauseIcon.setAttribute("aria-hidden", "true");
      pauseIcon.style.width = "16px";
      pauseIcon.style.height = "16px";
      pauseIcon.style.display = "block";
      const pausePath = document.createElementNS("http://www.w3.org/2000/svg", "path");
      pausePath.setAttribute("d", "M6 19h4V5H6v14zm8-14v14h4V5h-4z");
      pauseIcon.appendChild(pausePath);
      button.appendChild(playIcon);
      button.appendChild(pauseIcon);
      button.addEventListener("mouseenter", () => {
        button.style.background = "rgba(255, 255, 255, 0.1)";
      });
      button.addEventListener("mouseleave", () => {
        button.style.background = "rgba(255, 255, 255, 0)";
      });
      button.addEventListener("focus", () => {
        button.style.outline = "1px solid rgba(255, 255, 255, 0.7)";
        button.style.outlineOffset = "2px";
      });
      button.addEventListener("blur", () => {
        button.style.outline = "none";
      });
      button.addEventListener("click", () => {
        const isCurrentlyActive = this.animationActive;
        this.setAnimationActive(!isCurrentlyActive);
        if (isCurrentlyActive) {
          playIcon.style.display = "block";
          pauseIcon.style.display = "none";
          button.setAttribute("aria-label", "Play animation");
          button.setAttribute("aria-pressed", "true");
        } else {
          playIcon.style.display = "none";
          pauseIcon.style.display = "block";
          button.setAttribute("aria-label", "Pause animation");
          button.setAttribute("aria-pressed", "false");
        }
      });
      playPauseContainer.appendChild(button);
      controlsContainer.appendChild(playPauseContainer);
      if (this.surface) {
        this.surface.appendChild(controlsContainer);
        this.controlsButton = controlsContainer;
      }
    }
    getUntransformedImageDimensions() {
      const naturalWidth = this.image.naturalWidth;
      const naturalHeight = this.image.naturalHeight;
      const attrWidth = this.image.getAttribute("width");
      const attrHeight = this.image.getAttribute("height");
      const computedStyle = window.getComputedStyle(this.image);
      const boundingRect = this.image.getBoundingClientRect();
      if (naturalWidth === 0 || naturalHeight === 0) {
        debugLog("instance.getUntransformedImageDimensions zero natural dimensions", {
          naturalWidth,
          naturalHeight
        });
        return { width: 0, height: 0 };
      }
      const layoutWidth = this.image.offsetWidth;
      const layoutHeight = this.image.offsetHeight;
      if (layoutWidth > 0 && layoutHeight > 0) {
        return { width: layoutWidth, height: layoutHeight };
      }
      const clientWidth = this.image.clientWidth;
      const clientHeight = this.image.clientHeight;
      if (clientWidth > 0 && clientHeight > 0) {
        return { width: clientWidth, height: clientHeight };
      }
      if (attrWidth && attrHeight) {
        const width = parseFloat(attrWidth);
        const height = parseFloat(attrHeight);
        if (!isNaN(width) && !isNaN(height) && width > 0 && height > 0) {
          return { width, height };
        }
      }
      if (attrWidth && !attrHeight) {
        const width = parseFloat(attrWidth);
        if (!isNaN(width) && width > 0) {
          const height = width * naturalHeight / naturalWidth;
          return { width, height };
        }
      }
      if (!attrWidth && attrHeight) {
        const height = parseFloat(attrHeight);
        if (!isNaN(height) && height > 0) {
          const width = height * naturalWidth / naturalHeight;
          return { width, height };
        }
      }
      const displayWidth = computedStyle.width;
      const displayHeight = computedStyle.height;
      if (displayWidth !== "auto" && displayHeight !== "auto") {
        const width = parseFloat(displayWidth);
        const height = parseFloat(displayHeight);
        if (!isNaN(width) && !isNaN(height) && width > 0 && height > 0) {
          return { width, height };
        }
      }
      if (displayWidth !== "auto") {
        const width = parseFloat(displayWidth);
        if (!isNaN(width) && width > 0) {
          const height = width * naturalHeight / naturalWidth;
          return { width, height };
        }
      }
      if (displayHeight !== "auto") {
        const height = parseFloat(displayHeight);
        if (!isNaN(height) && height > 0) {
          const width = height * naturalWidth / naturalHeight;
          return { width, height };
        }
      }
      return { width: boundingRect.width, height: boundingRect.height };
    }
    updateViewport() {
      if (!this.canvas || !this.gl || !this.uniformLocations) {
        debugLog("instance.updateViewport skipped", {
          hasCanvas: Boolean(this.canvas),
          hasGl: Boolean(this.gl),
          hasUniforms: Boolean(this.uniformLocations)
        });
        return;
      }
      const { width: imageWidth, height: imageHeight } = this.getUntransformedImageDimensions();
      if (imageWidth === 0 || imageHeight === 0) {
        debugLog("instance.updateViewport zero untransformed dimensions", {
          imageWidth,
          imageHeight
        });
        return;
      }
      const devicePixelRatio = window.devicePixelRatio || 1;
      const effectiveDpr = this.isMobileSafari ? Math.min(devicePixelRatio, 2) : devicePixelRatio;
      this.dpr = effectiveDpr;
      const maxDimension = this.isMobileSafari ? SAFARI_MAX_SURFACE_DIMENSION : Number.POSITIVE_INFINITY;
      const targetWidth = Math.round(imageWidth * effectiveDpr);
      const targetHeight = Math.round(imageHeight * effectiveDpr);
      const width = Math.max(1, Math.min(targetWidth, maxDimension));
      const height = Math.max(1, Math.min(targetHeight, maxDimension));
      if (this.canvas.width !== width || this.canvas.height !== height) {
        this.canvas.width = width;
        this.canvas.height = height;
        this.needsRender = true;
        debugLog("instance.updateViewport resized canvas", {
          width,
          height,
          dpr: this.dpr,
          imageWidth,
          imageHeight,
          capped: this.isMobileSafari && (targetWidth > width || targetHeight > height)
        });
      }
      this.canvas.style.width = `${imageWidth}px`;
      this.canvas.style.height = `${imageHeight}px`;
      if (this.surface) {
        const imageRect = this.image.getBoundingClientRect();
        const hostRect = this.host?.getBoundingClientRect();
        if (hostRect) {
          const offsetX = imageRect.left - hostRect.left;
          const offsetY = imageRect.top - hostRect.top;
          this.surface.style.left = `${offsetX}px`;
          this.surface.style.top = `${offsetY}px`;
        }
        this.surface.style.width = `${imageWidth}px`;
        this.surface.style.height = `${imageHeight}px`;
      }
      const textureSource = this.textureSource ?? this.image;
      this.gl.viewport(0, 0, this.canvas.width, this.canvas.height);
      this.gl.useProgram(this.program);
      this.gl.uniform2f(this.uniformLocations.resolution, this.canvas.width, this.canvas.height);
      this.gl.uniform2f(
        this.uniformLocations.imageResolution,
        textureSource.naturalWidth,
        textureSource.naturalHeight
      );
      this.displayDiagonal = Math.hypot(this.canvas.width, this.canvas.height);
      if (this.normalizationDiagonal <= 1 && this.displayDiagonal > 0) {
        this.normalizationDiagonal = this.displayDiagonal;
      }
      debugLog("instance.updateViewport uniforms updated", {
        canvasWidth: this.canvas.width,
        canvasHeight: this.canvas.height,
        displayDiagonal: this.displayDiagonal,
        normalizationDiagonal: this.normalizationDiagonal
      });
    }
    startAnimationLoop() {
      debugLog("instance.startAnimationLoop");
      this.ensureTicking();
    }
    ensureTicking() {
      if (this.disposed) {
        return;
      }
      if (this.rafHandle === null) {
        this.rafHandle = requestAnimationFrame(this.tick);
      }
    }
    render() {
      if (!this.canvas || !this.gl || !this.program || !this.uniformLocations || !this.texture) {
        debugLog("instance.render skipped due to missing context", {
          hasCanvas: Boolean(this.canvas),
          hasGl: Boolean(this.gl),
          hasProgram: Boolean(this.program),
          hasUniforms: Boolean(this.uniformLocations),
          hasTexture: Boolean(this.texture)
        });
        return;
      }
      const gl = this.gl;
      gl.useProgram(this.program);
      const elapsed = (performance.now() - this.startTime) / 1e3;
      gl.uniform1f(this.uniformLocations.time, elapsed);
      const computedZoomProgress = this.computeZoomProgress();
      this.zoomProgress = this.zoomEnabled ? computedZoomProgress : 0;
      const referenceDiagonal = Math.max(1, this.normalizationDiagonal);
      const currentDiagonal = Math.max(1, this.displayDiagonal || Math.hypot(this.canvas.width, this.canvas.height));
      const amplitudeScale = referenceDiagonal / currentDiagonal;
      const frequencyScale = currentDiagonal / referenceDiagonal;
      gl.uniform1f(this.uniformLocations.amp, this.params.amp * amplitudeScale);
      gl.uniform1f(this.uniformLocations.freq, this.params.freq * frequencyScale);
      gl.uniform1f(this.uniformLocations.driftSpeed, this.params.driftSpeed);
      gl.uniform1f(this.uniformLocations.chromaticAberration, this.params.chromaticAberration);
      gl.uniform1f(this.uniformLocations.highlight, this.params.highlight);
      gl.uniform1f(this.uniformLocations.shadow, this.params.shadow);
      gl.uniform1f(this.uniformLocations.highlightFocus, this.params.highlightFocus);
      gl.uniform1f(this.uniformLocations.bevelIntensity, this.params.bevelIntensity);
      gl.uniform1f(this.uniformLocations.bevelWidth, this.params.bevelWidth);
      gl.uniform1f(this.uniformLocations.stainScale, this.params.stainScale);
      gl.uniform1f(this.uniformLocations.stainIntensity, this.params.stainIntensity);
      gl.uniform1f(this.uniformLocations.noiseInfluence, this.params.noiseInfluence);
      gl.uniform1f(this.uniformLocations.colorBleed, this.params.colorBleed);
      gl.uniform1f(this.uniformLocations.maskProgress, this.maskProgress);
      gl.uniform1f(this.uniformLocations.maskFeather, this.params.maskFeather);
      gl.uniform1f(this.uniformLocations.fluteAngle, this.params.fluteAngle);
      gl.uniform1f(this.uniformLocations.diagonalDirection, this.params.diagonalDirection);
      gl.uniform1f(this.uniformLocations.zoomAmount, this.params.zoomAmount);
      gl.uniform1f(this.uniformLocations.zoomProgress, this.zoomProgress);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.texture);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
      this.needsRender = false;
      if (!this.debugLoggedFirstRender) {
        this.debugLoggedFirstRender = true;
        debugLog("instance.render drew frame", {
          elapsed,
          zoomProgress: this.zoomProgress,
          zoomEnabled: this.zoomEnabled,
          maskProgress: this.maskProgress
        });
      }
    }
    async createTexture() {
      if (!this.gl) {
        throw new Error("WebGL context not ready for texture");
      }
      const gl = this.gl;
      const uploadFromSource = (source) => {
        gl.bindTexture(gl.TEXTURE_2D, this.texture);
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 1);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
        gl.bindTexture(gl.TEXTURE_2D, null);
      };
      this.texture = gl.createTexture();
      if (!this.texture) {
        throw new Error("Unable to create texture for fluted image surface");
      }
      const primarySource = this.image;
      try {
        uploadFromSource(primarySource);
        this.textureSource = primarySource;
        debugLog("instance.createTexture texture uploaded", {
          via: "original",
          naturalWidth: primarySource.naturalWidth,
          naturalHeight: primarySource.naturalHeight
        });
        return;
      } catch (error) {
        if (!this.isCrossOriginProtectionError(error)) {
          throw error;
        }
        const resolvedSrc = this.getResolvedImageSrc(primarySource);
        debugLog("instance.createTexture retry with CORS image", {
          message: error instanceof Error ? error.message : String(error),
          resolvedSrc
        });
        if (!resolvedSrc) {
          throw error;
        }
        const corsImage = await this.loadCorsEnabledImage(resolvedSrc);
        uploadFromSource(corsImage);
        this.textureSource = corsImage;
        debugLog("instance.createTexture texture uploaded", {
          via: "cors-clone",
          naturalWidth: corsImage.naturalWidth,
          naturalHeight: corsImage.naturalHeight
        });
      }
    }
    getResolvedImageSrc(image) {
      if (typeof window === "undefined") {
        return image.src || null;
      }
      const currentSrc = image.currentSrc || image.src;
      if (currentSrc) {
        return currentSrc;
      }
      const srcset = image.getAttribute("srcset");
      if (srcset) {
        const firstEntry = srcset.split(",").map((segment) => segment.trim()).find(Boolean);
        if (firstEntry) {
          return firstEntry.split(" ")[0] ?? null;
        }
      }
      return null;
    }
    async loadCorsEnabledImage(src) {
      return new Promise((resolve, reject) => {
        const corsImage = new Image();
        corsImage.crossOrigin = "anonymous";
        corsImage.decoding = "async";
        const cleanup = () => {
          corsImage.onload = null;
          corsImage.onerror = null;
        };
        corsImage.onload = () => {
          cleanup();
          if (corsImage.naturalWidth > 0 && corsImage.naturalHeight > 0) {
            debugLog("instance.loadCorsEnabledImage success", {
              src,
              naturalWidth: corsImage.naturalWidth,
              naturalHeight: corsImage.naturalHeight
            });
            resolve(corsImage);
          } else {
            reject(new Error("CORS image loaded without dimensions"));
          }
        };
        corsImage.onerror = () => {
          cleanup();
          debugLog("instance.loadCorsEnabledImage error", {
            src
          });
          reject(new Error(`Unable to load CORS-enabled image: ${src}`));
        };
        corsImage.src = src;
        if (corsImage.complete && corsImage.naturalWidth > 0) {
          cleanup();
          debugLog("instance.loadCorsEnabledImage success", {
            src,
            naturalWidth: corsImage.naturalWidth,
            naturalHeight: corsImage.naturalHeight
          });
          resolve(corsImage);
        }
      });
    }
    isCrossOriginProtectionError(error) {
      if (!error) {
        return false;
      }
      const message = typeof error.message === "string" ? error.message : "";
      if (message && /(cross[- ]origin|tainted canvas|may not be loaded)/i.test(message)) {
        return true;
      }
      if (message && /operation is insecure/i.test(message)) {
        return true;
      }
      if (typeof DOMException !== "undefined" && error instanceof DOMException && error.name === "SecurityError") {
        return true;
      }
      if (error instanceof Error && "name" in error && typeof error.name === "string") {
        return /(securityerror)/i.test(error.name);
      }
      return false;
    }
  };
  return __toCommonJS(FlutedImageInstance_exports);
})();

// Expose default export as global
var FlutedImageInstance = __FlutedImageInstance_temp.default || __FlutedImageInstance_temp;

// Ensure vendor globals are available when modules execute
var gsap = window.gsap;
var ScrollTrigger = window.ScrollTrigger?.ScrollTrigger || window.ScrollTrigger;
var Draggable = window.Draggable?.Draggable || window.Draggable;
var lottie = window.lottie;

// Register with Lucid Framework if available
if (typeof window !== 'undefined' && window.Lucid && window.Lucid.registerModule) {
    window.Lucid.registerModule('FlutedImageInstance', FlutedImageInstance);
    console.log('[Lucid] Module registered: FlutedImageInstance');
}

// Auto-initialize if data-module attribute matches
if (typeof document !== 'undefined') {
    function initModule() {
        // Check if CSS file exists and load it
        const cssFile = 'FlutedImageInstance.bundle.css';

        // Check for dev_url parameter in the URL
        const urlParams = new URLSearchParams(window.location.search);
        const devUrl = urlParams.get('dev_url');

        let baseUrl;
        if (window.lucidModuleBaseUrl) {
            baseUrl = window.lucidModuleBaseUrl;
        } else if (devUrl) {
            if (!devUrl.endsWith('/modules/') && !devUrl.endsWith('/modules')) {
                baseUrl = devUrl + (devUrl.endsWith('/') ? 'modules/' : '/modules/');
            } else {
                baseUrl = devUrl.endsWith('/') ? devUrl : devUrl + '/';
            }
        } else if (window.location.hostname === 'localhost') {
            baseUrl = 'http://localhost:3000/modules/';
        } else {
            baseUrl = '/lucid/modules-compiled/';
        }

        const cssUrl = baseUrl + cssFile;

        // Only try to load CSS if we haven't loaded it before
        if (!document.querySelector(`link[data-module-style="FlutedImageInstance"]`)) {
            const link = document.createElement('link');
            link.rel = 'stylesheet';
            link.href = cssUrl;
            link.setAttribute('data-module-style', 'FlutedImageInstance');
            link.onerror = function() { this.remove(); };
            document.head.appendChild(link);
        }

        // Find and initialize elements
        const elements = document.querySelectorAll('[data-module]');
        elements.forEach(element => {
            const moduleNames = element.getAttribute('data-module').split(' ');
            if (moduleNames.some(name => name === 'FlutedImageInstance' || name.toLowerCase() === 'flutedimageinstance')) {
                if (typeof FlutedImageInstance !== 'undefined' && !element.hasAttribute('data-module-initialized')) {
                    const options = {};
                    Array.from(element.attributes).forEach(attr => {
                        if (attr.name.startsWith('data-options-')) {
                            const optionName = attr.name.replace('data-options-', '');
                            options[optionName] = attr.value;
                        }
                    });
                    new FlutedImageInstance(element, options);
                    element.setAttribute('data-module-initialized', 'true');
                }
            }
        });
    }

    // Wait for both DOM ready AND vendor dependencies before initializing
    function waitForVendorsAndInit() {
        if (typeof window !== 'undefined' && window.__LucidVendorReady === true) {
            initModule();
        } else {
            window.addEventListener('lucid:vendors-ready', function onVendorsReady() {
                window.removeEventListener('lucid:vendors-ready', onVendorsReady);
                initModule();
            }, { once: true });
        }
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', waitForVendorsAndInit);
    } else {
        waitForVendorsAndInit();
    }
}
