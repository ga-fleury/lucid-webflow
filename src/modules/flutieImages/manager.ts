import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { DEFAULT_PARAMS, FlutedImageInstance } from './FlutedImageInstance'
import type { FlutedImageParams } from './FlutedImageInstance'

declare global {
    interface Window {
        FLUTED_IMAGE_DEBUG?: boolean
        __flutedImageDebugActive?: boolean
    }
}

gsap.registerPlugin(ScrollTrigger)

const MOBILE_BREAKPOINT_MAX_WIDTH = 768

export interface FlutedImageConfig extends FlutedImageParams {
    maskRevealStart: number
    maskRevealEnd: number
    scrollStartOffset: number
    scrollEndOffset: number
    frequencyDesktop: number
    frequencyMobile: number
    disableMaskOnScroll: boolean
    disableDrift: boolean
    disableZoomOnScroll: boolean
}

export type ManagerOptions = {
    attribute?: string
    autoStart?: boolean
}

type InstanceRecord = {
    image: HTMLImageElement
    surface: FlutedImageInstance
    scrollTrigger: ScrollTrigger
    overrides: Partial<FlutedImageConfig>
}

type PendingMount = {
    surface: FlutedImageInstance
}

const DEFAULT_CONFIG: FlutedImageConfig = {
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
    maskFeather: 0.11,
    fluteAngle: (1 * Math.PI) / 180,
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
    disableZoomOnScroll: false,
}

const DEFAULT_ATTRIBUTE = 'data-fluted-image'
const DEBUG_PREFIX = '[FlutieDebug]'

function debugLog(message: string, payload?: Record<string, unknown>): void {
    if (!isDebugLoggingEnabled()) {
        return
    }
    if (payload) {
        // console.log(`${DEBUG_PREFIX} ${message}`, payload)
    } else {
        // console.log(`${DEBUG_PREFIX} ${message}`)
    }
}

function isDebugLoggingEnabled(): boolean {
    if (typeof window === 'undefined') {
        return false
    }
    if (window.FLUTED_IMAGE_DEBUG === true) {
        return true
    }
    if (window.FLUTED_IMAGE_DEBUG === false) {
        return false
    }
    return Boolean(window.__flutedImageDebugActive)
}

export class FlutedImageManager {
    private config: FlutedImageConfig
    private options: ManagerOptions
    private instances = new Map<HTMLImageElement, InstanceRecord>()
    private observer: MutationObserver | null = null
    private normalizationDiagonal: number | null = null
    private pendingMounts = new Map<HTMLImageElement, PendingMount>()
    private refreshHandle: number | null = null
    private contentObserver: ResizeObserver | null = null
    private contentRefreshTimeout: number | null = null
    private lastDocumentHeight = 0
    private lastRefreshTime = 0
    private readonly REFRESH_DEBOUNCE_MS = 500
    private readonly REFRESH_COOLDOWN_MS = 1000
    private readonly HEIGHT_CHANGE_THRESHOLD = 50

    constructor(config?: Partial<FlutedImageConfig>, options: ManagerOptions = {}) {
        this.config = { ...DEFAULT_CONFIG, ...config }
        this.options = { attribute: DEFAULT_ATTRIBUTE, autoStart: true, ...options }
        this.syncDerivedConfig()
        this.initContentObserver()
    }

    init(root: ParentNode | Document = document): void {
        const selector = `img[${this.options.attribute}]`
        const images = Array.from(root.querySelectorAll<HTMLImageElement>(selector))
        images.forEach((image) => this.mountImage(image))

        if (!this.observer) {
            this.observer = new MutationObserver((mutations) => {
                for (const mutation of mutations) {
                    mutation.addedNodes.forEach((node) => {
                        if (!(node instanceof Element)) {
                            return
                        }
                        if (node.matches?.(selector) && node instanceof HTMLImageElement) {
                            this.mountImage(node)
                        }
                        node.querySelectorAll?.(selector).forEach((child) => {
                            if (child instanceof HTMLImageElement) {
                                this.mountImage(child)
                            }
                        })
                    })
                    mutation.removedNodes.forEach((node) => {
                        if (!(node instanceof Element)) {
                            return
                        }
                        if (node.matches?.(selector) && node instanceof HTMLImageElement) {
                            this.unmountImage(node)
                        }
                        node.querySelectorAll?.(selector).forEach((child) => {
                            if (child instanceof HTMLImageElement) {
                                this.unmountImage(child)
                            }
                        })
                    })
                }
            })
            this.observer.observe(root, { childList: true, subtree: true })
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
    initSingleImage(image: HTMLImageElement, overrides?: Partial<FlutedImageConfig>): void {
        debugLog('manager.initSingleImage', {
            alreadyMounted: this.instances.has(image),
            src: image.currentSrc || image.src,
            width: image.naturalWidth,
            height: image.naturalHeight,
            hasOverrides: Boolean(overrides && Object.keys(overrides).length > 0),
            overrides: overrides || {},
        })
        // Mount the single image with overrides
        this.mountImage(image, overrides)
    }

    destroy(): void {
        this.instances.forEach(({ surface, scrollTrigger }) => {
            scrollTrigger.kill()
            surface.destroy()
        })
        this.instances.clear()
        this.normalizationDiagonal = null

        this.pendingMounts.forEach(({ surface }) => {
            surface.destroy()
        })
        this.pendingMounts.clear()

        if (this.refreshHandle !== null && typeof window !== 'undefined') {
            window.cancelAnimationFrame(this.refreshHandle)
        }
        this.refreshHandle = null

        if (this.contentRefreshTimeout !== null && typeof window !== 'undefined') {
            window.clearTimeout(this.contentRefreshTimeout)
        }
        this.contentRefreshTimeout = null

        if (this.observer) {
            this.observer.disconnect()
            this.observer = null
        }

        if (this.contentObserver) {
            this.contentObserver.disconnect()
            this.contentObserver = null
        }
    }

    private initContentObserver(): void {
        if (typeof window === 'undefined' || typeof ResizeObserver === 'undefined') {
            return
        }

        // Store initial document height
        this.lastDocumentHeight = document.documentElement?.scrollHeight || 0

        // Watch document body for size changes (AJAX content, images loading, etc.)
        this.contentObserver = new ResizeObserver(() => {
            const currentHeight = document.documentElement?.scrollHeight || 0
            const heightDiff = Math.abs(currentHeight - this.lastDocumentHeight)
            
            // Only trigger if height changed significantly
            if (currentHeight > 0 && heightDiff >= this.HEIGHT_CHANGE_THRESHOLD) {
                debugLog('Document height changed significantly', {
                    previousHeight: this.lastDocumentHeight,
                    currentHeight,
                    difference: currentHeight - this.lastDocumentHeight,
                    threshold: this.HEIGHT_CHANGE_THRESHOLD,
                })
                this.lastDocumentHeight = currentHeight
                this.debouncedRefreshScrollTriggers()
            }
        })

        // Observe document body (or wait for it to be available)
        const attachObserver = () => {
            if (document.body && this.contentObserver) {
                this.contentObserver.observe(document.body)
                debugLog('Content observer initialized', {
                    initialHeight: this.lastDocumentHeight,
                    debounceMs: this.REFRESH_DEBOUNCE_MS,
                    cooldownMs: this.REFRESH_COOLDOWN_MS,
                    threshold: this.HEIGHT_CHANGE_THRESHOLD,
                })
            } else if (typeof window !== 'undefined') {
                // Body not ready yet, try again on next tick
                setTimeout(attachObserver, 10)
            }
        }
        attachObserver()
    }

    private debouncedRefreshScrollTriggers(): void {
        if (this.contentRefreshTimeout !== null && typeof window !== 'undefined') {
            window.clearTimeout(this.contentRefreshTimeout)
        }

        this.contentRefreshTimeout = window.setTimeout(() => {
            this.contentRefreshTimeout = null
            
            // Cooldown check: don't refresh too frequently
            const now = performance.now()
            const timeSinceLastRefresh = now - this.lastRefreshTime
            
            if (timeSinceLastRefresh < this.REFRESH_COOLDOWN_MS) {
                debugLog('ScrollTrigger refresh skipped (cooldown active)', {
                    timeSinceLastRefresh: Math.round(timeSinceLastRefresh),
                    cooldownMs: this.REFRESH_COOLDOWN_MS,
                })
                return
            }
            
            this.lastRefreshTime = now
            debugLog('Refreshing ScrollTriggers due to content change', {
                timeSinceLastRefresh: Math.round(timeSinceLastRefresh),
            })
            this.scheduleScrollTriggerRefresh()
        }, this.REFRESH_DEBOUNCE_MS)
    }

    refresh(): void {
        const frequencyChanged = this.syncDerivedConfig()
        ScrollTrigger.refresh()
        this.instances.forEach(({ surface, scrollTrigger, overrides }) => {
            if (frequencyChanged) {
                const shaderParams = this.extractShaderParams(overrides)
                surface.syncParameters(shaderParams)
                const shouldAnimate = this.shouldAnimate(overrides)
                surface.setAnimationActive(shouldAnimate && scrollTrigger.isActive)
            }
            surface.forceRender()
        })
        this.updateNormalizationReference()
    }

    handleDprChange(): void {
        const frequencyChanged = this.syncDerivedConfig()

        this.instances.forEach(({ surface, scrollTrigger, overrides }) => {
            surface.handleDprChange()
            if (frequencyChanged) {
                const shaderParams = this.extractShaderParams(overrides)
                surface.syncParameters(shaderParams)
                surface.forceRender()
                const shouldAnimate = this.shouldAnimate(overrides)
                surface.setAnimationActive(shouldAnimate && scrollTrigger.isActive)
            }
        })
        this.updateNormalizationReference()
    }

    /**
     * Manually refresh ScrollTrigger positions.
     * Useful after dynamic content loads or layout changes.
     */
    refreshScrollTriggers(): void {
        debugLog('Manual ScrollTrigger refresh requested')
        this.scheduleScrollTriggerRefresh()
    }

    getConfig(): FlutedImageConfig {
        this.syncDerivedConfig()
        return { ...this.config }
    }

    updateConfig(partial: Partial<FlutedImageConfig>): void {
        Object.assign(this.config, partial)
        const frequencyChanged = this.syncDerivedConfig()
        const maskUpdateRequested =
            partial.maskRevealStart !== undefined ||
            partial.maskRevealEnd !== undefined ||
            partial.disableMaskOnScroll !== undefined
        const zoomUpdateRequested = partial.disableZoomOnScroll !== undefined
        const scrollOffsetUpdateRequested =
            partial.scrollStartOffset !== undefined || partial.scrollEndOffset !== undefined
        const animationToggleRequested = partial.disableDrift !== undefined || frequencyChanged

        this.instances.forEach(({ surface, scrollTrigger, overrides }) => {
            const shaderParams = this.extractShaderParams(overrides)
            surface.syncParameters(shaderParams)
            surface.forceRender()

            if (maskUpdateRequested) {
                const progress = this.resolveEffectiveMaskProgress(scrollTrigger.progress, overrides)
                surface.setMaskProgress(progress)
            }

            if (zoomUpdateRequested) {
                const effectiveDisableZoom = overrides.disableZoomOnScroll ?? this.config.disableZoomOnScroll
                const zoomEnabled = !effectiveDisableZoom
                surface.setZoomEnabled(zoomEnabled)
            }

            if (scrollOffsetUpdateRequested) {
                scrollTrigger.vars.start = this.computeScrollStart()
                scrollTrigger.vars.end = this.computeScrollEnd()
            }

            if (animationToggleRequested) {
                const shouldAnimate = this.shouldAnimate(overrides)
                surface.setAnimationActive(shouldAnimate && scrollTrigger.isActive)
            }
        })

        if (maskUpdateRequested || scrollOffsetUpdateRequested) {
            this.scheduleScrollTriggerRefresh()
        }
    }

    private mountImage(image: HTMLImageElement, overrides?: Partial<FlutedImageConfig>): void {
        const instanceOverrides = overrides || {}
        debugLog('manager.mountImage start', {
            alreadyMounted: this.instances.has(image),
            src: image.currentSrc || image.src,
            overrides: instanceOverrides,
        })
        if (this.instances.has(image) || this.pendingMounts.has(image)) {
            return
        }
        debugLog('manager.mountImage creating FlutedImageInstance', {
            naturalWidth: image.naturalWidth,
            naturalHeight: image.naturalHeight,
        })
        const surface = new FlutedImageInstance(image, this.extractShaderParams(instanceOverrides), {
            onReady: () => {
                debugLog('manager.mountImage surface ready', {
                    displayDiagonal: surface.getDisplayDiagonal(),
                })
            },
            onError: (_instance, error) => {
                debugLog('manager.mountImage surface error', {
                    message: error instanceof Error ? error.message : 'unknown',
                })
                this.instances.delete(image)
                this.pendingMounts.delete(image)
                this.updateNormalizationReference()
            },
        })

        this.pendingMounts.set(image, { surface })

        surface.init()
            .then(() => {
                const pending = this.pendingMounts.get(image)
                if (!pending) {
                    return
                }
                debugLog('manager.mountImage init resolved', {
                    note: 'Mask progress will be set by ScrollTrigger',
                })
                // Don't set initial mask progress here - let ScrollTrigger set it with the actual scroll position
                surface.forceRender()
                try {
                    this.createScrollTrigger(image, surface, instanceOverrides)
                } catch (error) {
                    debugLog('manager.mountImage createScrollTrigger error', {
                        message: error instanceof Error ? error.message : 'unknown',
                    })
                    surface.destroy()
                    this.pendingMounts.delete(image)
                    this.updateNormalizationReference()
                    return
                }
                this.pendingMounts.delete(image)
            })
            .catch((error) => {
                debugLog('manager.mountImage init rejected', {
                    message: error instanceof Error ? error.message : 'unknown',
                })
                surface.destroy()
                this.pendingMounts.delete(image)
                this.updateNormalizationReference()
            })
    }

    private createScrollTrigger(image: HTMLImageElement, surface: FlutedImageInstance, overrides: Partial<FlutedImageConfig>): void {
        const triggerElement = image.parentElement ?? image
        const start = this.computeScrollStart()
        const end = this.computeScrollEnd()
        const triggerRect = triggerElement.getBoundingClientRect()
        const effectiveDisableMask = overrides.disableMaskOnScroll ?? this.config.disableMaskOnScroll
        const effectiveDisableZoom = overrides.disableZoomOnScroll ?? this.config.disableZoomOnScroll
        
        const effectiveDisableDrift = overrides.disableDrift ?? this.config.disableDrift
        const effectiveDriftSpeed = this.resolveEffectiveDriftSpeed(overrides)
        const effectiveFrequency = this.resolveEffectiveFrequency(overrides)
        const effectiveFreqDesktop = overrides.frequencyDesktop ?? this.config.frequencyDesktop
        const effectiveFreqMobile = overrides.frequencyMobile ?? this.config.frequencyMobile
        
        debugLog('manager.createScrollTrigger', {
            triggerTag: triggerElement.tagName,
            start,
            end,
            triggerTop: triggerRect.top,
            triggerBottom: triggerRect.bottom,
            viewportHeight: typeof window !== 'undefined' ? window.innerHeight : 0,
            src: image.currentSrc || image.src,
            overrides,
            effectiveDisableMask,
            effectiveDisableZoom,
            effectiveDisableDrift,
            effectiveDriftSpeed,
            effectiveFrequency,
            effectiveFreqDesktop,
            effectiveFreqMobile,
        })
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
                const maskProgress = this.resolveEffectiveMaskProgress(self.progress, overrides)
                surface.setMaskProgress(maskProgress)
                debugLog('manager.scrollTrigger.onUpdate', {
                    src: image.currentSrc || image.src,
                    rawProgress: self.progress,
                    maskProgress,
                    disableMaskOnScroll: effectiveDisableMask,
                    disableZoomOnScroll: effectiveDisableZoom,
                    effectiveDisableDrift: overrides.disableDrift ?? this.config.disableDrift,
                    effectiveFrequency: this.resolveEffectiveFrequency(overrides),
                    triggerTop: triggerElement.getBoundingClientRect().top,
                })
                if (!this.shouldAnimate(overrides)) {
                    surface.setAnimationActive(false)
                }
            },
            onRefresh: () => {
                surface.handleDprChange()
                surface.forceRender()
            },
        })

        surface.setAnimationActive(this.shouldAnimate(overrides) && scrollTrigger.isActive)
        surface.setMaskProgress(this.resolveEffectiveMaskProgress(scrollTrigger.progress, overrides))
        surface.setZoomEnabled(!effectiveDisableZoom)
        surface.forceRender()

        this.instances.set(image, {
            image,
            surface,
            scrollTrigger,
            overrides,
        })

        if (this.normalizationDiagonal) {
            surface.setNormalizationDiagonal(this.normalizationDiagonal)
        }

        this.scheduleScrollTriggerRefresh()
        this.updateNormalizationReference()
        debugLog('manager.createScrollTrigger completed', {
            progress: scrollTrigger.progress,
            isActive: scrollTrigger.isActive,
            initialMaskProgress: this.resolveEffectiveMaskProgress(scrollTrigger.progress, overrides),
            disableMaskOnScroll: effectiveDisableMask,
            disableZoomOnScroll: effectiveDisableZoom,
        })
    }

    unmountImage(image: HTMLImageElement): void {
        let removedInstance = false

        const record = this.instances.get(image)
        if (record) {
            record.scrollTrigger.kill()
            record.surface.destroy()
            this.instances.delete(image)
            removedInstance = true
        }

        const pending = this.pendingMounts.get(image)
        if (pending) {
            pending.surface.destroy()
            this.pendingMounts.delete(image)
        }

        if (removedInstance) {
            this.updateNormalizationReference()
            this.scheduleScrollTriggerRefresh()
        }
    }

    private scheduleScrollTriggerRefresh(): void {
        if (typeof window === 'undefined' || typeof window.requestAnimationFrame !== 'function') {
            ScrollTrigger.refresh()
            return
        }

        if (this.refreshHandle !== null) {
            return
        }

        this.refreshHandle = window.requestAnimationFrame(() => {
            this.refreshHandle = null
            ScrollTrigger.refresh()
        })
    }

    private evaluateMaskValue(rawProgress: number): number {
        const start = Math.min(Math.max(this.config.maskRevealStart, 0), 0.99)
        const end = Math.min(Math.max(this.config.maskRevealEnd, start + 0.01), 1)
        const range = Math.max(0.0001, end - start)
        const normalized = (rawProgress - start) / range
        const clamped = gsap.utils.clamp(0, 1, normalized)
      
        return 1 - clamped
    }

    public isMobileViewport(): boolean {
        if (typeof window === 'undefined') {
            return false
        }

        if (typeof window.matchMedia === 'function') {
            return window.matchMedia(`(max-width: ${MOBILE_BREAKPOINT_MAX_WIDTH}px)`).matches
        }

        const width = window.innerWidth || document.documentElement?.clientWidth || 0
        if (!Number.isFinite(width) || width <= 0) {
            return false
        }
        return width <= MOBILE_BREAKPOINT_MAX_WIDTH
    }

    private resolveFrequencyForViewport(isMobile: boolean, overrides?: Partial<FlutedImageConfig>): number {
        const effectiveFreqDesktop = overrides?.frequencyDesktop ?? this.config.frequencyDesktop
        const effectiveFreqMobile = overrides?.frequencyMobile ?? this.config.frequencyMobile
        const candidate = isMobile ? effectiveFreqMobile : effectiveFreqDesktop
        if (typeof candidate === 'number' && Number.isFinite(candidate)) {
            return candidate
        }
        return DEFAULT_CONFIG.freq
    }

    private syncDerivedConfig(): boolean {
        const isMobile = this.isMobileViewport()
        const nextFrequency = this.resolveFrequencyForViewport(isMobile)
        const frequencyChanged = this.config.freq !== nextFrequency
        this.config.freq = nextFrequency
        return frequencyChanged
    }

    private resolveEffectiveFrequency(overrides?: Partial<FlutedImageConfig>): number {
        const isMobile = this.isMobileViewport()
        return this.resolveFrequencyForViewport(isMobile, overrides)
    }

    private resolveEffectiveMaskProgress(rawProgress: number, overrides?: Partial<FlutedImageConfig>): number {
        const effectiveDisableMask = overrides?.disableMaskOnScroll ?? this.config.disableMaskOnScroll
        if (effectiveDisableMask) {
            return 1
        }
        return this.evaluateMaskValue(rawProgress)
    }

    private resolveEffectiveDriftSpeed(overrides?: Partial<FlutedImageConfig>): number {
        const effectiveDisableDrift = overrides?.disableDrift ?? this.config.disableDrift
        if (effectiveDisableDrift) {
            return 0
        }
        return this.config.driftSpeed
    }

    private shouldAnimate(overrides?: Partial<FlutedImageConfig>): boolean {
        const effectiveDisableDrift = overrides?.disableDrift ?? this.config.disableDrift
        return !effectiveDisableDrift
    }

    private computeScrollStart(): string {
        const offset = this.config.scrollStartOffset || 0
        if (offset === 0) {
            return 'top bottom'
        }
        const absOffset = Math.abs(offset)
        const modifier = offset >= 0 ? '+=' : '-='
        const value = `top bottom${modifier}${absOffset}`
        debugLog('manager.computeScrollStart', {
            offset,
            value,
        })
        return value
    }

    private computeScrollEnd(): string {
        const offset = this.config.scrollEndOffset || 0
        if (offset === 0) {
            return 'bottom top'
        }
        const absOffset = Math.abs(offset)
        const modifier = offset >= 0 ? '+=' : '-='
        const value = `bottom top${modifier}${absOffset}`
        debugLog('manager.computeScrollEnd', {
            offset,
            value,
        })
        return value
    }

    private updateNormalizationReference(): void {
        let minDiagonal = Infinity
        this.instances.forEach(({ surface }) => {
            const diagonal = surface.getDisplayDiagonal()
            if (diagonal > 0 && diagonal < minDiagonal) {
                minDiagonal = diagonal
            }
        })

        if (!Number.isFinite(minDiagonal) || minDiagonal === Infinity) {
            this.normalizationDiagonal = null
            return
        }

        if (this.normalizationDiagonal === minDiagonal) {
            return
        }

        this.normalizationDiagonal = minDiagonal

        this.instances.forEach(({ surface }) => {
            surface.setNormalizationDiagonal(minDiagonal)
        })
        debugLog('manager.updateNormalizationReference', {
            minDiagonal,
        })
    }

    private extractShaderParams(overrides?: Partial<FlutedImageConfig>): FlutedImageParams {
        this.syncDerivedConfig()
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
            zoomAmount,
        } = this.config

        const freq = this.resolveEffectiveFrequency(overrides)
        const driftSpeed = this.resolveEffectiveDriftSpeed(overrides)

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
            zoomAmount,
        }
    }
}
