import { vertexShaderSource, fragmentShaderSource, createShader, createProgram } from './shaders'
import * as lil from 'lil-gui'

// Type definitions
type GLContext = WebGLRenderingContext | WebGL2RenderingContext;
type LogLevel = 'log' | 'warn' | 'error' | 'info';
type SlideType = 'image' | 'video';
type OverlayBlendMode = 'normal' | 'darken' | 'multiply';

interface SlideImages {
    desktop: string;
    mobile: string;
}

interface VideoSources {
    desktopVideo: string;
    mobileVideo: string;
}

interface SlideManifestItem {
    type: SlideType;
    id: string;
    alt: string;
    images?: SlideImages;
    sources?: VideoSources;
    poster?: SlideImages;
}

interface SlideManifest {
    slides: SlideManifestItem[];
}

interface ControlValues {
    freq: number;
    desktopFrequency: number;
    mobileFrequency: number;
    amp: number;
    driftSpeed: number;
    chromaticAberration: number;
    reverseDirection: boolean;
    desktopFluteAngle: number;
    mobileFluteAngle: number;
    fluteAngle: number;
    highlight: number;
    shadow: number;
    highlightFocus: number;
    bevelIntensity: number;
    bevelWidth: number;
    stainScale: number;
    stainIntensity: number;
    noiseInfluence: number;
    colorBleed: number;
    feather: number;
    keepFluted: boolean;
    zoomMin: number;
    zoomMax: number;
    flutedDuration: number;
    revealDuration: number;
    clearDuration: number;
    crossfadeDuration: number;
    slideDurationSeconds: number;
    transitionType: number;
    gradientSize: number;
    desktopGradientSize: number;
    mobileGradientSize: number;
    gradientOpacity: number;
    desktopGradientOpacity: number;
    mobileGradientOpacity: number;
    gradientScaleX: number;
    desktopGradientScaleX: number;
    mobileGradientScaleX: number;
    gradientScaleY: number;
    desktopGradientScaleY: number;
    mobileGradientScaleY: number;
    gradientEnabled: boolean;
    gradientColorHex: string;
    overlayOpacity: number;
    overlayColorHex: string;
    overlayBlendMode: OverlayBlendMode;
    backgroundColor: { r: number; g: number; b: number };
    showDebugInfo: boolean;
    pauseAnimation: boolean;
    keepFlutingActive: boolean;
    singlePlay: boolean;
}

interface AssetData {
    img: HTMLImageElement | HTMLVideoElement | HTMLCanvasElement;
    texture: WebGLTexture | null;
    ready: boolean;
    width?: number;
    height?: number;
    src?: string;
    type?: string;
    __onCanPlay?: (event: Event) => void;
    __onError?: (event: Event | string) => void;
    __handlersAttached?: boolean;
}

interface VariantData {
    key: string;
    poster?: AssetData | null;
    posterPath?: string | null;
    posterPromise?: Promise<AssetData> | null;
    posterSourceVariant?: string | null;
    video?: AssetData | null;
    videoPath?: string | null;
    videoPromise?: Promise<AssetData> | null;
    videoSourceVariant?: string | null;
    image?: AssetData | null;
    imagePath?: string | null;
    imagePromise?: Promise<AssetData> | null;
    imageSourceVariant?: string | null;
}

interface KenBurnsParams {
    centerX: number;
    centerY: number;
    zoom: number;
    startCenter?: number[];
    endCenter?: number[];
    startZoom?: number;
    endZoom?: number;
}

interface PhaseInfo {
    revealProgress: number;
    crossfadeProgress: number;
    kenBurnsProgress: number;
    zoomCenter: number[];
    zoomFactor: number;
    nextZoomCenter?: number[];
    nextZoomFactor?: number;
    front?: number;
    edge0?: number;
    edge1?: number;
}

interface SlideEntry {
    type: SlideType;
    slideType: SlideType;
    id: string;
    alt: string;
    img?: HTMLImageElement | HTMLVideoElement | HTMLCanvasElement;
    texture?: WebGLTexture | null;
    src?: string;
    activeVariant?: string;
    variants?: Record<string, VariantData>;
    currentVideoAsset?: AssetData | null;
    currentPosterAsset?: AssetData | null;
    videoLifecycle?: any;
    videoLoadState?: string;
    lowBandwidthLocked?: boolean;
    isPosterActive?: boolean;
    activeAssetKey?: string;
    transitionState?: string;
    crossfadeState?: string | CrossfadeState;
}

interface PrepareSlideOptions {
    isCurrent?: boolean;
    prefetch?: boolean;
    force?: boolean;
    initial?: boolean;
}

interface PendingVideoLoad {
    forceFallback: (reason: string) => void;
}

interface CrossfadeState {
    primed: boolean;
    started: boolean;
    waitingForPrime: boolean;
    onPrimeReady: (() => void) | null;
}

class FlutedGlassSlideshow {
    // Constants
    static MOBILE_BREAKPOINT = 768;
    static DEFAULT_CANVAS_WIDTH = 1920;
    static DEFAULT_CANVAS_HEIGHT = 1080;
    static SAFARI_MAX_DIMENSION = 1024;
    static PROGRESS_FADE_OUT_START = 0.92;
    static PROGRESS_FADE_OUT_END = 0.97;
    static PROGRESS_FADE_IN_START = 0.05;
    static PROGRESS_FADE_IN_END = 0.15;
    static POSTER_ACTIVATION_DELAY_MS = 200;
    static VIDEO_FAILSAFE_TIMEOUT_MS = 3000;
    static STATUS_MESSAGE_TIMEOUT = 3000;
    static DEFAULT_FLUTED_DURATION_MS = 750;
    static DEFAULT_REVEAL_DURATION_MS = 2700;
    static DEFAULT_CLEAR_DURATION_MS = 2250;
    static DEFAULT_CROSSFADE_DURATION_MS = 1500;
    static DEFAULT_SLIDE_DURATION_SECONDS =
        (FlutedGlassSlideshow.DEFAULT_FLUTED_DURATION_MS +
            FlutedGlassSlideshow.DEFAULT_REVEAL_DURATION_MS +
            FlutedGlassSlideshow.DEFAULT_CLEAR_DURATION_MS +
            FlutedGlassSlideshow.DEFAULT_CROSSFADE_DURATION_MS) / 1000;
    static MIN_SLIDE_DURATION_SECONDS = 2;
    static MAX_SLIDE_DURATION_SECONDS = 30;
    static SLIDE_DURATION_STEP_SECONDS = 0.5;
    static DEFAULT_DESKTOP_FREQ = 82.8;
    static DEFAULT_MOBILE_FREQ = 64.8;
    static DEFAULT_GRADIENT_COLOR_HEX = '#2A2B2F';
    static DEFAULT_DESKTOP_GRADIENT_SIZE = 0.85;
    static DEFAULT_MOBILE_GRADIENT_SIZE = 0.95;
    static DEFAULT_DESKTOP_GRADIENT_OPACITY = 0.70;
    static DEFAULT_MOBILE_GRADIENT_OPACITY = 0.70;
    static DEFAULT_DESKTOP_GRADIENT_SCALE_X = 3.05;
    static DEFAULT_DESKTOP_GRADIENT_SCALE_Y = 0.91;
    static DEFAULT_MOBILE_GRADIENT_SCALE_X = 2.4;
    static DEFAULT_MOBILE_GRADIENT_SCALE_Y = 1.36;
    static DEFAULT_FEATHER = 0.63;
    static DEFAULT_OVERLAY_COLOR_HEX = '#000000';
    static DEFAULT_OVERLAY_OPACITY = 0.12;
    static DEFAULT_OVERLAY_BLEND_MODE: OverlayBlendMode = 'multiply';
  

    // Instance properties
    rootElement: Element | null;
    canvas: HTMLCanvasElement;
    gl: GLContext | null;
    slideManifest: SlideManifest;
    slides: SlideEntry[];
    images: SlideEntry[];
    assetCache: Map<string, AssetData>;
    lowBw: boolean;
    pendingVideoLoads: Set<PendingVideoLoad>;
    currentImageIndex: number;
    nextImageIndex: number;
    isLoading: boolean;
    startTime: number;
    slideStartTime: number;
    isPlaying: boolean;
    pausedTime: number | null;
    videosPlayingBeforePause: Set<number>;
    lastDisplayedTime: number;
    wasPlayingBeforeVisibilityHidden: boolean;
    autoPausedForVisibility: boolean;
    isContextLost: boolean;
    lastCrossfadeProgress: number;
    controls: ControlValues;
    debugEnabled: boolean;
    isMobileViewport: boolean;
    isMobileSafari: boolean;
    prefersReducedMotion: boolean;
    reducedMotionActive: boolean;
    pendingReducedMotion: boolean;
    wasPlayingBeforeReducedMotion: boolean;
    gui: lil.GUI | null;
    desktopFrequencyController: lil.Controller | null;
    mobileFrequencyController: lil.Controller | null;
    desktopFluteAngleController: lil.Controller | null;
    mobileFluteAngleController: lil.Controller | null;
    desktopGradientSizeController: lil.Controller | null;
    mobileGradientSizeController: lil.Controller | null;
    desktopGradientOpacityController: lil.Controller | null;
    mobileGradientOpacityController: lil.Controller | null;
    desktopGradientScaleXController: lil.Controller | null;
    mobileGradientScaleXController: lil.Controller | null;
    desktopGradientScaleYController: lil.Controller | null;
    mobileGradientScaleYController: lil.Controller | null;
    gradientColorController: lil.Controller | null;
    overlayOpacityController: lil.Controller | null;
    overlayColorController: lil.Controller | null;
    overlayBlendModeController: lil.Controller | null;
    flutedDurationController: lil.Controller | null;
    revealDurationController: lil.Controller | null;
    clearDurationController: lil.Controller | null;
    crossfadeDurationController: lil.Controller | null;
    slideDurationController: lil.Controller | null;
    statusTimeout: ReturnType<typeof setTimeout> | null;
    hasRevealedCanvas: boolean;
    pendingCanvasRevealFrame: number | null;
    initialCanvasTransition: string;
    gradientColorVec: number[];
    overlayColorVec: number[];
    overlayBlendModeValue: number;
    flutingEnabled: boolean;
    hiddenMediaContainer: HTMLDivElement;
    kenBurnsParams: Array<KenBurnsParams | { startCenter: number[]; endCenter: number[]; startZoom: number; endZoom: number }>;
    overlayDebugLastLog: number;
    slideDurations: number[];
    playPauseButton: HTMLElement | null;
    playIcon: HTMLElement | null;
    pauseIcon: HTMLElement | null;
    progressRing: SVGCircleElement | null;
    timeDisplay: HTMLElement | null;
    mediaControlsContainer: HTMLElement | null;
    program: WebGLProgram | null;
    positionLocation: number;
    texCoordLocation: number;
    resolutionLocation: WebGLUniformLocation | null;
    imageResolutionLocation: WebGLUniformLocation | null;
    nextImageResolutionLocation: WebGLUniformLocation | null;
    timeLocation: WebGLUniformLocation | null;
    imageLocation: WebGLUniformLocation | null;
    nextImageLocation: WebGLUniformLocation | null;
    ampLocation: WebGLUniformLocation | null;
    freqLocation: WebGLUniformLocation | null;
    driftSpeedLocation: WebGLUniformLocation | null;
    chromaticAberrationLocation: WebGLUniformLocation | null;
    diagonalDirectionLocation: WebGLUniformLocation | null;
    stainScaleLocation: WebGLUniformLocation | null;
    stainIntensityLocation: WebGLUniformLocation | null;
    noiseInfluenceLocation: WebGLUniformLocation | null;
    colorBleedLocation: WebGLUniformLocation | null;
    highlightLocation: WebGLUniformLocation | null;
    shadowLocation: WebGLUniformLocation | null;
    highlightFocusLocation: WebGLUniformLocation | null;
    bevelIntensityLocation: WebGLUniformLocation | null;
    bevelWidthLocation: WebGLUniformLocation | null;
    featherLocation: WebGLUniformLocation | null;
    revealLocation: WebGLUniformLocation | null;
    crossfadeLocation: WebGLUniformLocation | null;
    zoomCenterLocation: WebGLUniformLocation | null;
    zoomFactorLocation: WebGLUniformLocation | null;
    nextZoomCenterLocation: WebGLUniformLocation | null;
    nextZoomFactorLocation: WebGLUniformLocation | null;
    fluteAngleLocation: WebGLUniformLocation | null;
    gradientRadiusLocation: WebGLUniformLocation | null;
    gradientOpacityLocation: WebGLUniformLocation | null;
    gradientColorLocation: WebGLUniformLocation | null;
    gradientScaleLocation: WebGLUniformLocation | null;
    gradientEnabledLocation: WebGLUniformLocation | null;
    overlayColorLocation: WebGLUniformLocation | null;
    overlayOpacityLocation: WebGLUniformLocation | null;
    overlayBlendModeLocation: WebGLUniformLocation | null;
    flutingEnabledLocation: WebGLUniformLocation | null;
    positionBuffer: WebGLBuffer | null;
    texCoordBuffer: WebGLBuffer | null;

    // Type guard helpers
    isVideoElement(element: HTMLImageElement | HTMLVideoElement | HTMLCanvasElement | null | undefined): element is HTMLVideoElement {
        return !!element && 'play' in element && 'pause' in element && 'currentTime' in element;
    }

    isHTMLElement(element: Element | null | undefined): element is HTMLElement {
        return !!element && 'style' in element;
    }

    isCrossfadeState(state: string | CrossfadeState | undefined): state is CrossfadeState {
        return !!state && typeof state === 'object' && 'primed' in state;
    }

    // Logging utility
    log(level: LogLevel, message: string, ...args: any[]): void {
        if (this.debugEnabled || level === 'error') {
            console[level](message, ...args);
        }
    }

    isCrossOriginUrl(url: string | undefined): boolean {
        if (!url) {
            return false;
        }

        if (url.startsWith('data:') || url.startsWith('blob:')) {
            return false;
        }

        try {
            const parsed = new URL(url, window.location.href);
            return parsed.origin !== window.location.origin;
        } catch (error) {
            this.log('warn', '[isCrossOriginUrl] Failed to parse URL', url, error);
            return false;
        }
    }

    async checkBandwidth(testFileUrl?: string): Promise<boolean> {
        try {
            // Tier 1: Network Information API (instant check)
            const connection = (navigator as any).connection || 
                              (navigator as any).mozConnection || 
                              (navigator as any).webkitConnection;

            if (connection) {
                // Check effectiveType for slow connections
                const effectiveType = connection.effectiveType;
                if (effectiveType === 'slow-2g' || effectiveType === '2g') {
                    this.log('log', '[Bandwidth] Network API detected slow connection:', effectiveType);
                    return true;
                }

                // Check downlink speed
                const downlink = connection.downlink;
                if (typeof downlink === 'number' && !Number.isNaN(downlink) && downlink > 0 && downlink < 2.5) {
                    this.log('log', '[Bandwidth] Network API detected low bandwidth:', downlink, 'Mbps');
                    return true;
                }

                // Network API indicates good connection
                this.log('log', '[Bandwidth] Network API indicates good connection:', {
                    effectiveType: effectiveType || 'unknown',
                    downlink: typeof downlink === 'number' ? downlink : 'unknown'
                });
                return false;
            }

            // Tier 2: Download speed test (fallback if Network API unavailable)
            if (!testFileUrl) {
                // No test file provided, default to normal mode
                this.log('log', '[Bandwidth] No Network API and no test file, defaulting to normal mode');
                return false;
            }

            const startTime = performance.now();
            const timeoutMs = 1000; // 1 second

            // Create download promise with timeout using AbortController
            const controller = new AbortController();
            let timeoutId: ReturnType<typeof setTimeout> | null = null;
            
            try {
                timeoutId = setTimeout(() => {
                    controller.abort();
                    timeoutId = null;
                }, timeoutMs);
                
                const downloadPromise = fetch(testFileUrl, {
                    method: 'GET',
                    signal: controller.signal,
                    cache: 'no-cache'
                }).then(async (response) => {
                    // Clear timeout if download completes
                    if (timeoutId) {
                        clearTimeout(timeoutId);
                        timeoutId = null;
                    }
                    
                    if (!response.ok) {
                        return true; // Failed = low bandwidth
                    }

                    const blob = await response.blob();
                    const endTime = performance.now();
                    const durationMs = endTime - startTime;
                    const fileSizeBytes = blob.size;
                    
                    // Validate data before calculation
                    if (fileSizeBytes === 0) {
                        this.log('warn', '[Bandwidth] Download test returned empty file');
                        return true; // Empty file = low bandwidth
                    }
                    
                    if (durationMs <= 0 || !Number.isFinite(durationMs)) {
                        this.log('warn', '[Bandwidth] Download test invalid duration:', durationMs);
                        return false; // Invalid duration, default to normal mode
                    }
                    
                    // Calculate Mbps: (bytes * 8 bits/byte) / (time in seconds) / 1,000,000
                    const speedMbps = (fileSizeBytes * 8) / (durationMs / 1000) / 1000000;
                    
                    // Validate calculated speed
                    if (!Number.isFinite(speedMbps) || speedMbps < 0) {
                        this.log('warn', '[Bandwidth] Download test invalid speed calculation:', speedMbps);
                        return false; // Invalid speed, default to normal mode
                    }
                    
                    this.log('log', '[Bandwidth] Download test completed:', {
                        size: fileSizeBytes,
                        duration: durationMs,
                        speed: speedMbps.toFixed(2) + ' Mbps'
                    });

                    // Low bandwidth if speed < 2.0 Mbps
                    return speedMbps < 2.0;
                }).catch((error) => {
                    // Clear timeout on error
                    if (timeoutId) {
                        clearTimeout(timeoutId);
                        timeoutId = null;
                    }
                    
                    if (error instanceof Error && error.name === 'AbortError') {
                        // Timeout = low bandwidth
                        this.log('log', '[Bandwidth] Download test timed out');
                        return true;
                    }
                    // Other errors = low bandwidth
                    this.log('warn', '[Bandwidth] Download test failed', error);
                    return true;
                });

                // Wait for download (with timeout handled by AbortController)
                const result = await downloadPromise;
                return result;
            } finally {
                // Ensure timeout is cleared if we exit early
                if (timeoutId) {
                    clearTimeout(timeoutId);
                }
            }
        } catch (error) {
            // Any error defaults to normal mode (not low bandwidth)
            this.log('warn', '[Bandwidth] Check failed, defaulting to normal mode', error);
            return false;
        }
    }

    resolveRootElement(target: string | Element | null | undefined): Element | null {
        if (!target) {
            return null;
        }

        if (typeof target === 'string') {
            return document.querySelector(target);
        }

        if (target instanceof Element) {
            return target;
        }

        return null;
    }

    scopedQuery(selector: string): Element | null {
        if (!this.rootElement) {
            return null;
        }

        return this.rootElement.querySelector(selector);
    }

    private initializeCanvasVisibility(): void {
        if (!this.canvas) {
            return;
        }

        if (this.pendingCanvasRevealFrame !== null) {
            cancelAnimationFrame(this.pendingCanvasRevealFrame);
            this.pendingCanvasRevealFrame = null;
        }

        this.hasRevealedCanvas = false;
        this.initialCanvasTransition = this.canvas.style.transition || '';

        this.canvas.classList.remove('is-ready');
        this.canvas.classList.add('is-hidden');
        this.canvas.style.transition = 'none';
        this.canvas.style.opacity = '0';
        this.canvas.style.visibility = 'hidden';
    }

    private scheduleCanvasReveal(): void {
        if (this.pendingCanvasRevealFrame !== null) {
            cancelAnimationFrame(this.pendingCanvasRevealFrame);
            this.pendingCanvasRevealFrame = null;
        }

        this.pendingCanvasRevealFrame = requestAnimationFrame(() => {
            this.pendingCanvasRevealFrame = null;
            if (!this.canvas) {
                return;
            }

            const existingTransition = (this.initialCanvasTransition || '').trim();
            const transitionParts = existingTransition
                ? existingTransition
                    .split(',')
                    .map(part => part.trim())
                    .filter(part => part && part.toLowerCase() !== 'none')
                : [];

            const fadeTransition = 'opacity 0.1s ease';
            if (!transitionParts.some(part => part.includes('opacity'))) {
                transitionParts.push(fadeTransition);
            }

            this.canvas.style.transition = transitionParts.join(', ');
            this.canvas.classList.add('is-ready');
            this.canvas.classList.remove('is-hidden');
            this.canvas.style.visibility = 'visible';

            // Force reflow so opacity transition reliably kicks in.
            void this.canvas.offsetWidth;

            this.canvas.style.opacity = '1';
        });
    }

    private tryRevealCanvas(): void {
        if (this.hasRevealedCanvas || !this.canvas) {
            return;
        }

        const currentImage = this.images && this.images[this.currentImageIndex];
        if (!currentImage || !currentImage.texture) {
            return;
        }

        this.hasRevealedCanvas = true;
        this.scheduleCanvasReveal();
    }


    abortVideoElement(video: HTMLVideoElement | null): void {
        if (!video) {
            return;
        }

        try {
            if (!video.paused) {
                video.pause();
            }
        } catch (error) {
            // Ignore pause errors while tearing down the element.
        }

        try {
            video.removeAttribute('src');
            video.load();
        } catch (error) {
            // Some browsers throw if load() is called after src removal; safe to ignore.
        }

        if (video.parentNode) {
            video.parentNode.removeChild(video);
        }
    }

    detachVideoEventHandlers(videoAsset: AssetData | null): void {
        if (!videoAsset || !videoAsset.img) {
            return;
        }

        const videoEl = videoAsset.img;
        if (!this.isVideoElement(videoEl)) {
            return;
        }

        if (videoAsset.__onCanPlay) {
            videoEl.removeEventListener('canplay', videoAsset.__onCanPlay);
            delete videoAsset.__onCanPlay;
        }
        if (videoAsset.__onError) {
            videoEl.removeEventListener('error', videoAsset.__onError);
            delete videoAsset.__onError;
        }

        videoAsset.__handlersAttached = false;
    }

    teardownVideoAsset(videoAsset: AssetData | null): void {
        if (!videoAsset) {
            return;
        }

        const videoEl = videoAsset.img;
        if (videoEl && this.isVideoElement(videoEl)) {
            this.pauseVideoSilently(videoEl);
        }
        this.detachVideoEventHandlers(videoAsset);
        if (videoEl && this.isVideoElement(videoEl)) {
            this.abortVideoElement(videoEl);
        }
        videoAsset.ready = false;
    }

    flushPendingVideoLoads(reason: string = 'low-bandwidth-mode'): void {
        if (!this.pendingVideoLoads || this.pendingVideoLoads.size === 0) {
            return;
        }

        const pendingArray = Array.from(this.pendingVideoLoads);
        for (const pending of pendingArray) {
            try {
                pending.forceFallback(reason);
            } catch (error) {
                console.warn('[LowBandwidth]', 'Failed to flush pending video load', error);
            }
        }
    }

    enterLowBandwidthMode(reason: string = 'manual'): void {
        if (this.lowBw) {
            return;
        }

        this.lowBw = true;

        this.log('log', `[LowBandwidth] Entering low bandwidth mode (${reason})`);

        this.flushPendingVideoLoads(reason);
        this.pendingVideoLoads.clear();

        if (this.assetCache && this.assetCache.size) {
            for (const key of Array.from(this.assetCache.keys())) {
                if (typeof key === 'string' && key.startsWith('video:')) {
                    this.assetCache.delete(key);
                }
            }
        }

        if (this.hiddenMediaContainer) {
            const hiddenVideos = this.hiddenMediaContainer.querySelectorAll('video');
            hiddenVideos.forEach(video => this.abortVideoElement(video));
        }

        if (this.rootElement) {
            const scopedVideos = this.rootElement.querySelectorAll('video');
            scopedVideos.forEach(video => this.abortVideoElement(video));
        }

        if (Array.isArray(this.images)) {
            for (const slideEntry of this.images) {
                if (!slideEntry || slideEntry.slideType !== 'video') {
                    continue;
                }

                this.clearVideoLifecycle(slideEntry);
                slideEntry.videoLifecycle = null;

                if (slideEntry.currentVideoAsset) {
                    this.teardownVideoAsset(slideEntry.currentVideoAsset);
                    slideEntry.currentVideoAsset = null;
                }

                if (slideEntry.variants) {
                    for (const variantKey of Object.keys(slideEntry.variants)) {
                        const variantData = slideEntry.variants[variantKey];
                        if (!variantData) {
                            continue;
                        }

                        if (variantData.video) {
                            this.teardownVideoAsset(variantData.video);
                        }
                        variantData.video = null;
                        variantData.videoPromise = null;
                        if (variantData.videoPath) {
                            variantData.videoPath = null;
                        }
                    }
                }

                const activeVariantKey = slideEntry.activeVariant || (this.isMobileViewport ? 'mobile' : 'desktop');
                const activeVariant = slideEntry.variants?.[activeVariantKey] || slideEntry.variants?.desktop;
                if (activeVariant?.poster) {
                    this.updateSlidePoster(slideEntry, activeVariant.poster, activeVariantKey, true);
                }

                const posterVariantKey = activeVariant?.key || activeVariantKey || 'desktop';
                this.ensureVariantPoster(slideEntry, posterVariantKey, true).catch(error => {
                    this.log('warn', '[LowBandwidth] Failed to ensure poster asset', error);
                });

                slideEntry.type = 'image';
                slideEntry.activeAssetKey = 'poster';
                slideEntry.isPosterActive = true;
                slideEntry.videoLoadState = 'disabled';
                slideEntry.lowBandwidthLocked = true;
            }
        }

        if (Array.isArray(this.images) && this.images.length) {
            const currentIndex = Number.isInteger(this.currentImageIndex) ? this.currentImageIndex : 0;
            const nextIndex = Number.isInteger(this.nextImageIndex) ? this.nextImageIndex : (currentIndex + 1) % this.images.length;

            this.prepareSlideForDisplay(currentIndex, { isCurrent: true }).catch(error => {
                this.log('warn', '[LowBandwidth] Failed to reprepare current slide', error);
            });

            if (this.images.length > 1 && nextIndex !== currentIndex && nextIndex >= 0 && nextIndex < this.images.length) {
                this.prepareSlideForDisplay(nextIndex, { prefetch: true }).catch(error => {
                    this.log('warn', '[LowBandwidth] Failed to reprepare next slide', error);
                });
            }
        }

        this.generateKenBurnsParams();
    }

    constructor(manifest: SlideManifest, root: string | Element = '#canvasContainer', options?: { singlePlay?: boolean; noFluting?: boolean }) {
        const disableFluting = Boolean(options?.noFluting);
        this.flutingEnabled = !disableFluting;

        this.rootElement = this.resolveRootElement(root);

        if (!this.rootElement) {
            console.error('FlutedGlassSlideshow root element not found');
            return;
        }

        this.canvas = this.scopedQuery('.flute-canvas') as HTMLCanvasElement;

        if (!this.canvas) {
            console.error('FlutedGlassSlideshow canvas element not found');
            this.showStatusMessage('Canvas element missing');
            return;
        }

        if (typeof this.canvas.getContext !== 'function') {
            console.error('FlutedGlassSlideshow canvas element is invalid');
            this.showStatusMessage('Canvas element invalid');
            return;
        }

        this.initializeCanvasVisibility();
        
        // Mobile Safari WebGL context options
        const contextOptions = {
            alpha: false,
            antialias: false,
            depth: false,
            stencil: false,
            preserveDrawingBuffer: false,
            powerPreference: 'default'
        };
        
        this.gl = (this.canvas.getContext('webgl', contextOptions) || 
                  this.canvas.getContext('experimental-webgl', contextOptions)) as GLContext | null;
        
        if (!this.gl) {
            console.error('WebGL not supported or failed to create context');
            this.showStatusMessage('WebGL not supported');
            return;
        }
        
        // Check for mobile Safari and log WebGL info
        const isMobileSafari = /iPad|iPhone|iPod/.test(navigator.userAgent) && !(window as any).MSStream;
        if (isMobileSafari) {
            // Store mobile Safari flag for use throughout the app
            this.isMobileSafari = true;
            
            // Add touch event to enable audio context (required for videos)
            document.addEventListener('touchstart', () => {
                // Audio context enabled
            }, { once: true });
        } else {
            this.isMobileSafari = false;
        }
        
        this.slideManifest = manifest;
        this.slides = [];
        this.images = [];
        this.assetCache = new Map();
        this.lowBw = false;
        this.pendingVideoLoads = new Set();
        this.currentImageIndex = 0;
        this.nextImageIndex = 1;
        this.isLoading = true;
        
        // Animation state
        this.startTime = Date.now();
        this.slideStartTime = 0;
        this.isPlaying = true;
        this.pausedTime = null;
        this.videosPlayingBeforePause = new Set();
        this.lastDisplayedTime = -1; // For debouncing time display updates
        this.wasPlayingBeforeVisibilityHidden = false;
        this.autoPausedForVisibility = false;
        this.isContextLost = false;
        this.lastCrossfadeProgress = 0;

        // Control values
        this.controls = {
            // Fluted glass
            freq: FlutedGlassSlideshow.DEFAULT_DESKTOP_FREQ,
            desktopFrequency: FlutedGlassSlideshow.DEFAULT_DESKTOP_FREQ,
            mobileFrequency: FlutedGlassSlideshow.DEFAULT_MOBILE_FREQ,
            amp: 0.0255,
            driftSpeed: 0.543,
            chromaticAberration: 0.04,
            reverseDirection: false,
            desktopFluteAngle: 0.36,
            mobileFluteAngle: -0.11,
            fluteAngle: 0.36,

            // Lighting
            highlight: 0.02,
            shadow: 0.02,
            highlightFocus: 10,
            bevelIntensity: 0.0095,
            bevelWidth: 0.195,

            // Glass texture
            stainScale: 5,
            stainIntensity: 0,
            noiseInfluence: 0,
            colorBleed: 0,

            // Reveal behaviour
            feather: FlutedGlassSlideshow.DEFAULT_FEATHER,
            keepFluted: false,

            // Ken Burns
            zoomMin: 1.08,
            zoomMax: 1.10,

            // Timing (milliseconds)
            flutedDuration: FlutedGlassSlideshow.DEFAULT_FLUTED_DURATION_MS,
            revealDuration: FlutedGlassSlideshow.DEFAULT_REVEAL_DURATION_MS,
            clearDuration: FlutedGlassSlideshow.DEFAULT_CLEAR_DURATION_MS,
            crossfadeDuration: FlutedGlassSlideshow.DEFAULT_CROSSFADE_DURATION_MS,

            // Slide timing (seconds)
            slideDurationSeconds: FlutedGlassSlideshow.DEFAULT_SLIDE_DURATION_SECONDS,

            // Slide management
            transitionType: 0, // 0=wave (only implemented transition type)

            // Appearance
            gradientSize: FlutedGlassSlideshow.DEFAULT_DESKTOP_GRADIENT_SIZE,
            desktopGradientSize: FlutedGlassSlideshow.DEFAULT_DESKTOP_GRADIENT_SIZE,
            mobileGradientSize: FlutedGlassSlideshow.DEFAULT_MOBILE_GRADIENT_SIZE,
            gradientOpacity: FlutedGlassSlideshow.DEFAULT_MOBILE_GRADIENT_OPACITY,
            desktopGradientOpacity: FlutedGlassSlideshow.DEFAULT_DESKTOP_GRADIENT_OPACITY,
            mobileGradientOpacity: FlutedGlassSlideshow.DEFAULT_MOBILE_GRADIENT_OPACITY,
            gradientScaleX: FlutedGlassSlideshow.DEFAULT_DESKTOP_GRADIENT_SCALE_X,
            desktopGradientScaleX: FlutedGlassSlideshow.DEFAULT_DESKTOP_GRADIENT_SCALE_X,
            mobileGradientScaleX: FlutedGlassSlideshow.DEFAULT_MOBILE_GRADIENT_SCALE_X,
            gradientScaleY: FlutedGlassSlideshow.DEFAULT_DESKTOP_GRADIENT_SCALE_Y,
            desktopGradientScaleY: FlutedGlassSlideshow.DEFAULT_DESKTOP_GRADIENT_SCALE_Y,
            mobileGradientScaleY: FlutedGlassSlideshow.DEFAULT_MOBILE_GRADIENT_SCALE_Y,
            gradientEnabled: true,
            gradientColorHex: FlutedGlassSlideshow.DEFAULT_GRADIENT_COLOR_HEX,
            overlayOpacity: FlutedGlassSlideshow.DEFAULT_OVERLAY_OPACITY,
            overlayColorHex: FlutedGlassSlideshow.DEFAULT_OVERLAY_COLOR_HEX,
            overlayBlendMode: FlutedGlassSlideshow.DEFAULT_OVERLAY_BLEND_MODE,
            backgroundColor: { r: 0, g: 0, b: 0 },

            // Debug
            showDebugInfo: true,
            pauseAnimation: false,
            keepFlutingActive: false, // Keep fluting effect active for experimentation
            
            // Playback
            singlePlay: options?.singlePlay ?? false
        };

        if (!this.flutingEnabled) {
            this.applyNoFlutingVisualOverrides();
            this.setGlobalSlideDurationSeconds(this.controls.slideDurationSeconds);
        }

        // Debug tools (lil-gui + status overlay) are opt-in via the hash flag.
        this.debugEnabled = window.location.hash === '#debug-flutes';
        this.controls.showDebugInfo = this.debugEnabled;

        this.isMobileViewport = window.innerWidth <= FlutedGlassSlideshow.MOBILE_BREAKPOINT;
        this.updateFrequencyForViewport();

        // Check for reduced motion preference
        this.prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        this.reducedMotionActive = false;
        this.pendingReducedMotion = false;
        this.wasPlayingBeforeReducedMotion = false;

        // Allow live toggling of the debug flag without a full reload.
        window.addEventListener('hashchange', () => {
            const shouldEnableDebug = window.location.hash === '#debug-flutes';
            if (shouldEnableDebug === this.debugEnabled) {
                return;
            }

            this.debugEnabled = shouldEnableDebug;
            this.controls.showDebugInfo = shouldEnableDebug;

            if (shouldEnableDebug) {
                this.setupControls();
            } else if (this.gui) {
                this.gui.destroy();
                this.gui = null;
                this.desktopFrequencyController = null;
                this.mobileFrequencyController = null;
                this.desktopFluteAngleController = null;
                this.mobileFluteAngleController = null;
                this.desktopGradientSizeController = null;
                this.mobileGradientSizeController = null;
                this.desktopGradientOpacityController = null;
                this.mobileGradientOpacityController = null;
                this.desktopGradientScaleXController = null;
                this.mobileGradientScaleXController = null;
                this.desktopGradientScaleYController = null;
                this.mobileGradientScaleYController = null;
                this.gradientColorController = null;
                this.overlayOpacityController = null;
                this.overlayColorController = null;
                this.overlayBlendModeController = null;
                this.flutedDurationController = null;
                this.revealDurationController = null;
                this.clearDurationController = null;
                this.crossfadeDurationController = null;
                this.slideDurationController = null;
            }

            this.updateStatus();
        });

        this.log('info', 'FlutedGlassSlideshow constructor');

        // GUI instance
        this.gui = null;
        this.desktopFrequencyController = null;
        this.mobileFrequencyController = null;
        this.desktopFluteAngleController = null;
        this.mobileFluteAngleController = null;
        this.desktopGradientSizeController = null;
        this.mobileGradientSizeController = null;
        this.desktopGradientOpacityController = null;
        this.mobileGradientOpacityController = null;
        this.desktopGradientScaleXController = null;
        this.mobileGradientScaleXController = null;
        this.desktopGradientScaleYController = null;
        this.mobileGradientScaleYController = null;
        this.gradientColorController = null;
        this.overlayOpacityController = null;
        this.overlayColorController = null;
        this.overlayBlendModeController = null;
        this.flutedDurationController = null;
        this.revealDurationController = null;
        this.clearDurationController = null;
        this.crossfadeDurationController = null;
        this.slideDurationController = null;
        // Used to hide transient status messages when debug UI is off.
        this.statusTimeout = null;
        this.hasRevealedCanvas = false;
        this.pendingCanvasRevealFrame = null;
        this.initialCanvasTransition = '';

        this.gradientColorVec = [0, 0, 0];
        this.overlayColorVec = [0, 0, 0];
        this.overlayBlendModeValue = this.overlayBlendModeToValue(FlutedGlassSlideshow.DEFAULT_OVERLAY_BLEND_MODE);
        this.setGradientColor(this.controls.gradientColorHex);
        this.setOverlayBlendMode(this.controls.overlayBlendMode);
        this.setOverlayColor(this.controls.overlayColorHex);

        // Hidden container ensures dynamically created videos enter the DOM so Chrome eagerly fetches them.
        this.hiddenMediaContainer = document.createElement('div');
        this.hiddenMediaContainer.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden;opacity:0;pointer-events:none;';
        this.hiddenMediaContainer.setAttribute('aria-hidden', 'true');
        document.body.appendChild(this.hiddenMediaContainer);

        // Ken Burns parameters for each slide
        this.kenBurnsParams = [];

        // Debug helpers
        this.overlayDebugLastLog = -1;
        
        // Individual slide durations derive from the global setting (kept for backward compatibility)
        this.slideDurations = [];
        this.updateTimingSummary();
        
        // Only proceed if WebGL is working
        if (this.gl && this.canvas) {
            this.setupLifecycleHandlers();
            this.init();
            this.setupMediaControls();
            this.updateStatus();
        } else {
            console.error('Failed to initialize WebGL or canvas');
            this.showStatusMessage('WebGL initialization failed');
        }
    }
    
    async init(): Promise<void> {
        this.setupCanvas();
        this.setupShaders();
        this.setupGeometry();
        if (this.debugEnabled) {
            this.setupControls();
        }

        // Bandwidth pre-check (desktop and mobile)
        // Use configured bandwidth test URL or skip bandwidth check if not configured
        const bandwidthTestUrl = (typeof window !== 'undefined' && window.LucidConfig?.bandwidthTestUrl) || '';
        try {
            const isLowBandwidth = bandwidthTestUrl ? await this.checkBandwidth(bandwidthTestUrl) : false;
            if (isLowBandwidth) {
                this.lowBw = true;
                this.log('log', '[Bandwidth] Low bandwidth detected, using posters only');
            }
        } catch (error) {
            // Should never happen, but ensure slideshow always starts
            this.log('warn', '[Bandwidth] Check failed, defaulting to normal mode', error);
        }

        this.loadImages();
    }
    
    setupResponsiveCanvas(): void {
        const isMobile = window.innerWidth <= FlutedGlassSlideshow.MOBILE_BREAKPOINT;
        const isPortrait = window.innerHeight > window.innerWidth;
        
        if (isMobile && isPortrait) {
            // Mobile portrait: use conservative dimensions for Safari
            if (this.isMobileSafari) {
                // Safari has texture size limits - use smaller dimensions
                this.canvas.width = Math.min(FlutedGlassSlideshow.SAFARI_MAX_DIMENSION, window.innerWidth * Math.min(window.devicePixelRatio, 2));
                this.canvas.height = Math.min(FlutedGlassSlideshow.SAFARI_MAX_DIMENSION, window.innerHeight * Math.min(window.devicePixelRatio, 2));
            } else {
                this.canvas.width = Math.min(FlutedGlassSlideshow.DEFAULT_CANVAS_HEIGHT, window.innerWidth * window.devicePixelRatio);
                this.canvas.height = Math.min(FlutedGlassSlideshow.DEFAULT_CANVAS_WIDTH, window.innerHeight * window.devicePixelRatio);
            }
        } else {
            if (this.isMobileSafari) {
                // Even in landscape, keep Safari dimensions reasonable
                this.canvas.width = Math.min(FlutedGlassSlideshow.SAFARI_MAX_DIMENSION, window.innerWidth * Math.min(window.devicePixelRatio, 2));
                this.canvas.height = Math.min(FlutedGlassSlideshow.SAFARI_MAX_DIMENSION, window.innerHeight * Math.min(window.devicePixelRatio, 2));
            } else {
                // Desktop/landscape: use default dimensions
                this.canvas.width = FlutedGlassSlideshow.DEFAULT_CANVAS_WIDTH;
                this.canvas.height = FlutedGlassSlideshow.DEFAULT_CANVAS_HEIGHT;
            }
        }
        
        // Canvas dimensions configured
    }
    
    setupCanvas(): void {
        // Set canvas size responsively
        this.setupResponsiveCanvas();
        
        // Update WebGL viewport to match canvas dimensions
        if (this.gl) {
            this.gl.viewport(0, 0, this.canvas.width, this.canvas.height);
        }
        
        // Handle resize
        window.addEventListener('resize', () => this.handleResize());
        this.handleResize();
    }
    
    handleResize(): void {
        // Update canvas dimensions for responsive design
        this.setupResponsiveCanvas();
        
        // Canvas should fill the entire viewport
        this.canvas.style.width = '100svw';
        this.canvas.style.height = '100svh';
        
        // Update WebGL viewport to match canvas dimensions
        if (this.gl) {
            this.gl.viewport(0, 0, this.canvas.width, this.canvas.height);
        }

        const isMobileNow = window.innerWidth <= FlutedGlassSlideshow.MOBILE_BREAKPOINT;
        if (isMobileNow !== this.isMobileViewport) {
            this.isMobileViewport = isMobileNow;
            this.updateFrequencyForViewport();

            if (this.images && this.images.length > 1) {
                const upcomingIndex = this.nextImageIndex;
                if (upcomingIndex !== this.currentImageIndex) {
                    this.prepareSlideForDisplay(upcomingIndex, { prefetch: true });
                }
            }
        }
    }
    
    setupShaders(): void {
        const vertexShader = createShader(this.gl, this.gl.VERTEX_SHADER, vertexShaderSource);
        const fragmentShader = createShader(this.gl, this.gl.FRAGMENT_SHADER, fragmentShaderSource);
        
        if (!vertexShader || !fragmentShader) {
            console.error('Failed to create shaders');
            return;
        }
        
        this.program = createProgram(this.gl, vertexShader, fragmentShader);
        
        if (!this.program) {
            console.error('Failed to create shader program');
            this.showStatusMessage('Shader compilation failed. Check console for details.');
            return;
        }
        
        // Get attribute and uniform locations
        this.positionLocation = this.gl.getAttribLocation(this.program, 'a_position');
        this.texCoordLocation = this.gl.getAttribLocation(this.program, 'a_texCoord');
        
        this.resolutionLocation = this.gl.getUniformLocation(this.program, 'u_resolution');
        this.imageResolutionLocation = this.gl.getUniformLocation(this.program, 'u_imageResolution');
        this.nextImageResolutionLocation = this.gl.getUniformLocation(this.program, 'u_nextImageResolution');
        
        if (this.positionLocation === -1) {
            console.error('Failed to get a_position attribute location');
        }
        if (this.texCoordLocation === -1) {
            console.error('Failed to get a_texCoord attribute location');
        }
        this.timeLocation = this.gl.getUniformLocation(this.program, 'u_time');
        this.imageLocation = this.gl.getUniformLocation(this.program, 'u_image');
        this.nextImageLocation = this.gl.getUniformLocation(this.program, 'u_nextImage');
        this.ampLocation = this.gl.getUniformLocation(this.program, 'u_amp');
        this.freqLocation = this.gl.getUniformLocation(this.program, 'u_freq');
        this.driftSpeedLocation = this.gl.getUniformLocation(this.program, 'u_driftSpeed');
        this.chromaticAberrationLocation = this.gl.getUniformLocation(this.program, 'u_chromaticAberration');
        this.diagonalDirectionLocation = this.gl.getUniformLocation(this.program, 'u_diagonalDirection');
        this.stainScaleLocation = this.gl.getUniformLocation(this.program, 'u_stainScale');
        this.stainIntensityLocation = this.gl.getUniformLocation(this.program, 'u_stainIntensity');
        this.noiseInfluenceLocation = this.gl.getUniformLocation(this.program, 'u_noiseInfluence');
        this.colorBleedLocation = this.gl.getUniformLocation(this.program, 'u_colorBleed');
        this.highlightLocation = this.gl.getUniformLocation(this.program, 'u_highlight');
        this.shadowLocation = this.gl.getUniformLocation(this.program, 'u_shadow');
        this.highlightFocusLocation = this.gl.getUniformLocation(this.program, 'u_highlightFocus');
        this.bevelIntensityLocation = this.gl.getUniformLocation(this.program, 'u_bevelIntensity');
        this.bevelWidthLocation = this.gl.getUniformLocation(this.program, 'u_bevelWidth');
        this.featherLocation = this.gl.getUniformLocation(this.program, 'u_feather');
        this.revealLocation = this.gl.getUniformLocation(this.program, 'u_reveal');
        this.crossfadeLocation = this.gl.getUniformLocation(this.program, 'u_crossfade');
        this.flutingEnabledLocation = this.gl.getUniformLocation(this.program, 'u_flutingEnabled');
        this.zoomCenterLocation = this.gl.getUniformLocation(this.program, 'u_zoomCenter');
        this.zoomFactorLocation = this.gl.getUniformLocation(this.program, 'u_zoomFactor');
        this.nextZoomCenterLocation = this.gl.getUniformLocation(this.program, 'u_nextZoomCenter');
        this.nextZoomFactorLocation = this.gl.getUniformLocation(this.program, 'u_nextZoomFactor');
        this.fluteAngleLocation = this.gl.getUniformLocation(this.program, 'u_fluteAngle');
        this.gradientRadiusLocation = this.gl.getUniformLocation(this.program, 'u_gradientRadius');
        this.gradientOpacityLocation = this.gl.getUniformLocation(this.program, 'u_gradientOpacity');
        this.gradientColorLocation = this.gl.getUniformLocation(this.program, 'u_gradientColor');
        this.gradientScaleLocation = this.gl.getUniformLocation(this.program, 'u_gradientScale');
        this.gradientEnabledLocation = this.gl.getUniformLocation(this.program, 'u_gradientEnabled');
        this.overlayColorLocation = this.gl.getUniformLocation(this.program, 'u_overlayColor');
        this.overlayOpacityLocation = this.gl.getUniformLocation(this.program, 'u_overlayOpacity');
        this.overlayBlendModeLocation = this.gl.getUniformLocation(this.program, 'u_overlayMode');

        // Uniform locations retrieved
    }
    
    setupGeometry(): void {
        // Create quad vertices
        const positions = new Float32Array([
            -1, -1,
             1, -1,
            -1,  1,
            -1,  1,
             1, -1,
             1,  1
        ]);
        
        const texCoords = new Float32Array([
            0, 1,
            1, 1,
            0, 0,
            0, 0,
            1, 1,
            1, 0
        ]);
        
        // Create position buffer
        this.positionBuffer = this.gl.createBuffer();
        this.gl.bindBuffer(this.gl.ARRAY_BUFFER, this.positionBuffer);
        this.gl.bufferData(this.gl.ARRAY_BUFFER, positions, this.gl.STATIC_DRAW);
        
        // Create texture coordinate buffer
        this.texCoordBuffer = this.gl.createBuffer();
        this.gl.bindBuffer(this.gl.ARRAY_BUFFER, this.texCoordBuffer);
        this.gl.bufferData(this.gl.ARRAY_BUFFER, texCoords, this.gl.STATIC_DRAW);
    }

    setupLifecycleHandlers(): void {
        document.addEventListener('visibilitychange', () => this.handleVisibilityChange());
        window.addEventListener('pageshow', () => this.handlePageShow());
        window.addEventListener('pagehide', () => this.handlePageHide());
        window.addEventListener('focus', () => this.handleWindowFocus());

        if (this.canvas) {
            this.canvas.addEventListener('webglcontextlost', (event) => this.handleContextLost(event), false);
            this.canvas.addEventListener('webglcontextrestored', () => this.handleContextRestored(), false);
        }
    }

    handleVisibilityChange(): void {
        if (typeof document === 'undefined') {
            return;
        }

        if (document.hidden) {
            this.pauseAnimationForBackground();
        } else {
            this.resumeAfterVisibilityReturn();
        }
    }

    handlePageHide(): void {
        this.pauseAnimationForBackground();
    }

    handlePageShow(): void {
        this.resumeAfterVisibilityReturn();
    }

    handleWindowFocus(): void {
        if (typeof document !== 'undefined' && document.hidden) {
            return;
        }
        this.refreshVideoTextures();
        this.forceVideoTextureUpload();
    }

    handleContextLost(event: Event): void {
        if (event && typeof event.preventDefault === 'function') {
            event.preventDefault();
        }
        this.isContextLost = true;
        this.showStatusMessage('Graphics paused while Safari recovers…');
    }

    handleContextRestored(): void {
        this.isContextLost = false;
        this.rebuildGLResources();
        this.refreshVideoTextures();
        this.forceVideoTextureUpload();
    }

    pauseAnimationForBackground(): void {
        this.wasPlayingBeforeVisibilityHidden = this.isPlaying;
        this.autoPausedForVisibility = this.isPlaying;

        if (this.isPlaying) {
            this.isPlaying = false;
            this.pausedTime = Date.now();
        }

        this.captureAndPauseVideos();
    }

    resumeAfterVisibilityReturn(): void {
        this.refreshVideoTextures();
        this.forceVideoTextureUpload();

        if (this.autoPausedForVisibility) {
            this.resumeAnimationFromBackground();
        }
    }

    resumeAnimationFromBackground(): void {
        if (!this.autoPausedForVisibility) {
            return;
        }

        const now = Date.now();
        if (this.pausedTime) {
            const pausedDuration = now - this.pausedTime;
            this.startTime += pausedDuration;
            this.slideStartTime += pausedDuration;
        }

        this.pausedTime = null;
        this.isPlaying = true;
        this.autoPausedForVisibility = false;
        this.wasPlayingBeforeVisibilityHidden = false;

        this.resumeVideosFromPause();
        this.forceVideoTextureUpload();
    }

    refreshVideoTextures(): void {
        if (!this.images || this.images.length === 0) {
            return;
        }

        this.images.forEach(media => {
            if (!media || media.slideType !== 'video') {
                return;
            }

            const video = media.currentVideoAsset && media.currentVideoAsset.img;
            if (!video || !this.isVideoElement(video)) {
                return;
            }

            if (video.readyState === 0) {
                this.log('log', `[VideoRefresh] Reloading ${media.src || 'unknown'} (readyState=0)`);
                try {
                    video.load();
                } catch (error) {
                    console.warn('Failed to reload video element after background:', error);
                }
            }

            if (video.paused && this.wasPlayingBeforeVisibilityHidden) {
                this.safePlayVideo(video, media);
            }
        });
    }

    forceVideoTextureUpload(): void {
        if (!this.gl || this.isContextLost || !this.images || this.images.length === 0) {
            return;
        }

        this.images.forEach(media => {
            if (!media || media.slideType !== 'video') {
                return;
            }

            const videoAsset = media.currentVideoAsset;
            if (!videoAsset || !videoAsset.texture || !videoAsset.img) {
                return;
            }

            try {
                this.gl.bindTexture(this.gl.TEXTURE_2D, videoAsset.texture);
                this.gl.texImage2D(this.gl.TEXTURE_2D, 0, this.gl.RGBA, this.gl.RGBA, this.gl.UNSIGNED_BYTE, videoAsset.img);
            } catch (error) {
                console.warn('Immediate video texture upload failed:', error);
            }
        });
    }

    rebuildGLResources(): void {
        if (!this.gl) {
            return;
        }

        this.setupShaders();
        this.setupGeometry();

        if (!this.images || this.images.length === 0) {
            return;
        }

        this.images = this.images.map(media => {
            if (!media) {
                return media;
            }

            if (media.slideType === 'video') {
                const updatedMedia = { ...media };

                const activeVideo = media.currentVideoAsset;
                if (activeVideo && activeVideo.img && this.isVideoElement(activeVideo.img)) {
                    updatedMedia.currentVideoAsset = {
                        ...activeVideo,
                        texture: this.createVideoTexture(activeVideo.img)
                    };
                    if (updatedMedia.activeAssetKey === 'video') {
                        updatedMedia.texture = updatedMedia.currentVideoAsset.texture;
                    }
                }

                if (media.currentPosterAsset && media.currentPosterAsset.img) {
                    updatedMedia.currentPosterAsset = {
                        ...media.currentPosterAsset,
                        texture: this.createTexture(media.currentPosterAsset.img)
                    };
                    if (updatedMedia.activeAssetKey === 'poster') {
                        updatedMedia.texture = updatedMedia.currentPosterAsset.texture;
                    }
                }

                if (media.variants) {
                    updatedMedia.variants = Object.fromEntries(
                        Object.entries(media.variants).map(([key, variantData]) => {
                            if (!variantData) {
                                return [key, variantData];
                            }

                            const updatedVariant = { ...variantData };

                            if (variantData.video && variantData.video.img && this.isVideoElement(variantData.video.img)) {
                                updatedVariant.video = {
                                    ...variantData.video,
                                    texture: this.createVideoTexture(variantData.video.img)
                                };
                            }

                            if (variantData.poster && variantData.poster.img) {
                                updatedVariant.poster = {
                                    ...variantData.poster,
                                    texture: this.createTexture(variantData.poster.img)
                                };
                            }

                            return [key, updatedVariant];
                        })
                    );
                }

                return updatedMedia;
            }

            const updatedImageMedia = { ...media };
            const texture = this.createTexture(media.img);
            updatedImageMedia.texture = texture;

            if (media.variants) {
                updatedImageMedia.variants = Object.fromEntries(
                    Object.entries(media.variants).map(([key, variantData]) => {
                        if (!variantData) {
                            return [key, variantData];
                        }

                        const updatedVariant = { ...variantData };
                        if (variantData.image && variantData.image.img) {
                            updatedVariant.image = {
                                ...variantData.image,
                                texture: this.createTexture(variantData.image.img)
                            };
                        }
                        return [key, updatedVariant];
                    })
                );
            }

            return updatedImageMedia;
        });

        this.gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    }

    setupMediaControls(): void {
        this.mediaControlsContainer = this.mediaControlsContainer || this.scopedQuery('.flute-media-controls') as HTMLElement | null;
        this.playPauseButton = this.scopedQuery('.flute-play-pause-button') as HTMLElement | null;
        this.playIcon = this.scopedQuery('.flute-play-icon') as HTMLElement | null;
        this.pauseIcon = this.scopedQuery('.flute-pause-icon') as HTMLElement | null;
        this.progressRing = this.scopedQuery('.flute-progress-ring-progress') as SVGCircleElement | null;
        this.timeDisplay = this.scopedQuery('.flute-time-display') as HTMLElement | null;
        
        this.updateMediaControlsVisibility();
        
        if (this.playPauseButton) {
            this.playPauseButton.addEventListener('click', () => {
                this.togglePlayPause();
            });
        }
        
        this.updatePlayPauseButton();
    }
    
    togglePlayPause(): void {
        const now = Date.now();

        if (this.isPlaying) {
            // Capture state and pause
            this.isPlaying = false;
            this.pausedTime = now;
            this.captureAndPauseVideos();
        } else {
            // Resume timeline from stored snapshot
            const pausedDuration = this.pausedTime ? now - this.pausedTime : 0;
            this.startTime += pausedDuration;
            this.slideStartTime += pausedDuration;

            this.pausedTime = null;
            this.isPlaying = true;

            this.resumeVideosFromPause();

            // If a crossfade was active, make sure the incoming slide continues
            const { slideElapsed } = this.computeElapsedTimes(now);
            const phaseSnapshot = this.calculateSlidePhase(slideElapsed);
            if (phaseSnapshot && phaseSnapshot.crossfadeProgress > 0) {
                const nextMedia = this.images[this.nextImageIndex];
                if (nextMedia && nextMedia.slideType === 'video') {
                    const nextVideo = nextMedia.currentVideoAsset && nextMedia.currentVideoAsset.img;
                    if (nextVideo && this.isVideoElement(nextVideo) && nextVideo.paused) {
                        this.safePlayVideo(nextVideo, nextMedia);
                    }
                }
            }
        }

        this.updatePlayPauseButton();
    }

    setReducedMotionEnabled(enabled: boolean): void {
        this.pendingReducedMotion = enabled;
        this.prefersReducedMotion = enabled;
        this.updateMediaControlsVisibility();

        if (this.isLoading) {
            return;
        }

        this.applyReducedMotionState();
    }

    private applyReducedMotionState(): void {
        if (this.pendingReducedMotion) {
            if (!this.reducedMotionActive) {
                this.enableReducedMotionMode();
            }
        } else if (this.reducedMotionActive) {
            this.disableReducedMotionMode();
        } else {
            this.prefersReducedMotion = false;
        }
    }

    private enableReducedMotionMode(): void {
        this.reducedMotionActive = true;
        this.pendingReducedMotion = true;
        this.prefersReducedMotion = true;
        this.wasPlayingBeforeReducedMotion = this.isPlaying;

        const now = Date.now();

        this.captureAndPauseVideos();
        this.isPlaying = false;
        this.pausedTime = now;
        this.startTime = now;
        this.slideStartTime = now;
        this.lastCrossfadeProgress = 0;
        this.updateProgress(0);
        this.updatePlayPauseButton();
        this.updateMediaControlsVisibility();

        if (!this.images || this.images.length === 0) {
            return;
        }

        this.currentImageIndex = 0;
        this.nextImageIndex = this.images.length > 1 ? 1 : 0;

        this.images.forEach(slide => {
            if (!slide || slide.slideType !== 'video') {
                return;
            }

            this.pauseSlideVideo(slide);
            if (slide.currentPosterAsset) {
                this.activatePosterForSlide(slide);
            }
        });

        const firstSlide = this.images[0];
        if (firstSlide) {
            this.prepareSlideForDisplay(0, { isCurrent: true, initial: true })
                .then(() => {
                    if (firstSlide.slideType === 'video' && firstSlide.currentPosterAsset) {
                        this.activatePosterForSlide(firstSlide);
                    }
                })
                .catch(error => {
                    this.log('warn', '[ReducedMotion] Failed to prepare first slide', error);
                });

            if (firstSlide.slideType === 'video') {
                this.resetCrossfadeStateForSlide(firstSlide);
            }
        }
    }

    private disableReducedMotionMode(): void {
        this.reducedMotionActive = false;
        this.pendingReducedMotion = false;
        this.prefersReducedMotion = false;

        const shouldResume = this.wasPlayingBeforeReducedMotion;
        this.wasPlayingBeforeReducedMotion = false;

        this.isPlaying = shouldResume;

        this.restartSlideshow();

        const now = Date.now();
        this.pausedTime = shouldResume ? null : now;

        if (!shouldResume) {
            this.captureAndPauseVideos();
        }

        this.lastCrossfadeProgress = 0;
        this.updateProgress(0);
        this.updatePlayPauseButton();
        this.updateMediaControlsVisibility();
    }

    captureAndPauseVideos(): void {
        this.videosPlayingBeforePause.clear();

        if (!this.images || this.images.length === 0) {
            return;
        }

        this.images.forEach((media, index) => {
            if (media && media.slideType === 'video') {
                const video = media.currentVideoAsset && media.currentVideoAsset.img;
                if (video && this.isVideoElement(video) && !video.paused) {
                    this.videosPlayingBeforePause.add(index);
                    try {
                        video.pause();
                    } catch (error) {
                        this.log('warn', '[VideoPause] Unable to pause during capture', error);
                    }
                }
            }
        });
    }

    resumeVideosFromPause(): void {
        if (!this.images || this.images.length === 0) {
            this.videosPlayingBeforePause.clear();
            return;
        }

        this.videosPlayingBeforePause.forEach(index => {
            const media = this.images[index];
            if (media && media.slideType === 'video') {
                const video = media.currentVideoAsset && media.currentVideoAsset.img;
                if (video && this.isVideoElement(video)) {
                    this.safePlayVideo(video, media);
                }
            }
        });

        this.videosPlayingBeforePause.clear();
    }

    computeElapsedTimes(currentTime = Date.now()) {
        let effectiveStart = this.startTime;
        let effectiveSlideStart = this.slideStartTime;

        if (!this.isPlaying && this.pausedTime) {
            const pausedDuration = currentTime - this.pausedTime;
            effectiveStart += pausedDuration;
            effectiveSlideStart += pausedDuration;
        }

        const elapsed = currentTime - effectiveStart;
        const slideElapsed = currentTime - effectiveSlideStart;

        return { elapsed, slideElapsed };
    }

    forceRemapPreview(): void {
        // No-op placeholder for GUI hooks; rendering already reflects uniform changes.
    }

    updateStatus(): void {
        const statusElement = this.scopedQuery('.flute-status');
        if (!statusElement || !this.isHTMLElement(statusElement)) {
            return;
        }

        const showDebugInfo = Boolean(this.controls && this.controls.showDebugInfo);

        if (showDebugInfo) {
            statusElement.style.display = 'block';
        } else {
            statusElement.style.display = 'none';
            statusElement.innerHTML = '';
        }
    }

    // Utility for short-lived user feedback (fallbacks when GUI is hidden).
    showStatusMessage(message: string): void {
        const statusElement = this.scopedQuery('.flute-status');
        if (!statusElement || !this.isHTMLElement(statusElement)) {
            return;
        }

        statusElement.innerHTML = message;
        statusElement.style.display = 'block';

        if (this.statusTimeout) {
            clearTimeout(this.statusTimeout);
        }

        const showDebugInfo = Boolean(this.controls && this.controls.showDebugInfo);

        if (!showDebugInfo) {
            this.statusTimeout = setTimeout(() => {
                if (!this.controls || !this.controls.showDebugInfo) {
                    statusElement.style.display = 'none';
                    statusElement.innerHTML = '';
                }
            }, FlutedGlassSlideshow.STATUS_MESSAGE_TIMEOUT);
        }
    }

    // Serialize the current tuning and copy to the clipboard.
    async copySettingsToClipboard() {
        const payload = {
            controls: { ...this.controls },
            slideDurationSeconds: this.controls.slideDurationSeconds,
            slideDurations: [...this.slideDurations]
        };
        const text = JSON.stringify(payload, null, 2);

        try {
            if (navigator.clipboard && navigator.clipboard.writeText) {
                await navigator.clipboard.writeText(text);
                this.showStatusMessage('Settings copied to clipboard.');
                return;
            }
        } catch (error) {
            console.warn('Clipboard write failed, falling back to execCommand.', error);
        }

        try {
            const textarea = document.createElement('textarea');
            textarea.value = text;
            textarea.setAttribute('readonly', '');
            textarea.style.position = 'absolute';
            textarea.style.left = '-9999px';
            document.body.appendChild(textarea);
            textarea.select();
            const successful = document.execCommand('copy');
            document.body.removeChild(textarea);

            if (successful) {
                this.showStatusMessage('Settings copied to clipboard.');
                return;
            }
        } catch (error) {
            console.warn('Fallback clipboard copy failed.', error);
        }

        this.showStatusMessage('Unable to copy settings to clipboard.');
    }

    // Pull JSON settings from the clipboard (or prompt) and apply.
    async pasteSettingsFromClipboard() {
        let text = null;

        if (navigator.clipboard && navigator.clipboard.readText) {
            try {
                text = await navigator.clipboard.readText();
            } catch (error) {
                console.warn('Clipboard read failed, falling back to prompt.', error);
            }
        }

        if (!text) {
            text = window.prompt('Paste settings JSON');
        }

        if (!text) {
            this.showStatusMessage('Paste cancelled.');
            return;
        }

        let data;
        try {
            data = JSON.parse(text);
        } catch (error) {
            console.warn('Failed to parse settings JSON.', error);
            this.showStatusMessage('Invalid settings JSON.');
            return;
        }

        this.applySettingsFromObject(data);
        this.showStatusMessage('Settings applied from clipboard.');
    }

    private applyNoFlutingVisualOverrides(): void {
        if (this.flutingEnabled) {
            return;
        }

        this.controls.amp = 0;
        this.controls.driftSpeed = 0;
        this.controls.chromaticAberration = 0;
        this.controls.stainIntensity = 0;
        this.controls.noiseInfluence = 0;
        this.controls.colorBleed = 0;
        this.controls.highlight = 0;
        this.controls.shadow = 0;
        this.controls.highlightFocus = 0;
        this.controls.bevelIntensity = 0;
        this.controls.bevelWidth = 0;
        this.controls.feather = 0;
        this.controls.keepFluted = false;
        this.controls.keepFlutingActive = false;
    }

    // Apply a JSON blob of control values back onto the slideshow.
    applySettingsFromObject(data: any): void {
        if (data && data.controls && typeof data.controls === 'object') {
            Object.keys(data.controls).forEach(key => {
                if (Object.prototype.hasOwnProperty.call(this.controls, key)) {
                    this.controls[key] = data.controls[key];
                }
            });

            this.controls.crossfadeDuration = Math.max(0, this.controls.crossfadeDuration || 0);
        }

        this.applyNoFlutingVisualOverrides();

        if (data && data.controls && typeof data.controls === 'object') {
            const hasDesktop = Object.prototype.hasOwnProperty.call(data.controls, 'desktopFrequency');
            const hasMobile = Object.prototype.hasOwnProperty.call(data.controls, 'mobileFrequency');

            if (!hasDesktop && !hasMobile && typeof data.controls.freq === 'number') {
                this.controls.desktopFrequency = data.controls.freq;
                this.controls.mobileFrequency = data.controls.freq;
            }
        }

        this.updateFrequencyForViewport();
        this.setGradientColor(this.controls.gradientColorHex);
        this.setOverlayBlendMode(this.controls.overlayBlendMode);
        this.setOverlayColor(this.controls.overlayColorHex);

        let incomingSlideDuration = this.controls.slideDurationSeconds;
        if (data && typeof data.slideDurationSeconds === 'number') {
            incomingSlideDuration = data.slideDurationSeconds;
        } else if (data && Array.isArray(data.slideDurations) && data.slideDurations.length > 0) {
            incomingSlideDuration = data.slideDurations[0];
        }

        const hasPhaseDurations = Boolean(
            data &&
            data.controls &&
            typeof data.controls === 'object' &&
            (
                Object.prototype.hasOwnProperty.call(data.controls, 'flutedDuration') ||
                Object.prototype.hasOwnProperty.call(data.controls, 'revealDuration') ||
                Object.prototype.hasOwnProperty.call(data.controls, 'clearDuration') ||
                Object.prototype.hasOwnProperty.call(data.controls, 'crossfadeDuration')
            )
        );

        if (!this.flutingEnabled) {
            this.setGlobalSlideDurationSeconds(incomingSlideDuration);
        } else if (!hasPhaseDurations) {
            this.setGlobalSlideDurationSeconds(incomingSlideDuration);
        }
        this.updateTimingSummary();

        this.generateKenBurnsParams();
        this.updateBackgroundColor(this.controls.backgroundColor);

        if (this.gui) {
            this.gui.controllersRecursive().forEach(controller => controller.updateDisplay());
        }

        this.updateStatus();
    }

    setGlobalSlideDurationSeconds(value: number): void {
        const min = FlutedGlassSlideshow.MIN_SLIDE_DURATION_SECONDS;
        const max = FlutedGlassSlideshow.MAX_SLIDE_DURATION_SECONDS;
        const numericValue = Number(value);
        const boundedValue = Number.isFinite(numericValue)
            ? Math.min(Math.max(numericValue, min), max)
            : this.controls.slideDurationSeconds;

        const targetTotalMs = Math.max(boundedValue * 1000, 0);
        if (!this.flutingEnabled) {
            this.controls.flutedDuration = 0;
            this.controls.revealDuration = 0;
            this.controls.crossfadeDuration = 0;
            this.controls.clearDuration = targetTotalMs;
            this.controls.slideDurationSeconds = boundedValue;
            this.updateTimingSummary();
            this.refreshTimingControllerDisplays();
            return;
        }

        const currentTotalMs = Math.max(this.controls.flutedDuration, 0)
            + Math.max(this.controls.revealDuration, 0)
            + Math.max(this.controls.clearDuration, 0)
            + Math.max(this.controls.crossfadeDuration, 0);

        if (currentTotalMs > 0) {
            const scale = targetTotalMs / currentTotalMs;
            this.controls.flutedDuration = Math.max(this.controls.flutedDuration * scale, 0);
            this.controls.revealDuration = Math.max(this.controls.revealDuration * scale, 0);
            this.controls.clearDuration = Math.max(this.controls.clearDuration * scale, 0);
            this.controls.crossfadeDuration = Math.max(this.controls.crossfadeDuration * scale, 0);
        } else {
            this.controls.flutedDuration = targetTotalMs;
            this.controls.revealDuration = 0;
            this.controls.clearDuration = 0;
            this.controls.crossfadeDuration = 0;
        }

        this.controls.slideDurationSeconds = boundedValue;
        this.updateTimingSummary();
        this.refreshTimingControllerDisplays();
    }

    syncSlideDurationsWithGlobal(durationSeconds?: number): void {
        const slideCount = Array.isArray(this.images) ? this.images.length : 0;
        const duration = durationSeconds ?? this.controls.slideDurationSeconds;
        this.slideDurations = new Array(slideCount).fill(duration);
    }

    updateTimingSummary(): void {
        const totalMs = Math.max(this.controls.flutedDuration, 0)
            + Math.max(this.controls.revealDuration, 0)
            + Math.max(this.controls.clearDuration, 0)
            + Math.max(this.controls.crossfadeDuration, 0);
        const totalSeconds = totalMs / 1000;
        const roundedSeconds = Math.round(totalSeconds * 1000) / 1000;

        this.controls.slideDurationSeconds = roundedSeconds;
        this.syncSlideDurationsWithGlobal(roundedSeconds);

        if (this.slideDurationController) {
            this.slideDurationController.updateDisplay();
        }
    }

    refreshTimingControllerDisplays(): void {
        const controllers = [
            this.flutedDurationController,
            this.revealDurationController,
            this.clearDurationController,
            this.crossfadeDurationController
        ];
        controllers.forEach(controller => {
            if (controller) {
                controller.updateDisplay();
            }
        });
    }

    updateFrequencyForViewport(): void {
        const targetFrequency = this.isMobileViewport
            ? this.controls.mobileFrequency
            : this.controls.desktopFrequency;

        this.controls.freq = targetFrequency;

        const targetFluteAngle = this.isMobileViewport
            ? this.controls.mobileFluteAngle
            : this.controls.desktopFluteAngle;

        this.controls.fluteAngle = targetFluteAngle;

        this.updateGradientForViewport();

        if (this.gui) {
            if (this.desktopFrequencyController) {
                this.desktopFrequencyController.updateDisplay();
            }
            if (this.mobileFrequencyController) {
                this.mobileFrequencyController.updateDisplay();
            }
            if (this.desktopFluteAngleController) {
                this.desktopFluteAngleController.updateDisplay();
            }
            if (this.mobileFluteAngleController) {
                this.mobileFluteAngleController.updateDisplay();
            }
        }
    }

    updateGradientForViewport(): void {
        const targetSize = this.isMobileViewport
            ? this.controls.mobileGradientSize
            : this.controls.desktopGradientSize;

        const targetOpacity = this.isMobileViewport
            ? this.controls.mobileGradientOpacity
            : this.controls.desktopGradientOpacity;

        const targetScaleX = this.isMobileViewport
            ? this.controls.mobileGradientScaleX
            : this.controls.desktopGradientScaleX;

        const targetScaleY = this.isMobileViewport
            ? this.controls.mobileGradientScaleY
            : this.controls.desktopGradientScaleY;

        this.controls.gradientSize = targetSize;
        this.controls.gradientOpacity = targetOpacity;
        this.controls.gradientScaleX = targetScaleX;
        this.controls.gradientScaleY = targetScaleY;

        if (this.gui) {
            if (this.desktopGradientSizeController) {
                this.desktopGradientSizeController.updateDisplay();
            }
            if (this.mobileGradientSizeController) {
                this.mobileGradientSizeController.updateDisplay();
            }
            if (this.desktopGradientOpacityController) {
                this.desktopGradientOpacityController.updateDisplay();
            }
            if (this.mobileGradientOpacityController) {
                this.mobileGradientOpacityController.updateDisplay();
            }
            if (this.desktopGradientScaleXController) {
                this.desktopGradientScaleXController.updateDisplay();
            }
            if (this.mobileGradientScaleXController) {
                this.mobileGradientScaleXController.updateDisplay();
            }
            if (this.desktopGradientScaleYController) {
                this.desktopGradientScaleYController.updateDisplay();
            }
            if (this.mobileGradientScaleYController) {
                this.mobileGradientScaleYController.updateDisplay();
            }
        }
    }

    normalizeHexColor(value: string, fallback: string = FlutedGlassSlideshow.DEFAULT_GRADIENT_COLOR_HEX): string {
        if (typeof value !== 'string') {
            return fallback;
        }

        let hex = value.trim();
        if (!hex) {
            return fallback;
        }

        if (hex[0] === '#') {
            hex = hex.slice(1);
        }

        if (hex.length === 3) {
            hex = hex.split('').map(char => char + char).join('');
        }

        if (!/^[0-9a-fA-F]{6}$/.test(hex)) {
            return fallback;
        }

        return `#${hex.toUpperCase()}`;
    }

    hexToVec3(hex: string): number[] {
        if (typeof hex !== 'string' || hex.length !== 7) {
            return [0, 0, 0];
        }

        const r = parseInt(hex.slice(1, 3), 16);
        const g = parseInt(hex.slice(3, 5), 16);
        const b = parseInt(hex.slice(5, 7), 16);

        if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) {
            return [0, 0, 0];
        }

        return [r / 255, g / 255, b / 255];
    }

    setGradientColor(value: string): void {
        const normalized = this.normalizeHexColor(value);
        this.controls.gradientColorHex = normalized;
        this.gradientColorVec = this.hexToVec3(normalized);

        if (this.gradientColorController) {
            this.gradientColorController.updateDisplay();
        }
    }

    setOverlayColor(value: string): void {
        const normalized = this.normalizeHexColor(value, FlutedGlassSlideshow.DEFAULT_OVERLAY_COLOR_HEX);
        this.controls.overlayColorHex = normalized;
        this.overlayColorVec = this.hexToVec3(normalized);

        if (this.overlayColorController) {
            this.overlayColorController.updateDisplay();
        }
    }

    normalizeOverlayBlendMode(value: string): OverlayBlendMode {
        const mode = typeof value === 'string' ? value.toLowerCase() : '';
        if (mode === 'normal' || mode === 'darken' || mode === 'multiply') {
            return mode;
        }
        return FlutedGlassSlideshow.DEFAULT_OVERLAY_BLEND_MODE;
    }

    overlayBlendModeToValue(mode: OverlayBlendMode): number {
        switch (mode) {
            case 'normal':
                return 0.0;
            case 'darken':
                return 1.0;
            case 'multiply':
                return 2.0;
            default:
                return 1.0;
        }
    }

    setOverlayBlendMode(value: string): void {
        const normalized = this.normalizeOverlayBlendMode(value);
        this.controls.overlayBlendMode = normalized;
        this.overlayBlendModeValue = this.overlayBlendModeToValue(normalized);

        if (this.overlayBlendModeController) {
            this.overlayBlendModeController.updateDisplay();
        }
    }
    
    updatePlayPauseButton(): void {
        // Skip updating if singlePlay is enabled (button is hidden)
        if (this.controls.singlePlay) {
            return;
        }
        
        if (!this.playIcon || !this.pauseIcon) {
            return;
        }

        if (this.isPlaying) {
            this.playIcon.style.display = 'none';
            this.pauseIcon.style.display = 'block';
        } else {
            this.playIcon.style.display = 'block';
            this.pauseIcon.style.display = 'none';
        }
    }
    
    updateMediaControlsVisibility(): void {
        if (!this.mediaControlsContainer) {
            this.mediaControlsContainer = this.scopedQuery('.flute-media-controls') as HTMLElement | null;
        }

        const container = this.mediaControlsContainer;
        if (!container) {
            return;
        }

        const shouldHide = this.controls.singlePlay || this.reducedMotionActive || this.pendingReducedMotion;
        container.style.display = shouldHide ? 'none' : '';
    }
    
    updateDebugDisplay(slideElapsed: number, phase: PhaseInfo): void {
        // Determine current phase
        let currentPhase = '';
        let phaseProgress = 0;
        let phaseTimeRemaining = 0;
        
        const flutedDuration = this.controls.flutedDuration;
        const revealDuration = this.controls.revealDuration;
        const clearDuration = this.controls.clearDuration;
        const crossfadeDuration = this.controls.crossfadeDuration;

        const flutedPhaseEnd = flutedDuration;
        const revealPhaseEnd = flutedPhaseEnd + revealDuration;
        const clearPhaseEnd = revealPhaseEnd + clearDuration;
        const crossfadePhaseEnd = clearPhaseEnd + crossfadeDuration;

        if (slideElapsed < flutedPhaseEnd) {
            currentPhase = 'FLUTED';
            phaseProgress = flutedDuration ? slideElapsed / flutedDuration : 1.0;
            phaseTimeRemaining = Math.max(flutedDuration - slideElapsed, 0);
        }
        else if (slideElapsed < revealPhaseEnd) {
            currentPhase = 'REVEAL';
            const revealElapsed = slideElapsed - flutedPhaseEnd;
            phaseProgress = revealDuration ? revealElapsed / revealDuration : 1.0;
            phaseTimeRemaining = Math.max(revealDuration - revealElapsed, 0);
        }
        else if (slideElapsed < clearPhaseEnd) {
            currentPhase = 'CLEAR';
            const clearElapsed = slideElapsed - revealPhaseEnd;
            phaseProgress = clearDuration ? clearElapsed / clearDuration : 1.0;
            phaseTimeRemaining = Math.max(clearDuration - clearElapsed, 0);
        }
        else if (crossfadeDuration > 0 && slideElapsed < crossfadePhaseEnd) {
            currentPhase = 'CROSSFADE';
            const crossfadeElapsed = slideElapsed - clearPhaseEnd;
            phaseProgress = crossfadeDuration ? crossfadeElapsed / crossfadeDuration : 1.0;
            phaseTimeRemaining = Math.max(crossfadeDuration - crossfadeElapsed, 0);
        }
        else {
            currentPhase = 'COMPLETE';
            phaseProgress = 1.0;
            phaseTimeRemaining = 0;
        }

        // Update debug display
        const currentSlide = this.images && this.images[this.currentImageIndex];
        let assetInfoHtml = '';

        if (currentSlide) {
            const slideLabel = currentSlide.id || `slide-${this.currentImageIndex + 1}`;
            const variantLabel = currentSlide.activeVariant || 'desktop';

            if (currentSlide.slideType === 'video') {
                const videoSrc = currentSlide.currentVideoAsset?.src || '—';
                const posterSrc = currentSlide.currentPosterAsset?.src || '—';
                const loadState = currentSlide.videoLoadState || 'unknown';

                assetInfoHtml = `
                    <div style="margin-top:6px;"><strong>Slide:</strong> ${slideLabel} (video)</div>
                    <div><strong>Variant:</strong> ${variantLabel}</div>
                    <div><strong>Video:</strong> ${videoSrc}</div>
                    <div><strong>Poster:</strong> ${posterSrc}</div>
                    <div><strong>Video State:</strong> ${loadState}</div>
                `;
            } else {
                const imageSrc = currentSlide.variants?.[variantLabel]?.image?.src
                    || currentSlide.variants?.desktop?.image?.src
                    || currentSlide.src
                    || '—';

                assetInfoHtml = `
                    <div style="margin-top:6px;"><strong>Slide:</strong> ${slideLabel} (image)</div>
                    <div><strong>Variant:</strong> ${variantLabel}</div>
                    <div><strong>Image:</strong> ${imageSrc}</div>
                `;
            }
        }

        const debugHtml = `
            <div style="font-family: monospace; font-size: 11px; line-height: 1.3;">
                <div><strong>Phase:</strong> ${currentPhase}</div>
                <div><strong>Progress:</strong> ${(phaseProgress * 100).toFixed(1)}%</div>
                <div><strong>Remaining:</strong> ${(phaseTimeRemaining / 1000).toFixed(2)}s</div>
                <div><strong>Slide Time:</strong> ${(slideElapsed / 1000).toFixed(2)}s</div>
                <div><strong>Reveal:</strong> ${(phase.revealProgress * 100).toFixed(1)}%</div>
                <div><strong>Crossfade:</strong> ${(phase.crossfadeProgress * 100).toFixed(1)}%</div>
                <div><strong>Ken Burns:</strong> ${(phase.kenBurnsProgress * 100).toFixed(1)}%</div>
                ${assetInfoHtml}
            </div>
        `;
        
        const statusElement = this.scopedQuery('.flute-status');
        if (statusElement && this.controls.showDebugInfo) {
            statusElement.innerHTML = debugHtml;
        }
    }
    
    updateProgress(slideElapsed: number): void {
        // Skip updating if singlePlay is enabled (progress ring is hidden)
        if (this.controls.singlePlay) {
            return;
        }
        
        if (slideElapsed === undefined) {
            ({ slideElapsed } = this.computeElapsedTimes());
        }

        if (!this.progressRing) {
            return;
        }
        const totalDuration = this.controls.flutedDuration + this.controls.revealDuration + this.controls.clearDuration + this.controls.crossfadeDuration;
        
        const progress = Math.min(Math.max(slideElapsed / totalDuration, 0), 1.0);
        
        // Calculate fade opacity for progress ring
        let progressOpacity = 1.0;
        const fadeOutStart = FlutedGlassSlideshow.PROGRESS_FADE_OUT_START; // Start fading out at 92%
        const fadeOutEnd = FlutedGlassSlideshow.PROGRESS_FADE_OUT_END; // Fully invisible by 97%
        const fadeInStart = FlutedGlassSlideshow.PROGRESS_FADE_IN_START; // Start fading in at 5%
        const fadeInEnd = FlutedGlassSlideshow.PROGRESS_FADE_IN_END; // Fully visible by 15%
        
        if (progress >= fadeOutStart && progress <= fadeOutEnd) {
            // Fade out from 92% to 97%
            progressOpacity = 1.0 - ((progress - fadeOutStart) / (fadeOutEnd - fadeOutStart));
        } else if (progress > fadeOutEnd) {
            // Stay invisible after 97%
            progressOpacity = 0.0;
        } else if (progress >= fadeInStart && progress <= fadeInEnd) {
            // Fade in from 5% to 15%
            progressOpacity = (progress - fadeInStart) / (fadeInEnd - fadeInStart);
        } else if (progress < fadeInStart) {
            // Stay invisible until 5%
            progressOpacity = 0.0;
        }
        
        // Update circular progress ring (smooth animation)
        if (this.progressRing) {
            const circumference = 2 * Math.PI * 18; // radius matches SVG circle (18)
            const strokeDasharray = `${progress * circumference} ${circumference}`;
            this.progressRing.style.strokeDasharray = strokeDasharray;
            this.progressRing.style.opacity = String(progressOpacity);
        }
        
        // Update time display (debounced - only when seconds change)
        const clampedSlideElapsed = Math.max(slideElapsed, 0);
        const currentSeconds = Math.floor(clampedSlideElapsed / 1000);
        const totalSeconds = Math.floor(totalDuration / 1000);
        
        this.lastDisplayedTime = currentSeconds;
    }
    
	setupControls(): void {
		if (!this.debugEnabled) {
			return;
		}

		if (this.gui) {
			return;
		}

		this.gui = new lil.GUI({ title: 'Fluted Glass Controls' });

		const isMobile = window.innerWidth <= FlutedGlassSlideshow.MOBILE_BREAKPOINT;
		if (isMobile) {
			this.gui.close();
		}

		const flutedFolder = this.gui.addFolder('Fluted Glass');
		if (!isMobile) {
			flutedFolder.open();
		}
		this.desktopFrequencyController = flutedFolder
			.add(this.controls, 'desktopFrequency', 10, 200, 0.1)
			.name('Desktop Frequency')
			.onChange(() => {
				if (!this.isMobileViewport) {
					this.updateFrequencyForViewport();
				}
			});

		this.mobileFrequencyController = flutedFolder
			.add(this.controls, 'mobileFrequency', 10, 200, 0.1)
			.name('Mobile Frequency')
			.onChange(() => {
				if (this.isMobileViewport) {
					this.updateFrequencyForViewport();
				}
			});
		flutedFolder.add(this.controls, 'amp', 0.0, 0.12, 0.0005).name('Amplitude');
		flutedFolder.add(this.controls, 'driftSpeed', 0.0, 1.0, 0.001).name('Drift Speed');
		flutedFolder.add(this.controls, 'chromaticAberration', 0.0, 1.0, 0.01).name('Chromatic Aberration');
		flutedFolder.add(this.controls, 'reverseDirection').name('Reverse Direction');
		this.desktopFluteAngleController = flutedFolder
			.add(this.controls, 'desktopFluteAngle', -Math.PI, Math.PI, 0.01)
			.name('Desktop Flute Angle (rad)')
			.onChange(value => {
				this.controls.desktopFluteAngle = value;
				if (!this.isMobileViewport) {
					this.controls.fluteAngle = value;
				}
			});

		this.mobileFluteAngleController = flutedFolder
			.add(this.controls, 'mobileFluteAngle', -Math.PI, Math.PI, 0.01)
			.name('Mobile Flute Angle (rad)')
			.onChange(value => {
				this.controls.mobileFluteAngle = value;
				if (this.isMobileViewport) {
					this.controls.fluteAngle = value;
				}
			});

		const lightingFolder = this.gui.addFolder('Lighting');
		if (!isMobile) {
			lightingFolder.open();
		}
		lightingFolder.add(this.controls, 'highlight', 0.0, 1.0, 0.01).name('Highlight');
		lightingFolder.add(this.controls, 'shadow', 0.0, 1.0, 0.01).name('Shadow');
		lightingFolder.add(this.controls, 'highlightFocus', 10, 500, 1).name('Highlight Focus');
		lightingFolder.add(this.controls, 'bevelIntensity', 0.0, 0.1, 0.0005).name('Bevel Intensity');
		lightingFolder.add(this.controls, 'bevelWidth', 0.01, 0.5, 0.001).name('Bevel Width');

		const textureFolder = this.gui.addFolder('Glass Texture');
		if (!isMobile) {
			textureFolder.open();
		}
		textureFolder.add(this.controls, 'stainScale', 5.0, 100.0, 0.5).name('Texture Scale');
		textureFolder.add(this.controls, 'stainIntensity', 0.0, 2.0, 0.01).name('Texture Intensity');
		textureFolder.add(this.controls, 'noiseInfluence', 0.0, 2.0, 0.01).name('Noise Influence');
		textureFolder.add(this.controls, 'colorBleed', 0.0, 0.6, 0.01).name('Color Bleed');

		const revealFolder = this.gui.addFolder('Reveal');
		if (!isMobile) {
			revealFolder.open();
		}
		revealFolder.add(this.controls, 'feather', 0.01, 1.0, 0.01).name('Feather');
		revealFolder.add(this.controls, 'keepFluted').name('Always Fluted');

		const gradientFolder = this.gui.addFolder('Gradient Overlay');
		if (!isMobile) {
			gradientFolder.open();
		}
		gradientFolder.add(this.controls, 'gradientEnabled').name('Enabled');
		this.desktopGradientSizeController = gradientFolder
			.add(this.controls, 'desktopGradientSize', 0.2, 2.0, 0.01)
			.name('Desktop Size')
			.onChange(() => {
				if (!this.isMobileViewport) {
					this.updateGradientForViewport();
				}
			});
		this.mobileGradientSizeController = gradientFolder
			.add(this.controls, 'mobileGradientSize', 0.2, 2.0, 0.01)
			.name('Mobile Size')
			.onChange(() => {
				if (this.isMobileViewport) {
					this.updateGradientForViewport();
				}
			});
		this.desktopGradientOpacityController = gradientFolder
			.add(this.controls, 'desktopGradientOpacity', 0.0, 1.0, 0.01)
			.name('Desktop Opacity')
			.onChange(() => {
				if (!this.isMobileViewport) {
					this.updateGradientForViewport();
				}
			});
		this.mobileGradientOpacityController = gradientFolder
			.add(this.controls, 'mobileGradientOpacity', 0.0, 1.0, 0.01)
			.name('Mobile Opacity')
			.onChange(() => {
				if (this.isMobileViewport) {
					this.updateGradientForViewport();
				}
			});
		this.desktopGradientScaleXController = gradientFolder
			.add(this.controls, 'desktopGradientScaleX', 0.2, 5.0, 0.01)
			.name('Desktop Scale X')
			.onChange(() => {
				if (!this.isMobileViewport) {
					this.updateGradientForViewport();
				}
			});
		this.mobileGradientScaleXController = gradientFolder
			.add(this.controls, 'mobileGradientScaleX', 0.2, 5.0, 0.01)
			.name('Mobile Scale X')
			.onChange(() => {
				if (this.isMobileViewport) {
					this.updateGradientForViewport();
				}
			});
		this.desktopGradientScaleYController = gradientFolder
			.add(this.controls, 'desktopGradientScaleY', 0.2, 5.0, 0.01)
			.name('Desktop Scale Y')
			.onChange(() => {
				if (!this.isMobileViewport) {
					this.updateGradientForViewport();
				}
			});
		this.mobileGradientScaleYController = gradientFolder
			.add(this.controls, 'mobileGradientScaleY', 0.2, 5.0, 0.01)
			.name('Mobile Scale Y')
			.onChange(() => {
				if (this.isMobileViewport) {
					this.updateGradientForViewport();
				}
			});
		this.gradientColorController = gradientFolder
			.addColor(this.controls, 'gradientColorHex')
			.name('Color')
			.onChange(value => {
				this.setGradientColor(value);
			});

		const overlayFolder = this.gui.addFolder('Texture Overlay');
		if (!isMobile) {
			overlayFolder.open();
		}
		this.overlayOpacityController = overlayFolder
			.add(this.controls, 'overlayOpacity', 0.0, 1.0, 0.01)
			.name('Opacity');
		this.overlayColorController = overlayFolder
			.addColor(this.controls, 'overlayColorHex')
			.name('Color')
			.onChange(value => {
				this.setOverlayColor(value);
			});
		this.overlayBlendModeController = overlayFolder
			.add(this.controls, 'overlayBlendMode', ['normal', 'darken', 'multiply'])
			.name('Blend Mode')
			.onChange(value => {
				this.setOverlayBlendMode(String(value));
			});

		const kenBurnsFolder = this.gui.addFolder('Ken Burns');
		if (!isMobile) {
			kenBurnsFolder.open();
		}
		kenBurnsFolder.add(this.controls, 'zoomMin', 1.0, 1.15, 0.01)
			.name('Min Zoom')
			.onChange(() => this.generateKenBurnsParams());
		kenBurnsFolder.add(this.controls, 'zoomMax', 1.08, 1.2, 0.01)
			.name('Max Zoom')
			.onChange(() => this.generateKenBurnsParams());

		const timingFolder = this.gui.addFolder('Timing');
		if (!isMobile) {
			timingFolder.open();
		}
		this.flutedDurationController = timingFolder
			.add(this.controls, 'flutedDuration', 500, 8000, 100)
			.name('Fluted Duration (ms)')
			.onChange(() => {
				this.updateTimingSummary();
			});
		this.revealDurationController = timingFolder
			.add(this.controls, 'revealDuration', 200, 6000, 100)
			.name('Reveal Duration (ms)')
			.onChange(() => {
				this.updateTimingSummary();
			});
		this.clearDurationController = timingFolder
			.add(this.controls, 'clearDuration', 200, 5000, 100)
			.name('Clear Duration (ms)')
			.onChange(() => {
				this.updateTimingSummary();
			});
		this.crossfadeDurationController = timingFolder
			.add(this.controls, 'crossfadeDuration', 0, 4000, 50)
			.name('Overlay Duration (ms)')
			.onChange(() => {
				this.updateTimingSummary();
			});
		this.slideDurationController = timingFolder
			.add(
				this.controls,
				'slideDurationSeconds',
				FlutedGlassSlideshow.MIN_SLIDE_DURATION_SECONDS,
				FlutedGlassSlideshow.MAX_SLIDE_DURATION_SECONDS,
				FlutedGlassSlideshow.SLIDE_DURATION_STEP_SECONDS
			)
			.name('Slide Duration (s)')
			.listen()
			.onChange(value => this.setGlobalSlideDurationSeconds(value));

		const debugFolder = this.gui.addFolder('Debug');
		if (!isMobile) {
			debugFolder.open();
		}
		debugFolder.add(this.controls, 'showDebugInfo')
			.name('Show Debug Info')
			.onChange(() => {
				this.updateStatus();
			});
		debugFolder.add(this.controls, 'pauseAnimation').name('Pause Animation');
		debugFolder.add(this.controls, 'keepFlutingActive').name('Keep Fluting Active');

		const actionsFolder = this.gui.addFolder('Actions');
		if (!isMobile) {
			actionsFolder.open();
		}
		actionsFolder.add(this, 'resetToDefaults').name('Reset to Defaults');
		actionsFolder.add(this, 'nextSlide').name('Next Slide');
		actionsFolder.add(this, 'previousSlide').name('Previous Slide');
		actionsFolder.add(this, 'restartSlideshow').name('Restart Slideshow');
		actionsFolder.add(this, 'copySettingsToClipboard').name('Copy Settings');
		actionsFolder.add(this, 'pasteSettingsFromClipboard').name('Paste Settings');
	}
    
    resetToDefaults(): void {
        this.controls.desktopFrequency = FlutedGlassSlideshow.DEFAULT_DESKTOP_FREQ;
        this.controls.mobileFrequency = FlutedGlassSlideshow.DEFAULT_MOBILE_FREQ;
        this.controls.amp = 0.0255;
        this.controls.driftSpeed = 0.543;
        this.controls.chromaticAberration = 0.04;
        this.controls.reverseDirection = false;
        this.controls.desktopFluteAngle = 0.36;
        this.controls.mobileFluteAngle = -0.11;
        this.controls.highlight = 0.02;
        this.controls.shadow = 0.02;
        this.controls.highlightFocus = 10;
        this.controls.bevelIntensity = 0.0095;
        this.controls.bevelWidth = 0.195;
        this.controls.stainScale = 5;
        this.controls.stainIntensity = 0;
        this.controls.noiseInfluence = 0;
        this.controls.colorBleed = 0;
        this.controls.feather = FlutedGlassSlideshow.DEFAULT_FEATHER;
        this.controls.keepFluted = false;
        this.controls.transitionType = 0;
        this.controls.desktopGradientSize = FlutedGlassSlideshow.DEFAULT_DESKTOP_GRADIENT_SIZE;
        this.controls.mobileGradientSize = FlutedGlassSlideshow.DEFAULT_MOBILE_GRADIENT_SIZE;
        this.controls.desktopGradientOpacity = FlutedGlassSlideshow.DEFAULT_DESKTOP_GRADIENT_OPACITY;
        this.controls.mobileGradientOpacity = FlutedGlassSlideshow.DEFAULT_MOBILE_GRADIENT_OPACITY;
        this.controls.desktopGradientScaleX = FlutedGlassSlideshow.DEFAULT_DESKTOP_GRADIENT_SCALE_X;
        this.controls.mobileGradientScaleX = FlutedGlassSlideshow.DEFAULT_MOBILE_GRADIENT_SCALE_X;
        this.controls.desktopGradientScaleY = FlutedGlassSlideshow.DEFAULT_DESKTOP_GRADIENT_SCALE_Y;
        this.controls.mobileGradientScaleY = FlutedGlassSlideshow.DEFAULT_MOBILE_GRADIENT_SCALE_Y;
        this.controls.gradientColorHex = FlutedGlassSlideshow.DEFAULT_GRADIENT_COLOR_HEX;
        this.controls.overlayOpacity = FlutedGlassSlideshow.DEFAULT_OVERLAY_OPACITY;
        this.controls.overlayColorHex = FlutedGlassSlideshow.DEFAULT_OVERLAY_COLOR_HEX;
        this.controls.overlayBlendMode = FlutedGlassSlideshow.DEFAULT_OVERLAY_BLEND_MODE;
        this.controls.gradientEnabled = true;
        this.controls.zoomMin = 1.08;
        this.controls.zoomMax = 1.10;
        this.controls.flutedDuration = FlutedGlassSlideshow.DEFAULT_FLUTED_DURATION_MS;
        this.controls.revealDuration = FlutedGlassSlideshow.DEFAULT_REVEAL_DURATION_MS;
        this.controls.clearDuration = FlutedGlassSlideshow.DEFAULT_CLEAR_DURATION_MS;
        this.controls.crossfadeDuration = FlutedGlassSlideshow.DEFAULT_CROSSFADE_DURATION_MS;
        this.controls.backgroundColor = { r: 0, g: 0, b: 0 };
        this.controls.showDebugInfo = this.debugEnabled;
        this.controls.pauseAnimation = false;
        this.controls.keepFlutingActive = false;

        this.applyNoFlutingVisualOverrides();

        this.setGlobalSlideDurationSeconds(FlutedGlassSlideshow.DEFAULT_SLIDE_DURATION_SECONDS);

        // Update GUI
        if (this.gui) {
            this.gui.controllersRecursive().forEach(controller => {
                controller.updateDisplay();
            });
        }

        // Regenerate Ken Burns parameters
        this.generateKenBurnsParams();
        this.updateBackgroundColor(this.controls.backgroundColor);
        this.updateFrequencyForViewport();
        this.setGradientColor(this.controls.gradientColorHex);
        this.setOverlayBlendMode(this.controls.overlayBlendMode);
        this.setOverlayColor(this.controls.overlayColorHex);
        this.updateStatus();
    }
    
    
    updateBackgroundColor(color: { r: number; g: number; b: number }): void {
        // Update the background color
        const gl = this.gl;
        if (gl) {
            gl.clearColor(color.r, color.g, color.b, 1.0);
        }
    }
    
    nextSlide(): void {
        this.transitionToNextSlide();
    }
    
    previousSlide(): void {
        const currentSlide = this.images[this.currentImageIndex];
        if (currentSlide) {
            this.clearVideoLifecycle(currentSlide);
            this.pauseSlideVideo(currentSlide);
            if (currentSlide.slideType === 'video' && currentSlide.currentVideoAsset?.img) {
                const videoEl = currentSlide.currentVideoAsset.img;
                if (this.isVideoElement(videoEl)) {
                    videoEl.currentTime = 0;
                }
            }
        }
        
        this.currentImageIndex = (this.currentImageIndex - 1 + this.images.length) % this.images.length;
        this.nextImageIndex = (this.currentImageIndex + 1) % this.images.length;
        this.slideStartTime = Date.now();

        if (this.images.length > 1) {
            this.resetCrossfadeStateForSlide(this.images[this.nextImageIndex]);
        }

        const preparePromise = this.prepareSlideForDisplay(this.currentImageIndex, { isCurrent: true });
        if (this.images.length > 1) {
            this.prepareSlideForDisplay(this.nextImageIndex, { prefetch: true });
        }

        preparePromise.then(() => {
            const newCurrentSlide = this.images[this.currentImageIndex];
            if (newCurrentSlide && newCurrentSlide.slideType === 'video' && newCurrentSlide.currentVideoAsset?.img) {
                const videoEl = newCurrentSlide.currentVideoAsset.img;
                if (this.isVideoElement(videoEl)) {
                    videoEl.currentTime = 0;
                    if (this.isPlaying) {
                        this.safePlayVideo(videoEl, newCurrentSlide);
                    }
                }
            }
        }).catch(error => {
            this.log('warn', '[SlidePrep] Previous slide prepare failed', error);
        });
        
        // Update status (only if not in debug mode)
        this.updateStatus();
    }
    
    restartSlideshow(): void {
        const currentSlide = this.images[this.currentImageIndex];
        if (currentSlide) {
            this.clearVideoLifecycle(currentSlide);
            this.pauseSlideVideo(currentSlide);
            if (currentSlide.slideType === 'video' && currentSlide.currentVideoAsset?.img) {
                const videoEl = currentSlide.currentVideoAsset.img;
                if (this.isVideoElement(videoEl)) {
                    videoEl.currentTime = 0;
                }
            }
        }
        
        this.currentImageIndex = 0;
        this.nextImageIndex = 1;
        this.slideStartTime = Date.now();
        this.startTime = Date.now();

        if (this.images.length > 1) {
            this.resetCrossfadeStateForSlide(this.images[this.nextImageIndex]);
        }

        const preparePromise = this.prepareSlideForDisplay(this.currentImageIndex, { isCurrent: true });
        if (this.images.length > 1) {
            this.prepareSlideForDisplay(this.nextImageIndex, { prefetch: true });
        }

        preparePromise.then(() => {
            const newCurrentSlide = this.images[this.currentImageIndex];
            if (newCurrentSlide && newCurrentSlide.slideType === 'video' && newCurrentSlide.currentVideoAsset?.img) {
                const videoEl = newCurrentSlide.currentVideoAsset.img;
                if (this.isVideoElement(videoEl)) {
                    videoEl.currentTime = 0;
                    if (this.isPlaying) {
                        this.safePlayVideo(videoEl, newCurrentSlide);
                    }
                }
            }
        }).catch(error => {
            this.log('warn', '[SlidePrep] Restart prepare failed', error);
        });
        
        // Update status (only if not in debug mode)
        this.updateStatus();
    }
    
    async loadImages() {
        const manifestSlides = Array.isArray(this.slideManifest?.slides)
            ? this.slideManifest.slides
            : [];

        if (!manifestSlides.length) {
            console.warn('Slide manifest empty, using fallback content.');
            this.createFallbackImages();
            this.isLoading = false;
            this.startAnimation();
            this.updateStatus();
            return;
        }

        try {
            const slideEntries = manifestSlides.map(slideConfig => this.buildSlideEntry(slideConfig));

            this.images = slideEntries;
            this.slides = slideEntries;

            if (slideEntries[0]) {
                await this.ensureVariantReady(slideEntries[0], slideEntries[0].activeVariant, {
                    includeVideo: true,
                    setActive: true
                });
                await this.prepareSlideForDisplay(0, { isCurrent: true, initial: true });
            }

            if (slideEntries[1]) {
                this.ensureVariantReady(slideEntries[1], slideEntries[1].activeVariant, {
                    includeVideo: true,
                    setActive: false
                }).then(() => {
                    this.prepareSlideForDisplay(1, { prefetch: true });
                }).catch(error => {
                    this.log('warn', '[Prefetch] Failed to ready slide variant', error);
                });
            }

            this.updateTimingSummary();
            this.generateKenBurnsParams();

            this.isLoading = false;
            this.startAnimation();
            this.updateStatus();
            this.applyReducedMotionState();
        } catch (error) {
            console.error('Error loading slides from manifest:', error);
            this.createFallbackImages();
            this.isLoading = false;
            this.startAnimation();
            this.updateStatus();
            this.applyReducedMotionState();
        }
    }

    buildSlideEntry(slideConfig: SlideManifestItem): SlideEntry {
        const slideType = slideConfig && slideConfig.type === 'image' ? 'image' : 'video';
        const variantKeys = ['desktop', 'mobile'];
        const variantAssets: Record<string, any> = {};

        for (const variantKey of variantKeys) {
            if (slideType === 'image') {
                const requestedPath = slideConfig?.images?.[variantKey] || null;
                const fallbackPath = slideConfig?.images?.desktop || null;
                const resolvedPath = requestedPath || fallbackPath;

                if (!resolvedPath) {
                    throw new Error(`Slide ${slideConfig.id || 'unknown'} missing image for variant ${variantKey}`);
                }

                variantAssets[variantKey] = {
                    key: variantKey,
                    imagePath: resolvedPath,
                    imageSourceVariant: requestedPath ? variantKey : 'desktop',
                    image: null,
                    imagePromise: null
                };
            } else {
                const explicitPosterPath = slideConfig?.poster?.[variantKey] || null;
                const fallbackPosterPath = slideConfig?.poster?.desktop || slideConfig?.poster?.mobile || null;
                const posterPath = explicitPosterPath || fallbackPosterPath;

                if (!posterPath) {
                    throw new Error(`Slide ${slideConfig.id || 'unknown'} missing poster for variant ${variantKey}`);
                }

                let videoPath = null;
                if (variantKey === 'mobile') {
                    videoPath = slideConfig?.sources?.mobileVideo || slideConfig?.sources?.desktopVideo || null;
                } else {
                    videoPath = slideConfig?.sources?.desktopVideo || slideConfig?.sources?.mobileVideo || null;
                }

                variantAssets[variantKey] = {
                    key: variantKey,
                    posterPath,
                    posterSourceVariant: explicitPosterPath ? variantKey : (fallbackPosterPath ? (fallbackPosterPath === slideConfig?.poster?.mobile ? 'mobile' : 'desktop') : variantKey),
                    poster: null,
                    posterPromise: null,
                    videoPath,
                    videoSourceVariant: slideConfig?.sources?.[variantKey === 'mobile' ? 'mobileVideo' : 'desktopVideo'] ? variantKey : (slideConfig?.sources?.desktopVideo ? 'desktop' : (slideConfig?.sources?.mobileVideo ? 'mobile' : variantKey)),
                    video: null,
                    videoPromise: null
                };
            }
        }

        if (slideType === 'image') {
            if (!variantAssets.mobile) {
                variantAssets.mobile = { ...variantAssets.desktop, key: 'mobile' };
            }
        }

        let activeVariant = this.isMobileViewport ? 'mobile' : 'desktop';
        if (!variantAssets[activeVariant]) {
            activeVariant = 'desktop';
        }

        const slideEntry: SlideEntry = {
            id: slideConfig.id || 'unknown',
            alt: slideConfig.alt || '',
            slideType: slideType as SlideType,
            type: slideType as SlideType,
            img: undefined,
            texture: undefined,
            src: undefined,
            variants: variantAssets as Record<string, VariantData>,
            activeVariant,
            activeAssetKey: slideType === 'video' ? 'poster' : 'image',
            isPosterActive: slideType === 'video',
            currentVideoAsset: null,
            currentPosterAsset: null,
            transitionState: 'ready',
            videoLoadState: slideType === 'video' ? 'poster' : 'ready'
        };

        if (slideType === 'video') {
            slideEntry.crossfadeState = {
                primed: false,
                started: false,
                waitingForPrime: false,
                onPrimeReady: null
            };
            slideEntry.videoLifecycle = {
                posterTimeout: null,
                failTimeout: null,
                pendingRAF: null
            };
        }

        return slideEntry;
    }

    async ensureVariantReady(slideEntry: SlideEntry, variantKey: string, options: any = {}): Promise<void> {
        if (!slideEntry || !slideEntry.variants) {
            return;
        }

        const targetKey = slideEntry.variants[variantKey] ? variantKey : 'desktop';
        const variantData = slideEntry.variants[targetKey];
        if (!variantData) {
            return;
        }

        const { includeVideo = true, setActive = false } = options;
        const shouldIncludeVideo = includeVideo && !this.lowBw;

        if (slideEntry.slideType === 'image') {
            if (variantData.image) {
                if (setActive || slideEntry.activeVariant === targetKey) {
                    this.applyLoadedImageVariant(slideEntry, targetKey);
                }
                return;
            }

            if (variantData.imagePromise) {
                await variantData.imagePromise.then(asset => {
                    if (setActive || slideEntry.activeVariant === targetKey) {
                        this.applyLoadedImageVariant(slideEntry, targetKey);
                    }
                });
                return;
            }

            const imagePath = variantData.imagePath;
            if (!imagePath) {
                return;
            }

            const promise = this.fetchImageAsset(imagePath)
                .then(asset => {
                    const imageAsset: AssetData = {
                        ...asset,
                        variant: targetKey,
                        role: 'image',
                        slideId: slideEntry.id || 'unknown',
                        sourceVariant: variantData.imageSourceVariant || targetKey
                    } as AssetData;
                    variantData.image = imageAsset;
                    variantData.imagePromise = null;

                    if (setActive || slideEntry.activeVariant === targetKey) {
                        this.applyLoadedImageVariant(slideEntry, targetKey);
                    }
                });

            variantData.imagePromise = promise as any;
            await promise;
            return;
        }

        const posterPromise = this.ensureVariantPoster(slideEntry, targetKey, setActive);

        if (shouldIncludeVideo && variantData.videoPath) {
            await this.ensureVariantVideo(slideEntry, targetKey, setActive);
        }

        await posterPromise;
    }

    async ensureVariantPoster(slideEntry: SlideEntry, variantKey: string, setActive: boolean = false): Promise<AssetData | null> {
        const variantData = slideEntry?.variants?.[variantKey];
        if (!variantData) {
            return Promise.resolve(null);
        }

        if (variantData.poster) {
            if (setActive || slideEntry.activeVariant === variantKey) {
                this.updateSlidePoster(slideEntry, variantData.poster, variantKey, setActive);
            }
            return Promise.resolve(variantData.poster);
        }

        if (variantData.posterPromise) {
            return variantData.posterPromise;
        }

        if (!variantData.posterPath) {
            return Promise.resolve(null);
        }

        const promise = this.fetchImageAsset(variantData.posterPath)
            .then(asset => {
                const posterAsset: AssetData = {
                    ...asset,
                    variant: variantKey,
                    role: 'poster',
                    slideId: slideEntry.id || 'unknown',
                    sourceVariant: variantData.posterSourceVariant || variantKey
                } as AssetData;
                variantData.poster = posterAsset;
                variantData.posterPromise = null;

                if (setActive || slideEntry.activeVariant === variantKey) {
                    this.updateSlidePoster(slideEntry, posterAsset, variantKey, setActive);
                }

                return posterAsset;
            })
            .catch(error => {
                variantData.posterPromise = null;
                throw error;
            });

        variantData.posterPromise = promise;
        return promise;
    }

    async ensureVariantVideo(slideEntry: SlideEntry, variantKey: string, setActive: boolean = false): Promise<AssetData | null> {
        const variantData = slideEntry?.variants?.[variantKey];
        if (!variantData) {
            return Promise.resolve(null);
        }

        if (this.lowBw) {
            variantData.video = null;
            variantData.videoPromise = null;
            return Promise.resolve(null);
        }

        if (variantData.video && variantData.video.type === 'video') {
            if (setActive || slideEntry.activeVariant === variantKey) {
                this.applyLoadedVideoVariant(slideEntry, variantKey, variantData.video);
            }
            return Promise.resolve(variantData.video);
        }

        if (variantData.videoPromise) {
            return variantData.videoPromise;
        }

        if (!variantData.videoPath) {
            return Promise.resolve(null);
        }

        const posterAsset = variantData.poster || slideEntry.currentPosterAsset;

        const promise = this.fetchVideoAsset(variantData.videoPath, {
            posterAsset,
            slideId: slideEntry.id,
            variant: variantKey
        })
            .then(asset => {
                if (!asset) {
                    variantData.videoPromise = null;
                    return null;
                }

                if (asset.type === 'video') {
                    const videoAsset: AssetData = {
                        ...asset,
                        variant: variantKey,
                        role: 'video',
                        slideId: slideEntry.id || 'unknown',
                        sourceVariant: variantData.videoSourceVariant || variantKey
                    } as AssetData;
                    variantData.video = videoAsset;
                    variantData.videoPromise = null;
                    this.attachVideoEventHandlers(slideEntry, videoAsset);

                    if (setActive || slideEntry.activeVariant === variantKey) {
                        this.applyLoadedVideoVariant(slideEntry, variantKey, videoAsset);
                    }

                    return videoAsset;
                }

                // Non-video fallback (poster image)
                variantData.videoPromise = null;
                if (!variantData.poster) {
                    variantData.poster = asset;
                }
                if (setActive || slideEntry.activeVariant === variantKey) {
                    this.updateSlidePoster(slideEntry, asset, variantKey, setActive);
                    slideEntry.currentVideoAsset = null;
                    slideEntry.videoLoadState = 'error';
                }
                return asset;
            })
            .catch(error => {
                variantData.videoPromise = null;
                throw error;
            });

        variantData.videoPromise = promise;
        return promise;
    }

    applyLoadedImageVariant(slideEntry: SlideEntry, variantKey: string): void {
        const variantData = slideEntry?.variants?.[variantKey];
        if (!variantData || !variantData.image) {
            return;
        }

        slideEntry.activeVariant = variantKey;
        slideEntry.type = 'image';
        slideEntry.img = variantData.image.img;
        slideEntry.texture = variantData.image.texture;
        slideEntry.src = variantData.image.src;
        slideEntry.activeAssetKey = 'image';
        slideEntry.isPosterActive = false;
    }

    updateSlidePoster(slideEntry: SlideEntry, posterAsset: AssetData, variantKey: string, setActive: boolean = false): void {
        if (!slideEntry || !posterAsset) {
            return;
        }

        if (setActive) {
            slideEntry.activeVariant = variantKey;
        }

        slideEntry.currentPosterAsset = posterAsset;

        if (slideEntry.slideType === 'video' && (slideEntry.isPosterActive || !slideEntry.currentVideoAsset)) {
            slideEntry.type = 'image';
            slideEntry.img = posterAsset.img;
            slideEntry.texture = posterAsset.texture;
            slideEntry.src = posterAsset.src;
            slideEntry.activeAssetKey = 'poster';
            slideEntry.isPosterActive = true;
        }
    }

    applyLoadedVideoVariant(slideEntry: SlideEntry, variantKey: string, videoAsset: AssetData): void {
        if (this.lowBw) {
            return;
        }

        if (!slideEntry || !videoAsset) {
            return;
        }

        slideEntry.activeVariant = variantKey;
        slideEntry.currentVideoAsset = videoAsset;
        slideEntry.type = 'video';
        slideEntry.img = videoAsset.img;
        slideEntry.texture = videoAsset.texture;
        slideEntry.src = videoAsset.src;
        slideEntry.activeAssetKey = 'video';
        slideEntry.isPosterActive = false;
        slideEntry.videoLoadState = 'ready';
    }

    attachVideoEventHandlers(slideEntry: SlideEntry, videoAsset: AssetData): void {
        if (!slideEntry || !videoAsset || !videoAsset.img) {
            return;
        }

        if (videoAsset.__handlersAttached) {
            return;
        }

        const videoEl = videoAsset.img;
        if (!this.isVideoElement(videoEl)) {
            return;
        }

        videoAsset.ready = videoEl.readyState >= 3;

        const onCanPlay = () => {
            videoAsset.ready = true;
            this.handleVideoReadyForSlide(slideEntry, videoAsset);
        };

        const onError = (event) => {
            videoAsset.ready = false;
            this.handleVideoErrorForSlide(slideEntry, videoAsset, event);
        };

        videoEl.addEventListener('canplay', onCanPlay);
        videoEl.addEventListener('error', onError);

        videoAsset.__handlersAttached = true;
        videoAsset.__onCanPlay = onCanPlay;
        videoAsset.__onError = onError;
    }

    clearVideoLifecycle(slideEntry: SlideEntry | null): void {
        if (!slideEntry || !slideEntry.videoLifecycle) {
            return;
        }

        const lifecycle = slideEntry.videoLifecycle;
        if (lifecycle.posterTimeout) {
            clearTimeout(lifecycle.posterTimeout);
            lifecycle.posterTimeout = null;
        }
        if (lifecycle.failTimeout) {
            clearTimeout(lifecycle.failTimeout);
            lifecycle.failTimeout = null;
        }
        if (lifecycle.pendingRAF) {
            cancelAnimationFrame(lifecycle.pendingRAF);
            lifecycle.pendingRAF = null;
        }
    }

    activateVideoForSlide(slideEntry: SlideEntry, options: any = {}): void {
        if (this.lowBw) {
            return;
        }

        if (!slideEntry || slideEntry.slideType !== 'video') {
            return;
        }

        const videoAsset = slideEntry.currentVideoAsset;
        if (!videoAsset || !videoAsset.img) {
            return;
        }

        const videoEl = videoAsset.img;
        if (!this.isVideoElement(videoEl)) {
            return;
        }

        slideEntry.type = 'video';
        slideEntry.img = videoEl;
        slideEntry.texture = videoAsset.texture;
        slideEntry.src = videoAsset.src;
        slideEntry.activeAssetKey = 'video';
        slideEntry.isPosterActive = false;
        slideEntry.videoLoadState = 'ready';

        if (options.ensureTimeZero) {
            videoEl.currentTime = 0;
        }

        if (options.autoplay !== false && this.isPlaying) {
            this.safePlayVideo(videoEl, slideEntry);
        }
    }

    activatePosterForSlide(slideEntry: SlideEntry): void {
        if (!slideEntry || slideEntry.slideType !== 'video') {
            return;
        }

        const posterAsset = slideEntry.currentPosterAsset;
        if (!posterAsset || !posterAsset.img) {
            return;
        }

        slideEntry.type = 'image';
        slideEntry.img = posterAsset.img;
        slideEntry.texture = posterAsset.texture;
        slideEntry.src = posterAsset.src;
        slideEntry.activeAssetKey = 'poster';
        slideEntry.isPosterActive = true;
        slideEntry.videoLoadState = slideEntry.videoLoadState === 'ready'
            ? 'ready'
            : (slideEntry.videoLoadState || 'poster');
    }

    handleVideoReadyForSlide(slideEntry: SlideEntry, videoAsset: AssetData): void {
        if (!slideEntry || slideEntry.slideType !== 'video') {
            return;
        }

        if (this.lowBw) {
            this.teardownVideoAsset(videoAsset);
            if (slideEntry.currentPosterAsset) {
                this.activatePosterForSlide(slideEntry);
            }
            return;
        }

        // Make sure the ready event corresponds to the active video asset
        const activeVariantData = slideEntry.variants?.[slideEntry.activeVariant];
        if (activeVariantData && activeVariantData.video && activeVariantData.video.img !== videoAsset.img) {
            return;
        }

        slideEntry.currentVideoAsset = videoAsset;
        slideEntry.videoLoadState = 'ready';

        this.clearVideoLifecycle(slideEntry);

        if (this.images[this.currentImageIndex] !== slideEntry) {
            return;
        }

        if (slideEntry.activeAssetKey === 'video' && this.isVideoElement(videoAsset.img)) {
            this.safePlayVideo(videoAsset.img, slideEntry);
            return;
        }

        slideEntry.videoLifecycle = slideEntry.videoLifecycle || {};
        slideEntry.videoLifecycle.pendingRAF = requestAnimationFrame(() => {
            this.activateVideoForSlide(slideEntry, { autoplay: true });
        });
    }

    handleVideoErrorForSlide(slideEntry: SlideEntry, videoAsset: AssetData, event: Event | string): void {
        if (!slideEntry || slideEntry.slideType !== 'video') {
            return;
        }

        this.clearVideoLifecycle(slideEntry);
        slideEntry.videoLoadState = 'error';

        if (typeof event === 'object' && event && 'error' in event) {
            const errorEvent = event as any;
            this.log('error', '[VideoError]', errorEvent.error?.message || errorEvent.error, errorEvent.error);
        } else {
            this.log('error', '[VideoError]', 'Unknown video failure for slide', slideEntry.id || 'unknown');
        }

        if (slideEntry.currentPosterAsset) {
            this.activatePosterForSlide(slideEntry);
        }

        this.pauseSlideVideo(slideEntry);
    }

    async prepareVideoSlideForDisplay(slideEntry: SlideEntry, options: any = {}): Promise<void> {
        if (!slideEntry || slideEntry.slideType !== 'video') {
            return;
        }

        if (this.lowBw) {
            if (slideEntry.currentPosterAsset) {
                this.activatePosterForSlide(slideEntry);
            }
            slideEntry.videoLoadState = 'disabled';
            return;
        }

        const { isCurrent = false, initial = false } = options;

        slideEntry.videoLifecycle = slideEntry.videoLifecycle || {
            posterTimeout: null,
            failTimeout: null,
            pendingRAF: null
        };

        this.clearVideoLifecycle(slideEntry);

        const videoAsset = slideEntry.currentVideoAsset;
        if (!videoAsset || !videoAsset.img) {
            slideEntry.videoLoadState = 'missing';
            if (slideEntry.currentPosterAsset) {
                this.activatePosterForSlide(slideEntry);
            }
            return;
        }

        this.attachVideoEventHandlers(slideEntry, videoAsset);

        const video = videoAsset.img;
        if (!this.isVideoElement(video)) {
            return;
        }

        if (video.readyState >= 3) {
            videoAsset.ready = true;
            this.activateVideoForSlide(slideEntry, { autoplay: isCurrent });
            return;
        }

        slideEntry.videoLoadState = 'loading';

        const lifecycle = slideEntry.videoLifecycle;

        if (initial) {
            if (slideEntry.currentPosterAsset) {
                this.activatePosterForSlide(slideEntry);
            }
        } else if (isCurrent && slideEntry.currentPosterAsset) {
            lifecycle.posterTimeout = setTimeout(() => {
                if (slideEntry.videoLoadState !== 'ready') {
                    this.activatePosterForSlide(slideEntry);
                }
            }, FlutedGlassSlideshow.POSTER_ACTIVATION_DELAY_MS);
        }

        if (isCurrent) {
            lifecycle.failTimeout = setTimeout(() => {
                if (slideEntry.videoLoadState === 'ready') {
                    return;
                }
                slideEntry.videoLoadState = 'timeout';
                if (slideEntry.currentPosterAsset) {
                    this.activatePosterForSlide(slideEntry);
                }
                this.pauseSlideVideo(slideEntry);
            }, FlutedGlassSlideshow.VIDEO_FAILSAFE_TIMEOUT_MS);
        }
    }

    applyVariantToSlide(slideEntry: SlideEntry, variantKey: string): void {
        if (!slideEntry || !slideEntry.variants) {
            return;
        }

        this.ensureVariantReady(slideEntry, variantKey, {
            includeVideo: true,
            setActive: true
        }).catch(error => {
            this.log('warn', '[VariantApply] Failed to apply variant', error);
        });
    }

    async prepareSlideForDisplay(index: number, options: PrepareSlideOptions = {}): Promise<void> {
        const slideEntry = this.images && this.images[index];
        if (!slideEntry) {
            return;
        }

        const { isCurrent = false, initial = false, prefetch = false } = options;
        const desiredVariant = this.isMobileViewport ? 'mobile' : 'desktop';
        const shouldApplyVariant = isCurrent || initial || prefetch;

        await this.ensureVariantReady(slideEntry, desiredVariant, {
            includeVideo: true,
            setActive: shouldApplyVariant
        });

        if (slideEntry.slideType === 'video' && !this.lowBw) {
            if (!isCurrent) {
                this.resetCrossfadeStateForSlide(slideEntry);
            }
            await this.prepareVideoSlideForDisplay(slideEntry, { isCurrent, initial });
            if (!isCurrent) {
                this.primeVideoForCrossfade(slideEntry);
            }
        } else if (isCurrent || initial) {
            const variantData = slideEntry.variants?.[slideEntry.activeVariant] || slideEntry.variants?.desktop;
            if (variantData?.image) {
                slideEntry.img = variantData.image.img;
                slideEntry.texture = variantData.image.texture;
                slideEntry.src = variantData.image.src;
            }
            if (slideEntry.slideType === 'video' && slideEntry.currentPosterAsset) {
                slideEntry.img = slideEntry.currentPosterAsset.img;
                slideEntry.texture = slideEntry.currentPosterAsset.texture;
                slideEntry.src = slideEntry.currentPosterAsset.src;
                slideEntry.activeAssetKey = 'poster';
                slideEntry.isPosterActive = true;
            }
        }
    }

    async safePlayVideo(videoElement: HTMLVideoElement, slideEntry: SlideEntry): Promise<void> {
        if (!videoElement) {
            return;
        }

        try {
            const playPromise = videoElement.play();
            if (playPromise && typeof playPromise.catch === 'function') {
                playPromise.catch(err => {
                    this.log('warn', '[VideoPlay] Failed to autoplay slide', slideEntry?.id || 'unknown', err);
                });
            }
        } catch (error) {
            this.log('warn', '[VideoPlay] Exception during autoplay', error);
        }
    }

    pauseSlideVideo(slideEntry: SlideEntry | null): void {
        if (!slideEntry || slideEntry.slideType !== 'video') {
            return;
        }

        const videoAsset = slideEntry.currentVideoAsset;
        const video = videoAsset && videoAsset.img;
        if (!video || !this.isVideoElement(video)) {
            return;
        }

        if (!video.paused) {
            try {
                video.pause();
            } catch (error) {
                this.log('warn', '[VideoPause] Failed to pause slide video', error);
            }
        }
    }

    pauseVideoSilently(video: HTMLVideoElement | null): void {
        if (!video || video.paused) {
            return;
        }

        try {
            video.pause();
        } catch (error) {
            // Ignore pauses that fail while the element is being detached.
        }
    }

    seekVideoSafely(video: HTMLVideoElement, targetTime: number): void {
        if (!video || typeof targetTime !== 'number' || Number.isNaN(targetTime)) {
            return;
        }

        const duration = video.duration;
        let clampedTime = targetTime;

        if (typeof duration === 'number' && !Number.isNaN(duration) && duration !== Infinity) {
            const epsilon = Math.min(0.125, Math.max(duration * 0.001, 0.002));
            clampedTime = Math.max(0, Math.min(targetTime, Math.max(duration - epsilon, 0)));
        } else {
            clampedTime = Math.max(0, targetTime);
        }

        try {
            video.currentTime = clampedTime;
        } catch (error) {
            // Safari can throw while metadata is still loading; ignore and try again later.
        }
    }

    resetCrossfadeStateForSlide(slideEntry: SlideEntry): void {
        if (!slideEntry || slideEntry.slideType !== 'video') {
            return;
        }

        slideEntry.crossfadeState = slideEntry.crossfadeState || {
            primed: false,
            started: false,
            waitingForPrime: false,
            onPrimeReady: null
        };

        const state = slideEntry.crossfadeState;
        if (!this.isCrossfadeState(state)) {
            return;
        }

        const video = slideEntry.currentVideoAsset && slideEntry.currentVideoAsset.img;

        if (state.onPrimeReady && video && this.isVideoElement(video)) {
            video.removeEventListener('loadedmetadata', state.onPrimeReady);
            video.removeEventListener('loadeddata', state.onPrimeReady);
        }

        state.primed = false;
        state.started = false;
        state.waitingForPrime = false;
        state.onPrimeReady = null;
    }

    primeVideoForCrossfade(slideEntry: SlideEntry): void {
        if (!slideEntry || slideEntry.slideType !== 'video') {
            return;
        }

        if (this.lowBw) {
            return;
        }

        const videoAsset = slideEntry.currentVideoAsset;
        const video = videoAsset && videoAsset.img;
        if (!video || !this.isVideoElement(video)) {
            return;
        }

        const state = slideEntry.crossfadeState || (slideEntry.crossfadeState = {
            primed: false,
            started: false,
            waitingForPrime: false,
            onPrimeReady: null
        });

        if (!this.isCrossfadeState(state)) {
            return;
        }

        if (state.primed) {
            return;
        }

        const prime = () => {
            state.waitingForPrime = false;
            if (!state.started) {
                this.pauseVideoSilently(video);
                this.seekVideoSafely(video, 0);
            }
            state.primed = true;

            if (state.onPrimeReady) {
                video.removeEventListener('loadedmetadata', state.onPrimeReady);
                video.removeEventListener('loadeddata', state.onPrimeReady);
                state.onPrimeReady = null;
            }
        };

        if (video.readyState >= 1 && !Number.isNaN(video.duration)) {
            prime();
            return;
        }

        if (state.waitingForPrime) {
            return;
        }

        state.waitingForPrime = true;

        const onPrimeReady = () => {
            prime();
        };

        state.onPrimeReady = onPrimeReady;
        video.addEventListener('loadedmetadata', onPrimeReady, { once: true });
        video.addEventListener('loadeddata', onPrimeReady, { once: true });
    }

    beginCrossfadeForVideo(slideEntry: SlideEntry): void {
        if (!slideEntry || slideEntry.slideType !== 'video') {
            return;
        }

        if (this.lowBw) {
            return;
        }

        const videoAsset = slideEntry.currentVideoAsset;
        const video = videoAsset && videoAsset.img;
        if (!video || !this.isVideoElement(video)) {
            return;
        }

        const state = slideEntry.crossfadeState || (slideEntry.crossfadeState = {
            primed: false,
            started: false,
            waitingForPrime: false,
            onPrimeReady: null
        });

        if (!this.isCrossfadeState(state)) {
            return;
        }

        if (!state.primed) {
            this.primeVideoForCrossfade(slideEntry);
        }

        this.seekVideoSafely(video, 0);
        state.started = true;

        if (this.isPlaying && video.paused) {
            this.safePlayVideo(video, slideEntry);
        }
    }

    holdVideoAtStart(slideEntry: SlideEntry): void {
        if (!slideEntry || slideEntry.slideType !== 'video') {
            return;
        }

        if (this.lowBw) {
            return;
        }

        const videoAsset = slideEntry.currentVideoAsset;
        const video = videoAsset && videoAsset.img;
        if (!video || !this.isVideoElement(video)) {
            return;
        }

        const state = slideEntry.crossfadeState || (slideEntry.crossfadeState = {
            primed: false,
            started: false,
            waitingForPrime: false,
            onPrimeReady: null
        });

        if (!this.isCrossfadeState(state)) {
            return;
        }

        state.started = false;
        this.primeVideoForCrossfade(slideEntry);

        if (state.primed) {
            this.pauseVideoSilently(video);
            if (video.currentTime > 0.001) {
                this.seekVideoSafely(video, 0);
            }
        }
    }

    managePrefetchedVideoPlayback(phase: PhaseInfo, previousCrossfadeProgress: number): void {
        if (!this.images || this.images.length <= 1) {
            return;
        }

        if (this.lowBw) {
            return;
        }

        const nextMedia = this.images[this.nextImageIndex];
        if (!nextMedia || nextMedia.slideType !== 'video') {
            return;
        }

        const videoAsset = nextMedia.currentVideoAsset;
        const nextVideo = videoAsset && videoAsset.img;
        if (!nextVideo || !this.isVideoElement(nextVideo)) {
            return;
        }

        const currentProgress = (phase as any).crossfadeProgress || 0;
        const justEnteredCrossfade = currentProgress > 0 && previousCrossfadeProgress <= 0;
        const crossfadeActive = currentProgress > 0;

        if (justEnteredCrossfade) {
            this.beginCrossfadeForVideo(nextMedia);
        }

        if (crossfadeActive) {
            if (nextVideo.paused && this.isPlaying) {
                this.safePlayVideo(nextVideo, nextMedia);
            }
        } else {
            this.holdVideoAtStart(nextMedia);
        }
    }
    
    async fetchImageAsset(url: string): Promise<AssetData> {
        if (!url) {
            throw new Error('No URL provided');
        }

        const cacheKey = `image:${url}`;
        const cached = this.assetCache.get(cacheKey);
        if (cached) {
            return cached;
        }

        const promise = this.loadImage(url);
        this.assetCache.set(cacheKey, promise as any);
        return promise;
    }

    async fetchVideoAsset(url: string, options: any = {}): Promise<AssetData> {
        if (!url) {
            throw new Error('No URL provided');
        }

        const cacheKey = `video:${url}`;
        const cached = this.assetCache.get(cacheKey);
        if (cached) {
            return cached;
        }

        const promise = this.loadVideo(url, options);
        this.assetCache.set(cacheKey, promise as any);
        return promise;
    }

    loadImage(url: string): Promise<AssetData> {
        return new Promise((resolve, reject) => {
            const img = new Image();
            if (this.isCrossOriginUrl(url)) {
                img.crossOrigin = 'anonymous';
            }

            img.onload = () => {
                try {
                    const texture = this.createTexture(img);
                    const asset: AssetData = {
                        img,
                        texture,
                        type: 'image',
                        src: url,
                        ready: true
                    };
                    resolve(asset);
                } catch (error) {
                    console.error('Failed to create texture for:', url, error);
                    reject(error);
                }
            };
            img.onerror = (error) => {
                console.error('Failed to load image:', url, error);
                reject(error);
            };
            img.src = url;
        });
    }

    computeOverlayMaskCPU(uv: number[], progress: number): number {
        const diagonalDirection = this.controls.reverseDirection ? -1 : 1;
        const invSqrt2 = 1 / Math.sqrt(2);
        const baseDir = diagonalDirection > 0
            ? [-invSqrt2, invSqrt2]
            : [invSqrt2, invSqrt2];

        const cosAngle = Math.cos(this.controls.fluteAngle);
        const sinAngle = Math.sin(this.controls.fluteAngle);
        const rotatedDir = [
            baseDir[0] * cosAngle - baseDir[1] * sinAngle,
            baseDir[0] * sinAngle + baseDir[1] * cosAngle
        ];

        const centeredUV = [(uv[0] - 0.5) * 2, (uv[1] - 0.5) * 2];
        const diagonal = centeredUV[0] * rotatedDir[0] + centeredUV[1] * rotatedDir[1];
        const sqrt2 = Math.sqrt(2);
        const coord = ((diagonal + sqrt2) / (2 * sqrt2)) * 2;
        const clampedCoord = Math.max(Math.min(coord, 2), 0);
        const diagNorm = Math.max(Math.min(clampedCoord * 0.5, 1.0), 0.0);

        const sweep = Math.max(Math.min(progress, 1.0), 0.0);
        const featherWidth = Math.max(this.controls.feather, 0.001);
        const halfFeather = featherWidth * 0.5;
        const front = sweep * (1 + featherWidth);
        const edge0 = front - halfFeather;
        const edge1 = front + halfFeather;
        const mask = 1 - this.smoothstep(edge0, edge1, diagNorm);
        return Math.max(0, Math.min(mask, 1));
    }

    computeOverlayFront(progress: number): { front: number; edge0: number; edge1: number } {
        const sweep = Math.max(Math.min(progress, 1.0), 0.0);
        const featherWidth = Math.max(this.controls.feather, 0.001);
        const halfFeather = featherWidth * 0.5;
        const front = sweep * (1 + featherWidth);
        return {
            front,
            edge0: front - halfFeather,
            edge1: front + halfFeather
        };
    }

    smoothstep(edge0: number, edge1: number, x: number): number {
        if (edge0 === edge1) {
            return x < edge0 ? 0 : 1;
        }
        const t = Math.max(0, Math.min((x - edge0) / (edge1 - edge0), 1));
        return t * t * (3 - 2 * t);
    }

    guessVideoMimeType(url: string): string {
        if (!url) {
            return '';
        }

        const extension = url.toLowerCase().split('.').pop();

        switch (extension) {
            case 'mp4':
            case 'm4v':
                return 'video/mp4; codecs="avc1.42E01E, mp4a.40.2"';
            case 'webm':
                return 'video/webm; codecs="vp8, vorbis"';
            case 'mov':
                return 'video/quicktime';
            case 'ogg':
            case 'ogv':
                return 'video/ogg; codecs="theora, vorbis"';
            default:
                return '';
        }
    }

    loadVideo(url: string, options: any = {}): Promise<AssetData> {
        return new Promise((resolve) => {
            const { posterAsset = null, slideId = null, variant = 'desktop' } = options;
            const debugTag = `[VideoLoad] ${slideId || url} (${variant})`;

            if (this.lowBw) {
                this.log('log', `${debugTag} skipped (low bandwidth mode)`);
                if (posterAsset) {
                    resolve(Object.assign({}, posterAsset, {
                        usedAsPosterFallback: true,
                        fallbackReason: 'low-bandwidth-mode',
                        sourceVideo: url
                    }) as unknown as AssetData);
                    return;
                }

                this.createPlaceholderImage(url, variant).then(placeholder => {
                    resolve(Object.assign({}, placeholder, {
                        usedAsPosterFallback: true,
                        fallbackReason: 'low-bandwidth-mode',
                        sourceVideo: url
                    }) as unknown as AssetData);
                });
                return;
            }


            const video = document.createElement('video');
            const mimeType = this.guessVideoMimeType(url);

            this.log('log', `${debugTag} starting (mobileSafari=${this.isMobileSafari}, mimeType=${mimeType || 'unknown'})`);

            const isCrossOrigin = this.isCrossOriginUrl(url);

            if (this.isMobileSafari) {
                if (mimeType) {
                    const supportLevel = video.canPlayType(mimeType) || '';
                    this.log('log', `${debugTag} canPlayType(${mimeType}) -> ${supportLevel || 'unsupported'}`);
                    if (!supportLevel) {
                        this.log('warn', `${debugTag} Safari reported unsupported mime; attempting load anyway`);
                    }
                }
                video.setAttribute('webkit-playsinline', '');
            }

            if (isCrossOrigin) {
                video.crossOrigin = 'anonymous';
                video.setAttribute('crossorigin', 'anonymous');
            }

            // Only loop video if singlePlay is disabled
            video.loop = !this.controls.singlePlay;
            video.muted = true;
            video.defaultMuted = true;
            video.playsInline = true;
            video.preload = 'auto';
            video.setAttribute('playsinline', '');
            video.setAttribute('muted', '');

            if (this.hiddenMediaContainer) {
                this.hiddenMediaContainer.appendChild(video);
            }

            let resolved = false;
            let cleanupInvoked = false;
            let pendingLoad = null;

            let onLoadedData = null;
            let onCanPlayEvent = null;
            let metadataHandler = null;
            let onErrorEvent = null;

            const HAVE_FUTURE_DATA = (typeof HTMLMediaElement !== 'undefined' && typeof HTMLMediaElement.HAVE_FUTURE_DATA === 'number')
                ? HTMLMediaElement.HAVE_FUTURE_DATA
                : 3;

            const cleanupPendingLoad = () => {
                if (cleanupInvoked) {
                    return;
                }
                cleanupInvoked = true;

                if (onLoadedData) {
                    video.removeEventListener('loadeddata', onLoadedData);
                    onLoadedData = null;
                }
                if (onCanPlayEvent) {
                    video.removeEventListener('canplay', onCanPlayEvent);
                    onCanPlayEvent = null;
                }
                if (metadataHandler) {
                    video.removeEventListener('loadedmetadata', metadataHandler);
                    metadataHandler = null;
                }
                if (onErrorEvent) {
                    video.removeEventListener('error', onErrorEvent);
                    onErrorEvent = null;
                }

                if (pendingLoad) {
                    this.pendingVideoLoads.delete(pendingLoad);
                }
            };

            const ensureVideoReady = (trigger) => {
                if (resolved) {
                    return;
                }

                if (video.readyState >= HAVE_FUTURE_DATA) {
                    resolveVideo(trigger);
                    return;
                }

                setTimeout(() => {
                    if (!resolved && !this.lowBw && video.readyState >= HAVE_FUTURE_DATA) {
                        resolveVideo(`${trigger}-delayed`);
                    }
                }, 120);
            };

            const settleWithPlaceholder = (reason) => {
                if (resolved) {
                    return;
                }

                cleanupPendingLoad();

                resolved = true;
                console.warn(`${debugTag} falling back to placeholder (${reason})`);

                this.abortVideoElement(video);

                if (posterAsset) {
                    const fallbackPoster = {
                        ...posterAsset,
                        usedAsPosterFallback: true,
                        fallbackReason: reason,
                        sourceVideo: url
                    };
                    resolve(fallbackPoster);
                    return;
                }

                this.createPlaceholderImage(url, variant).then(placeholder => {
                    resolve(Object.assign({}, placeholder, {
                        usedAsPosterFallback: true,
                        fallbackReason: reason,
                        sourceVideo: url
                    }) as unknown as AssetData);
                });
            };

            const resolveVideo = (trigger) => {
                if (resolved) {
                    return;
                }

                cleanupPendingLoad();

                if (this.lowBw) {
                    settleWithPlaceholder('low-bandwidth-mode');
                    return;
                }

                this.log('log', `${debugTag} resolving via ${trigger}, readyState=${video.readyState}`);

                try {
                    const texture = this.createVideoTexture(video);
                    resolved = true;
                    this.log('log', `${debugTag} resolved successfully`);
                    const asset: AssetData = { img: video, texture, type: 'video', src: url, ready: true };
                    resolve(asset);
                } catch (error) {
                    this.log('error', `${debugTag} failed to create video texture`, error);
                    settleWithPlaceholder('texture-error');
                }
            };

            pendingLoad = {
                video,
                forceFallback: (reason) => settleWithPlaceholder(reason)
            };
            this.pendingVideoLoads.add(pendingLoad);

            metadataHandler = () => {
                ensureVideoReady('loadedmetadata');
            };

            onLoadedData = () => ensureVideoReady('loadeddata');
            onCanPlayEvent = () => ensureVideoReady('canplay');
            onErrorEvent = () => {
                const error = video.error;
                const code = error ? error.code : 'unknown';
                settleWithPlaceholder(`error code ${code}`);
            };

            video.addEventListener('loadeddata', onLoadedData, { once: true });
            video.addEventListener('canplay', onCanPlayEvent, { once: true });
            video.addEventListener('loadedmetadata', metadataHandler, { once: true });
            video.addEventListener('error', onErrorEvent, { once: true });

            try {
                video.src = url;
                // Force a fresh load cycle to make sure metadata arrives on Safari
                video.load();
            } catch (error) {
                console.error(`${debugTag} failed to initiate load`, error);
                settleWithPlaceholder('load-init-error');
            }
        });
    }
    
    createTexture(img: HTMLImageElement | HTMLVideoElement | HTMLCanvasElement): WebGLTexture | null {
        const texture = this.gl.createTexture();
        this.gl.bindTexture(this.gl.TEXTURE_2D, texture);
        
        try {
            this.gl.texImage2D(this.gl.TEXTURE_2D, 0, this.gl.RGBA, this.gl.RGBA, this.gl.UNSIGNED_BYTE, img);
        } catch (error) {
            console.error('CORS error creating texture, using fallback:', error);
            // Create a fallback 1x1 pixel texture
            const fallbackPixel = new Uint8Array([255, 255, 255, 255]); // White pixel
            this.gl.texImage2D(this.gl.TEXTURE_2D, 0, this.gl.RGBA, 1, 1, 0, this.gl.RGBA, this.gl.UNSIGNED_BYTE, fallbackPixel);
        }
        
        this.gl.texParameteri(this.gl.TEXTURE_2D, this.gl.TEXTURE_WRAP_S, this.gl.CLAMP_TO_EDGE);
        this.gl.texParameteri(this.gl.TEXTURE_2D, this.gl.TEXTURE_WRAP_T, this.gl.CLAMP_TO_EDGE);
        this.gl.texParameteri(this.gl.TEXTURE_2D, this.gl.TEXTURE_MIN_FILTER, this.gl.LINEAR);
        this.gl.texParameteri(this.gl.TEXTURE_2D, this.gl.TEXTURE_MAG_FILTER, this.gl.LINEAR);
        return texture;
    }
    
    createVideoTexture(video: HTMLVideoElement): WebGLTexture | null {
        const texture = this.gl.createTexture();
        this.gl.bindTexture(this.gl.TEXTURE_2D, texture);
        this.gl.texParameteri(this.gl.TEXTURE_2D, this.gl.TEXTURE_WRAP_S, this.gl.CLAMP_TO_EDGE);
        this.gl.texParameteri(this.gl.TEXTURE_2D, this.gl.TEXTURE_WRAP_T, this.gl.CLAMP_TO_EDGE);
        this.gl.texParameteri(this.gl.TEXTURE_2D, this.gl.TEXTURE_MIN_FILTER, this.gl.LINEAR);
        this.gl.texParameteri(this.gl.TEXTURE_2D, this.gl.TEXTURE_MAG_FILTER, this.gl.LINEAR);
        return texture;
    }
    
    createPlaceholderImage(originalUrl = null, variant: 'mobile' | 'desktop' = null) {
        // Determine dimensions based on variant or viewport
        const isMobile = variant === 'mobile' || (variant === null && this.isMobileViewport);
        const width = isMobile ? 1440 : 1920;
        const height = isMobile ? 810 : 1080;
        
        // Create a canvas to draw placeholder
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        
        // Fill with solid color
        ctx.fillStyle = '#515151';
        ctx.fillRect(0, 0, width, height);
        
        // Convert canvas to image
        const img = new Image();
        img.src = canvas.toDataURL();
        
        return new Promise((resolve) => {
            img.onload = () => {
                const texture = this.createTexture(img);
                resolve({
                    img,
                    texture,
                    type: 'image',
                    isPlaceholder: true,
                    src: originalUrl || ''
                });
            };
        });
    }
    
    createFallbackImages() {
        const themes = [
            { colors: ['#667eea', '#764ba2'], name: 'Purple Gradient' },
            { colors: ['#f093fb', '#f5576c'], name: 'Pink Sunset' },
            { colors: ['#4facfe', '#00f2fe'], name: 'Ocean Blue' },
            { colors: ['#43e97b', '#38f9d7'], name: 'Mint Fresh' }
        ];
        
        this.images = themes.map((theme, index) => {
            // Create a canvas to draw the beautiful gradient image
            const canvas = document.createElement('canvas');
            canvas.width = 1920;
            canvas.height = 1080;
            const ctx = canvas.getContext('2d');
            
            // Create beautiful gradient background
            const gradient = ctx.createLinearGradient(0, 0, 1920, 1080);
            gradient.addColorStop(0, theme.colors[0]);
            gradient.addColorStop(1, theme.colors[1]);
            
            ctx.fillStyle = gradient;
            ctx.fillRect(0, 0, 1920, 1080);
            
            // Add subtle pattern overlay
            ctx.globalAlpha = 0.1;
            for (let i = 0; i < 50; i++) {
                ctx.fillStyle = 'white';
                ctx.beginPath();
                ctx.arc(Math.random() * 1920, Math.random() * 1080, Math.random() * 100, 0, 2 * Math.PI);
                ctx.fill();
            }
            ctx.globalAlpha = 1.0;
            
            // Add elegant text
            ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
            ctx.font = 'bold 72px system-ui, -apple-system, sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText(theme.name, 960, 500);
            
            ctx.fillStyle = 'rgba(255, 255, 255, 0.7)';
            ctx.font = '32px system-ui, -apple-system, sans-serif';
            ctx.fillText('FLUTEY Glass Demo', 960, 580);
            
            // Create texture from canvas
            const texture = this.createTexture(canvas);
            const asset = {
                img: canvas,
                texture,
                type: 'image',
                src: `fallback-${index}`,
                role: 'image',
                variant: 'desktop'
            };

            return {
                id: `fallback-${index}`,
                alt: `${theme.name} gradient backup`,
                slideType: 'image' as SlideType,
                type: 'image' as SlideType,
                img: canvas,
                texture,
                src: asset.src,
                activeVariant: 'desktop',
                activeAssetKey: 'image',
                variants: {
                    desktop: { key: 'desktop', image: asset as any },
                    mobile: { key: 'mobile', image: asset as any }
                }
            } as SlideEntry;
        });
        
        this.slides = this.images;

        if (this.images.length > 0) {
            this.prepareSlideForDisplay(0, { isCurrent: true, initial: true });
        }
        if (this.images.length > 1) {
            this.prepareSlideForDisplay(1, { prefetch: true });
        }

        // Generate Ken Burns parameters for fallback images
        this.generateKenBurnsParams();
        this.updateTimingSummary();
    }
    
    generateKenBurnsParams(): void {
        this.kenBurnsParams = [];
        
        let lastImageParams = null; // Track parameters from the last image slide for continuity
        
        for (let i = 0; i < this.images.length; i++) {
            const currentMedia = this.images[i];
            const treatAsVideo = currentMedia && currentMedia.slideType === 'video' && !this.lowBw && !currentMedia.lowBandwidthLocked;

            if (treatAsVideo) {
                // Videos don't use Ken Burns - push null to maintain array indexing
                this.kenBurnsParams.push(null);
                continue;
            }

            // Generate Ken Burns parameters only for images
            const centerX = 0.2 + Math.random() * 0.6;
            const centerY = 0.2 + Math.random() * 0.6;
            
            // Random pan direction
            const panX = (Math.random() - 0.5) * 0.1;
            const panY = (Math.random() - 0.5) * 0.1;
            
            // For smooth continuity, start each image where the previous image ended
            let startCenter, startZoom;
            if (lastImageParams) {
                // Start where previous image ended
                startCenter = [...lastImageParams.endCenter];
                startZoom = lastImageParams.endZoom;
            } else {
                // First image starts normally
                startCenter = [centerX, centerY];
                startZoom = this.controls.zoomMin;
            }
            
            const params = {
                startCenter: startCenter,
                endCenter: [centerX + panX, centerY + panY],
                startZoom: startZoom,
                endZoom: this.controls.zoomMax
            };
            
            this.kenBurnsParams.push(params);
            lastImageParams = params; // Update last image params for continuity
        }
    }
    
    startAnimation() {
        this.log('log', 'Starting animation loop...');
        this.slideStartTime = Date.now();
        this.animate();
    }
    
    animate(): void {
        const currentTime = Date.now();
        let { elapsed, slideElapsed } = this.computeElapsedTimes(currentTime);
        
        // If singlePlay is enabled and we're on the first slide, clamp slideElapsed to prevent crossfade
        if (this.controls.singlePlay && this.currentImageIndex === 0) {
            const maxSinglePlayDuration = this.controls.flutedDuration + this.controls.revealDuration + this.controls.clearDuration;
            slideElapsed = Math.min(slideElapsed, maxSinglePlayDuration);
        }
        
        // Animation loop running
        
        // Update progress bar
        this.updateProgress(slideElapsed);
        
        // Calculate current slide phase
        const phase = this.calculateSlidePhase(slideElapsed);

        if (this.isContextLost) {
            requestAnimationFrame(() => this.animate());
            return;
        }

        // Update debug display if enabled
        if (this.controls.showDebugInfo) {
            this.updateDebugDisplay(slideElapsed, phase);
        }

        // Render the scene
        this.render(phase, elapsed);

        if (this.debugEnabled && this.controls.crossfadeDuration > 0) {
            if (phase.crossfadeProgress > 0) {
                if (this.overlayDebugLastLog < 0 || Math.abs(phase.crossfadeProgress - this.overlayDebugLastLog) >= 0.1) {
                    this.overlayDebugLastLog = phase.crossfadeProgress;
                    const samples = [
                        { name: 'UR', uv: [0.98, 0.02] },
                        { name: 'Center', uv: [0.5, 0.5] },
                        { name: 'LL', uv: [0.02, 0.98] }
                    ];
                    const overlayValues = samples.map(sample => `${sample.name}:${this.computeOverlayMaskCPU(sample.uv, phase.crossfadeProgress).toFixed(3)}`);
                    const overlayFront = this.computeOverlayFront(phase.crossfadeProgress);
                    // console.log('[OverlayDebug]',
                    //     `progress=${phase.crossfadeProgress.toFixed(3)}`,
                    //     overlayValues.join(' '),
                    //     `front=${overlayFront.front.toFixed(3)}`,
                    //     `edge0=${overlayFront.edge0.toFixed(3)}`,
                    //     `edge1=${overlayFront.edge1.toFixed(3)}`,
                    //     `feather=${this.controls.feather.toFixed(3)}`,
                    //     `reverse=${this.controls.reverseDirection}`
                    // );
                }
            } else if (this.overlayDebugLastLog >= 0) {
                this.overlayDebugLastLog = -1;
            }
        }

        // Check if we need to transition to next slide (after crossfade completes)
        if (this.isPlaying) {
            // If singlePlay is enabled and we're on the first slide, pause after clear phase
            if (this.controls.singlePlay && this.currentImageIndex === 0) {
                const singlePlayDuration = this.controls.flutedDuration + this.controls.revealDuration + this.controls.clearDuration;
                if (slideElapsed >= singlePlayDuration) {
                    this.isPlaying = false;
                    this.pausedTime = currentTime;
                    // No need to update UI - play/pause button is hidden when singlePlay is enabled
                }
            } else {
                // Normal slideshow behavior: transition after crossfade completes
                const crossfadeDuration = this.controls.crossfadeDuration;
                const totalSlideDuration = this.controls.flutedDuration + this.controls.revealDuration + this.controls.clearDuration + crossfadeDuration;
                const transitionBuffer = crossfadeDuration > 0 ? 50 : 0;
                if (slideElapsed >= totalSlideDuration + transitionBuffer) {
                    this.transitionToNextSlide();
                }
            }
        }
        
        requestAnimationFrame(() => this.animate());
    }
    
    calculateSlidePhase(slideElapsed: number): PhaseInfo {
        const phase: PhaseInfo = {
            revealProgress: 0,
            crossfadeProgress: 0,
            kenBurnsProgress: 0,
            zoomCenter: [0.5, 0.5],
            zoomFactor: 1.0,
            nextZoomCenter: [0.5, 0.5],
            nextZoomFactor: 1.0
        };

        const flutedDuration = this.controls.flutedDuration;
        const revealDuration = this.controls.revealDuration;
        const effectiveClearDuration = this.controls.clearDuration;
        const crossfadeDuration = this.controls.crossfadeDuration;

        const flutedPhaseEnd = flutedDuration;
        const revealPhaseEnd = flutedPhaseEnd + revealDuration;
        const clearPhaseEnd = revealPhaseEnd + effectiveClearDuration;
        const crossfadePhaseEnd = clearPhaseEnd + crossfadeDuration;

        const totalKenBurnsDuration = Math.max(flutedDuration + revealDuration + effectiveClearDuration, 1);

        // Phase 1: Fluted drift with Ken Burns
        if (slideElapsed < flutedPhaseEnd) {
            phase.revealProgress = 0;
            phase.kenBurnsProgress = Math.min(slideElapsed / totalKenBurnsDuration, 1.0);
        }
        // Phase 2: Diagonal reveal with Ken Burns
        else if (slideElapsed < revealPhaseEnd) {
            const revealTime = slideElapsed - flutedPhaseEnd;
            phase.revealProgress = Math.min(revealTime / revealDuration, 1.0);
            phase.kenBurnsProgress = Math.min(slideElapsed / totalKenBurnsDuration, 1.0);
        }
        // Phase 3: Pure clear state with Ken Burns
        else if (slideElapsed < clearPhaseEnd) {
            phase.revealProgress = 1.0;
            phase.kenBurnsProgress = Math.min(slideElapsed / totalKenBurnsDuration, 1.0);
        }
        // Phase 4: Dedicated crossfade window
        else if (crossfadeDuration > 0 && slideElapsed < crossfadePhaseEnd) {
            const crossfadeTime = slideElapsed - clearPhaseEnd;
            phase.revealProgress = 1.0; // Outgoing slide stays clear
            phase.kenBurnsProgress = 1.0;
            phase.crossfadeProgress = Math.min(crossfadeTime / Math.max(crossfadeDuration, 1), 1.0);
        }
        // Phase 5: After crossfade completes - maintain completed state
        else {
            phase.revealProgress = 1.0;
            phase.kenBurnsProgress = 1.0;
            phase.crossfadeProgress = crossfadeDuration > 0 ? 1.0 : 0.0;
        }
        
        // Calculate Ken Burns parameters for current image (only for images, not videos)
        const currentMedia = this.images[this.currentImageIndex];
        const params = this.kenBurnsParams[this.currentImageIndex];
        const shouldApplyKenBurns = currentMedia && (
            currentMedia.slideType === 'image' ||
            currentMedia.activeAssetKey === 'image' ||
            currentMedia.activeAssetKey === 'poster' ||
            currentMedia.lowBandwidthLocked ||
            this.lowBw
        );

        if (params && shouldApplyKenBurns) {
            // Apply Ken Burns only to images
            const t = phase.kenBurnsProgress;
            phase.zoomCenter[0] = params.startCenter[0] + (params.endCenter[0] - params.startCenter[0]) * t;
            phase.zoomCenter[1] = params.startCenter[1] + (params.endCenter[1] - params.startCenter[1]) * t;
            phase.zoomFactor = params.startZoom + (params.endZoom - params.startZoom) * t;
        } else if (currentMedia && currentMedia.slideType === 'video') {
            // Videos use static center and no zoom to prevent jumping
            phase.zoomCenter[0] = 0.5;
            phase.zoomCenter[1] = 0.5;
            phase.zoomFactor = 1.0;
        }
        
        // During crossfade, next image should start with its own parameters but fully fluted
        if (phase.crossfadeProgress > 0) {
            const nextMedia = this.images[this.nextImageIndex];
            const nextParams = this.kenBurnsParams[this.nextImageIndex];
            const nextShouldApplyKenBurns = nextMedia && (
                nextMedia.slideType === 'image' ||
                nextMedia.activeAssetKey === 'image' ||
                nextMedia.activeAssetKey === 'poster' ||
                nextMedia.lowBandwidthLocked ||
                this.lowBw
            );

            if (nextParams && nextShouldApplyKenBurns) {
                // Next image starts with its own zoom parameters but no Ken Burns progress (t=0)
                phase.nextZoomCenter = [...nextParams.startCenter];
                phase.nextZoomFactor = nextParams.startZoom;
            } else if (nextMedia && nextMedia.slideType === 'video') {
                // Videos use static parameters
                phase.nextZoomCenter = [0.5, 0.5];
                phase.nextZoomFactor = 1.0;
            }
        }
        
        // Debug mode: Keep fluting effect active for experimentation
        if (this.controls.keepFlutingActive) {
            phase.revealProgress = 0; // Always keep fluting active
            phase.crossfadeProgress = 0; // Disable crossfade
        }

        if (this.reducedMotionActive) {
            phase.revealProgress = 1.0;
            phase.crossfadeProgress = 0;
            phase.kenBurnsProgress = 0;

            if (!phase.zoomCenter) {
                phase.zoomCenter = [0.5, 0.5];
            } else {
                phase.zoomCenter[0] = 0.5;
                phase.zoomCenter[1] = 0.5;
            }

            phase.zoomFactor = 1.0;

            if (!phase.nextZoomCenter) {
                phase.nextZoomCenter = [0.5, 0.5];
            } else {
                phase.nextZoomCenter[0] = 0.5;
                phase.nextZoomCenter[1] = 0.5;
            }

            phase.nextZoomFactor = 1.0;
        }

        return phase;
    }
    
    transitionToNextSlide() {
        const currentSlide = this.images[this.currentImageIndex];
        if (currentSlide) {
            this.clearVideoLifecycle(currentSlide);
            this.pauseSlideVideo(currentSlide);
            if (currentSlide.slideType === 'video' && currentSlide.currentVideoAsset?.img) {
                const videoEl = currentSlide.currentVideoAsset.img;
                if (this.isVideoElement(videoEl)) {
                    videoEl.currentTime = 0;
                }
            }
        }
        
        // Complete the crossfade by making the next image the current image
        this.currentImageIndex = this.nextImageIndex;
        this.nextImageIndex = (this.currentImageIndex + 1) % this.images.length;
        this.slideStartTime = Date.now();
        
        // Reset crossfade progress to prevent flash
        this.lastCrossfadeProgress = 0;
        
        // Reset time display debounce
        this.lastDisplayedTime = -1;

        const preparePromise = this.prepareSlideForDisplay(this.currentImageIndex, { isCurrent: true });
        if (this.images.length > 1) {
            this.resetCrossfadeStateForSlide(this.images[this.nextImageIndex]);
            this.prepareSlideForDisplay(this.nextImageIndex, { prefetch: true });
        }

        preparePromise.then(() => {
            const newCurrentSlide = this.images[this.currentImageIndex];
            if (newCurrentSlide && newCurrentSlide.slideType === 'video' && newCurrentSlide.currentVideoAsset?.img) {
                const videoEl = newCurrentSlide.currentVideoAsset.img;
                if (this.isVideoElement(videoEl) && this.isPlaying && videoEl.paused) {
                    this.safePlayVideo(videoEl, newCurrentSlide);
                }
            }
        }).catch(error => {
            this.log('warn', '[SlidePrep] Transition prepare failed', error);
        });
        
        this.updateStatus();
    }
    
    render(phase: PhaseInfo, elapsed: number): void {
        if (this.isLoading || this.images.length === 0 || !this.program) {
            // Show loading status
            if (this.isLoading) {
                const statusElement = this.scopedQuery('.flute-status');
                if (statusElement && this.isHTMLElement(statusElement)) {
                    statusElement.innerHTML = 'Loading images...';
                    statusElement.style.display = 'block';
                }
            }
            return;
        }

        this.tryRevealCanvas();
        
        // Render main slideshow

        const previousCrossfadeProgress = this.lastCrossfadeProgress || 0;
        this.managePrefetchedVideoPlayback(phase, previousCrossfadeProgress);
        this.lastCrossfadeProgress = phase.crossfadeProgress || 0;

        // Ensure current video is playing during render (especially important for fluted phase)
        const currentMedia = this.images[this.currentImageIndex];
        if (currentMedia && currentMedia.activeAssetKey === 'video' && this.isPlaying) {
            const currentVideo = currentMedia.currentVideoAsset && currentMedia.currentVideoAsset.img;
            if (currentVideo && this.isVideoElement(currentVideo) && (currentVideo.paused || currentVideo.readyState < 2)) {
                this.safePlayVideo(currentVideo, currentMedia);
            }
        }
        
        const gl = this.gl;
        
        // Force viewport to match canvas dimensions (Mobile Safari fix)
        const canvasWidth = this.canvas.width;
        const canvasHeight = this.canvas.height;
        gl.viewport(0, 0, canvasWidth, canvasHeight);
        
        // Viewport configured
        
        // Clear canvas
        gl.clearColor(0, 0, 0, 1);
        gl.clear(gl.COLOR_BUFFER_BIT);
        
        // Use shader program
        gl.useProgram(this.program);
        
        // Set up geometry
        gl.bindBuffer(gl.ARRAY_BUFFER, this.positionBuffer);
        gl.enableVertexAttribArray(this.positionLocation);
        gl.vertexAttribPointer(this.positionLocation, 2, gl.FLOAT, false, 0, 0);
        
        gl.bindBuffer(gl.ARRAY_BUFFER, this.texCoordBuffer);
        gl.enableVertexAttribArray(this.texCoordLocation);
        gl.vertexAttribPointer(this.texCoordLocation, 2, gl.FLOAT, false, 0, 0);
        
        // Set uniforms
        if (this.resolutionLocation !== -1) gl.uniform2f(this.resolutionLocation, canvasWidth, canvasHeight);
        
        const currentImage = this.images[this.currentImageIndex];
        const nextImage = this.images[this.nextImageIndex];
        if (this.imageResolutionLocation !== -1 && currentImage && currentImage.img) {
            let imgWidth = 1920;
            let imgHeight = 1080;
            if (this.isVideoElement(currentImage.img)) {
                imgWidth = currentImage.img.videoWidth || currentImage.img.width || 1920;
                imgHeight = currentImage.img.videoHeight || currentImage.img.height || 1080;
            } else if (currentImage.img instanceof HTMLImageElement) {
                imgWidth = currentImage.img.naturalWidth || currentImage.img.width || 1920;
                imgHeight = currentImage.img.naturalHeight || currentImage.img.height || 1080;
            } else {
                imgWidth = currentImage.img.width || 1920;
                imgHeight = currentImage.img.height || 1080;
            }
            gl.uniform2f(this.imageResolutionLocation, imgWidth, imgHeight);
        }
        if (this.nextImageResolutionLocation !== -1 && nextImage && nextImage.img) {
            let nextWidth = 1920;
            let nextHeight = 1080;
            if (this.isVideoElement(nextImage.img)) {
                nextWidth = nextImage.img.videoWidth || nextImage.img.width || 1920;
                nextHeight = nextImage.img.videoHeight || nextImage.img.height || 1080;
            } else if (nextImage.img instanceof HTMLImageElement) {
                nextWidth = nextImage.img.naturalWidth || nextImage.img.width || 1920;
                nextHeight = nextImage.img.naturalHeight || nextImage.img.height || 1080;
            } else {
                nextWidth = nextImage.img.width || 1920;
                nextHeight = nextImage.img.height || 1080;
            }
            gl.uniform2f(this.nextImageResolutionLocation, nextWidth, nextHeight);
        }
        
        if (this.timeLocation !== -1) gl.uniform1f(this.timeLocation, elapsed * 0.001);
        const ampValue = this.reducedMotionActive ? 0 : this.controls.amp;
        if (this.ampLocation !== -1) gl.uniform1f(this.ampLocation, ampValue);
        if (this.freqLocation !== -1) gl.uniform1f(this.freqLocation, this.controls.freq);
        const driftSpeed = (this.reducedMotionActive || this.prefersReducedMotion) ? 0 : this.controls.driftSpeed;
        if (this.driftSpeedLocation !== -1) gl.uniform1f(this.driftSpeedLocation, driftSpeed);
        if (this.chromaticAberrationLocation !== -1) gl.uniform1f(this.chromaticAberrationLocation, this.controls.chromaticAberration);
        if (this.diagonalDirectionLocation !== -1) gl.uniform1f(this.diagonalDirectionLocation, this.controls.reverseDirection ? -1.0 : 1.0);
        if (this.fluteAngleLocation !== -1) gl.uniform1f(this.fluteAngleLocation, this.controls.fluteAngle);
        if (this.stainScaleLocation !== -1) gl.uniform1f(this.stainScaleLocation, this.controls.stainScale);
        if (this.stainIntensityLocation !== -1) gl.uniform1f(this.stainIntensityLocation, this.controls.stainIntensity);
        if (this.noiseInfluenceLocation !== -1) gl.uniform1f(this.noiseInfluenceLocation, this.controls.noiseInfluence);
        if (this.colorBleedLocation !== -1) gl.uniform1f(this.colorBleedLocation, this.controls.colorBleed);
        if (this.highlightLocation !== -1) gl.uniform1f(this.highlightLocation, this.controls.highlight);
        if (this.shadowLocation !== -1) gl.uniform1f(this.shadowLocation, this.controls.shadow);
        if (this.highlightFocusLocation !== -1) gl.uniform1f(this.highlightFocusLocation, this.controls.highlightFocus);
        if (this.bevelIntensityLocation !== -1) gl.uniform1f(this.bevelIntensityLocation, this.controls.bevelIntensity);
        if (this.bevelWidthLocation !== -1) gl.uniform1f(this.bevelWidthLocation, this.controls.bevelWidth);
        if (this.featherLocation !== -1) gl.uniform1f(this.featherLocation, this.controls.feather);
        if (this.revealLocation !== -1) {
            const maxRevealValue = 2.0 + this.controls.feather;
            let revealValue: number;

            if (this.reducedMotionActive) {
                revealValue = 0;
            } else if (this.controls.keepFluted) {
                revealValue = maxRevealValue;
            } else {
                const clampedReveal = Math.max(0, Math.min(phase.revealProgress, 1));
                revealValue = maxRevealValue * (1.0 - clampedReveal);
            }

            gl.uniform1f(this.revealLocation, revealValue);
        }
        if (this.zoomCenterLocation !== -1) gl.uniform2f(this.zoomCenterLocation, phase.zoomCenter[0], phase.zoomCenter[1]);
        if (this.zoomFactorLocation !== -1) gl.uniform1f(this.zoomFactorLocation, phase.zoomFactor);
        if (this.crossfadeLocation !== -1) gl.uniform1f(this.crossfadeLocation, phase.crossfadeProgress);
        const nextZoomCenter = phase.nextZoomCenter ? phase.nextZoomCenter : phase.zoomCenter;
        const nextZoomFactor = phase.nextZoomFactor ? phase.nextZoomFactor : phase.zoomFactor;
        if (this.nextZoomCenterLocation !== -1) gl.uniform2f(this.nextZoomCenterLocation, nextZoomCenter[0], nextZoomCenter[1]);
        if (this.nextZoomFactorLocation !== -1) gl.uniform1f(this.nextZoomFactorLocation, nextZoomFactor);
        if (this.gradientRadiusLocation !== -1) gl.uniform1f(this.gradientRadiusLocation, Math.max(this.controls.gradientSize, 0));
        if (this.gradientOpacityLocation !== -1) {
            const boundedOpacity = Math.min(Math.max(this.controls.gradientOpacity, 0), 1);
            gl.uniform1f(this.gradientOpacityLocation, boundedOpacity);
        }
        if (this.gradientColorLocation !== -1 && Array.isArray(this.gradientColorVec) && this.gradientColorVec.length === 3) {
            gl.uniform3f(
                this.gradientColorLocation,
                this.gradientColorVec[0],
                this.gradientColorVec[1],
                this.gradientColorVec[2]
            );
        }
        if (this.gradientScaleLocation !== -1) {
            const scaleX = Math.max(this.controls.gradientScaleX, 0.0001);
            const scaleY = Math.max(this.controls.gradientScaleY, 0.0001);
            gl.uniform2f(this.gradientScaleLocation, scaleX, scaleY);
        }
        if (this.gradientEnabledLocation !== -1) {
            gl.uniform1f(this.gradientEnabledLocation, this.controls.gradientEnabled ? 1.0 : 0.0);
        }
        if (this.overlayOpacityLocation !== -1) {
            const boundedOverlayOpacity = Math.min(Math.max(this.controls.overlayOpacity, 0), 1);
            gl.uniform1f(this.overlayOpacityLocation, boundedOverlayOpacity);
        }
        if (this.overlayColorLocation !== -1 && Array.isArray(this.overlayColorVec) && this.overlayColorVec.length === 3) {
            gl.uniform3f(
                this.overlayColorLocation,
                this.overlayColorVec[0],
                this.overlayColorVec[1],
                this.overlayColorVec[2]
            );
        }
        if (this.overlayBlendModeLocation) {
            gl.uniform1f(this.overlayBlendModeLocation, this.overlayBlendModeValue);
        }
        if (this.flutingEnabledLocation) {
            gl.uniform1f(this.flutingEnabledLocation, this.flutingEnabled ? 1.0 : 0.0);
        }

        // Bind textures
        gl.activeTexture(gl.TEXTURE0);
        // currentImage already declared above for aspect ratio
        
        if (this.isMobileSafari) {
            this.log('log', 'Binding texture for image:', this.currentImageIndex, 'Asset:', currentImage.activeAssetKey);
        }
        
        if (currentImage.activeAssetKey === 'video') {
            const currentVideo = currentImage.currentVideoAsset && currentImage.currentVideoAsset.img;
            // Ensure video is playing
            if (currentVideo && this.isVideoElement(currentVideo) && currentVideo.paused && this.isPlaying) {
                this.safePlayVideo(currentVideo, currentImage);
            }
            
            // Update video texture every frame
            gl.bindTexture(gl.TEXTURE_2D, currentImage.texture);
            try {
                gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, currentVideo || currentImage.img);
            } catch (error) {
                console.warn('Failed to update video texture:', error);
            }
        } else {
            gl.bindTexture(gl.TEXTURE_2D, currentImage.texture);
        }
        if (this.imageLocation !== -1) gl.uniform1i(this.imageLocation, 0);
        
        if (this.nextImageLocation !== -1) {
            gl.activeTexture(gl.TEXTURE1);
            const nextImage = this.images[this.nextImageIndex];
            if (nextImage) {
                if (nextImage.activeAssetKey === 'video') {
                    const nextVideo = nextImage.currentVideoAsset && nextImage.currentVideoAsset.img;
                    const shouldPlayNextVideo = phase.crossfadeProgress > 0 && this.isPlaying;
                    if (nextVideo && this.isVideoElement(nextVideo) && shouldPlayNextVideo && nextVideo.paused) {
                        this.safePlayVideo(nextVideo, nextImage);
                    }
                    gl.bindTexture(gl.TEXTURE_2D, nextImage.texture);
                    try {
                        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, nextVideo || nextImage.img);
                    } catch (error) {
                        console.warn('Failed to update next video texture:', error);
                    }
                } else {
                    gl.bindTexture(gl.TEXTURE_2D, nextImage.texture);
                }
                gl.uniform1i(this.nextImageLocation, 1);
            }
        }
        
        // Draw
        gl.drawArrays(gl.TRIANGLES, 0, 6);
        
        // Check for WebGL errors
        const error = gl.getError();
        if (error !== gl.NO_ERROR) {
            console.error('WebGL error:', error);
        }
    }
}

export default FlutedGlassSlideshow;
