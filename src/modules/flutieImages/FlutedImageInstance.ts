import { createProgram, createShader, fragmentShaderSource, vertexShaderSource } from './shaders'

declare global {
    interface Window {
        FLUTED_IMAGE_DEBUG?: boolean
        __flutedImageDebugActive?: boolean
    }
}

export type FlutedImageParams = {
    amp: number
    freq: number
    driftSpeed: number
    chromaticAberration: number
    highlight: number
    shadow: number
    highlightFocus: number
    bevelIntensity: number
    bevelWidth: number
    stainScale: number
    stainIntensity: number
    noiseInfluence: number
    colorBleed: number
    maskFeather: number
    fluteAngle: number
    diagonalDirection: number
    zoomAmount: number
}

export const DEFAULT_PARAMS: FlutedImageParams = {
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
}

export type FlutedImageInstanceHooks = {
    onReady?: (instance: FlutedImageInstance) => void
    onError?: (instance: FlutedImageInstance, error: unknown) => void
}

const DEBUG_PREFIX = '[FlutieDebug]'
const SAFARI_MAX_SURFACE_DIMENSION = 1024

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

function waitForImage(image: HTMLImageElement): Promise<void> {
    if (image.complete && image.naturalWidth > 0) {
        debugLog('instance.waitForImage immediate', {
            src: image.currentSrc || image.src,
            naturalWidth: image.naturalWidth,
            naturalHeight: image.naturalHeight,
        })
        return Promise.resolve()
    }

    debugLog('instance.waitForImage pending load', {
        src: image.currentSrc || image.src,
        complete: image.complete,
        naturalWidth: image.naturalWidth,
        naturalHeight: image.naturalHeight,
    })

    return new Promise((resolve, reject) => {
        const cleanup = () => {
            image.removeEventListener('load', handleLoad)
            image.removeEventListener('error', handleError)
        }

        const handleLoad = () => {
            cleanup()
            debugLog('instance.waitForImage load event', {
                src: image.currentSrc || image.src,
                naturalWidth: image.naturalWidth,
                naturalHeight: image.naturalHeight,
            })
            resolve()
        }

        const handleError = (event: Event) => {
            cleanup()
            debugLog('instance.waitForImage error event', {
                src: image.currentSrc || image.src,
            })
            reject(event)
        }

        image.addEventListener('load', handleLoad, { once: true })
        image.addEventListener('error', handleError, { once: true })
    })
}

function detectMobileSafari(): boolean {
    if (typeof navigator === 'undefined') {
        return false
    }

    const ua = navigator.userAgent || ''
    const isIOS = /iP(ad|hone|od)/.test(ua)
    const isTouchMac = /Macintosh/.test(ua) && typeof document !== 'undefined' && 'ontouchend' in document
    return isIOS || isTouchMac
}

interface UniformLocations {
    time: WebGLUniformLocation | null
    resolution: WebGLUniformLocation | null
    imageResolution: WebGLUniformLocation | null
    amp: WebGLUniformLocation | null
    freq: WebGLUniformLocation | null
    driftSpeed: WebGLUniformLocation | null
    chromaticAberration: WebGLUniformLocation | null
    highlight: WebGLUniformLocation | null
    shadow: WebGLUniformLocation | null
    highlightFocus: WebGLUniformLocation | null
    bevelIntensity: WebGLUniformLocation | null
    bevelWidth: WebGLUniformLocation | null
    stainScale: WebGLUniformLocation | null
    stainIntensity: WebGLUniformLocation | null
    noiseInfluence: WebGLUniformLocation | null
    colorBleed: WebGLUniformLocation | null
    maskProgress: WebGLUniformLocation | null
    maskFeather: WebGLUniformLocation | null
    fluteAngle: WebGLUniformLocation | null
    diagonalDirection: WebGLUniformLocation | null
    zoomAmount: WebGLUniformLocation | null
    zoomProgress: WebGLUniformLocation | null
}

export class FlutedImageInstance {
    private image: HTMLImageElement
    private params: FlutedImageParams
    private canvas: HTMLCanvasElement | null = null
    private surface: HTMLElement | null = null
    private controlsButton: HTMLElement | null = null
    private gl: WebGLRenderingContext | WebGL2RenderingContext | null = null
    private program: WebGLProgram | null = null
    private uniformLocations: UniformLocations | null = null
    private texture: WebGLTexture | null = null
    private vertexBuffer: WebGLBuffer | null = null
    private uvBuffer: WebGLBuffer | null = null
    private rafHandle: number | null = null
    private animationActive = true
    private startTime = performance.now()
    private maskProgress = 0
    private needsRender = true
    private disposed = false
    private hooks: FlutedImageInstanceHooks
    private resizeObserver: ResizeObserver | null = null
    private fallbackResizeCleanup: (() => void) | null = null
    private dpr = window.devicePixelRatio || 1
    private normalizationDiagonal = 1
    private displayDiagonal = 0
    private zoomProgress = 0
    private zoomEnabled = true
    private hasHostPositionOverride = false
    private hasHostOverflowOverride = false
    private hostPositionPrev: string | null = null
    private hostOverflowPrev: string | null = null
    private originalImageOpacity: string | null = null
    private originalImageVisibility: string | null = null
    private host: HTMLElement | null = null
    private preferredBorderRadius = ''
    private textureSource: HTMLImageElement | null = null
    private debugLoggedFirstRender = false
    private readonly isMobileSafari: boolean

    constructor(image: HTMLImageElement, params: FlutedImageParams, hooks: FlutedImageInstanceHooks = {}) {
        this.image = image
        this.params = { ...params }
        this.hooks = hooks
        this.isMobileSafari = detectMobileSafari()
        debugLog('instance.constructor', {
            src: image.currentSrc || image.src,
            naturalWidth: image.naturalWidth,
            naturalHeight: image.naturalHeight,
        })
    }

    async init(): Promise<void> {
        try {
            debugLog('instance.init start')
            await waitForImage(this.image)
            debugLog('instance.init image ready')
            this.textureSource = this.image
            this.prepareDom()
            debugLog('instance.init DOM prepared', {
                hostTag: this.host?.tagName,
            })
            this.createContext()
            debugLog('instance.init context created', {
                hasProgram: Boolean(this.program),
            })
            this.createGeometry()
            debugLog('instance.init geometry created')
            await this.createTexture()
            this.updateViewport()
            debugLog('instance.init viewport updated', {
                width: this.canvas?.width,
                height: this.canvas?.height,
            })
            this.startAnimationLoop()
            debugLog('instance.init animation loop started')
            this.hooks.onReady?.(this)
            debugLog('instance.init complete')
        } catch (error) {
            debugLog('instance.init error', {
                message: error instanceof Error ? error.message : 'unknown',
            })
            this.hooks.onError?.(this, error)
            throw error
        }
    }

    destroy(): void {
        debugLog('instance.destroy', {
            disposed: this.disposed,
        })
        this.disposed = true
        if (this.rafHandle !== null) {
            cancelAnimationFrame(this.rafHandle)
            this.rafHandle = null
        }

        if (this.resizeObserver) {
            this.resizeObserver.disconnect()
            this.resizeObserver = null
        }

        if (this.fallbackResizeCleanup) {
            this.fallbackResizeCleanup()
            this.fallbackResizeCleanup = null
        }

        if (this.gl && this.program) {
            this.gl.deleteProgram(this.program)
        }

        if (this.gl && this.texture) {
            this.gl.deleteTexture(this.texture)
        }

        if (this.gl && this.vertexBuffer) {
            this.gl.deleteBuffer(this.vertexBuffer)
        }

        if (this.gl && this.uvBuffer) {
            this.gl.deleteBuffer(this.uvBuffer)
        }

        if (this.canvas && this.canvas.parentElement) {
            this.canvas.parentElement.remove()
        }

        if (this.host && this.hasHostPositionOverride) {
            if (this.hostPositionPrev) {
                this.host.style.position = this.hostPositionPrev
            } else {
                this.host.style.removeProperty('position')
            }
        }

        if (this.host && this.hasHostOverflowOverride) {
            if (this.hostOverflowPrev) {
                this.host.style.overflow = this.hostOverflowPrev
            } else {
                this.host.style.removeProperty('overflow')
            }
        }

        this.restoreImageStyles()

        this.gl = null
        this.canvas = null
        this.surface = null
        this.controlsButton = null
        this.program = null
        this.uniformLocations = null
        this.texture = null
        this.vertexBuffer = null
        this.uvBuffer = null
        this.textureSource = null
    }

    setMaskProgress(progress: number): void {
        const clamped = Math.max(0, Math.min(1, progress))
        if (clamped !== this.maskProgress) {
           
            this.maskProgress = clamped
            this.needsRender = true
            this.ensureTicking()
        }
    }

    syncParameters(params: FlutedImageParams): void {
        this.params = { ...params }
        debugLog('instance.syncParameters', params)
        this.needsRender = true
        this.ensureTicking()
    }

    setNormalizationDiagonal(diagonal: number): void {
        if (!Number.isFinite(diagonal) || diagonal <= 0) {
            return
        }
        if (this.normalizationDiagonal !== diagonal) {
            debugLog('instance.setNormalizationDiagonal', {
                previous: this.normalizationDiagonal,
                next: diagonal,
            })
            this.normalizationDiagonal = diagonal
            this.needsRender = true
            this.ensureTicking()
        }
    }

    getDisplayDiagonal(): number {
        return this.displayDiagonal
    }

    private computeZoomProgress(): number {
        if (typeof window === 'undefined') {
            return 0
        }

        // Use the untransformed image dimensions for consistent sizing calculations
        const { width: imageWidth, height: imageHeight } = this.getUntransformedImageDimensions()
        if (imageWidth === 0 || imageHeight === 0) {
            return 0
        }

        // Get the image's position in the viewport (this accounts for transforms)
        const rect = this.image.getBoundingClientRect()
        const viewportHeight = window.innerHeight || document.documentElement?.clientHeight || 0
        if (viewportHeight <= 0) {
            return 0
        }

        const startThreshold = viewportHeight * 0.8
        const distance = startThreshold - rect.top
        const totalTravel = startThreshold + imageHeight // Use untransformed height for consistent zoom calculation
        if (totalTravel <= 0) {
            return 1
        }

        const progress = distance / totalTravel
        return Math.min(1, Math.max(0, progress))
    }

    forceRender(): void {
        debugLog('instance.forceRender invoked')
        this.needsRender = true
        this.ensureTicking()
    }

    handleDprChange(): void {
        const devicePixelRatio = window.devicePixelRatio || 1
        this.dpr = this.isMobileSafari ? Math.min(devicePixelRatio, 2) : devicePixelRatio
        debugLog('instance.handleDprChange', {
            dpr: this.dpr,
        })
        this.updateViewport()
        this.ensureTicking()
    }

    setAnimationActive(active: boolean): void {
        if (this.animationActive === active) {
            return
        }

        debugLog('instance.setAnimationActive', {
            previous: this.animationActive,
            next: active,
        })
        this.animationActive = active
        if (active) {
            this.ensureTicking()
        }
    }

    setZoomEnabled(enabled: boolean): void {
        if (this.zoomEnabled === enabled) {
            return
        }

        debugLog('instance.setZoomEnabled', {
            previous: this.zoomEnabled,
            next: enabled,
        })
        this.zoomEnabled = enabled
        this.needsRender = true
        this.ensureTicking()
    }

    private prepareDom(): void {
        const host = this.image.parentElement
        if (!host) {
            throw new Error('FlutedImageInstance requires the image to have a parent element.')
        }
        this.host = host as HTMLElement
        debugLog('instance.prepareDom host resolved', {
            hostTag: host.tagName,
        })

        const computed = window.getComputedStyle(host)
        if (computed.position === 'static') {
            this.hasHostPositionOverride = true
            this.hostPositionPrev = host.style.position || null
            host.style.position = 'relative'
            debugLog('instance.prepareDom applied position override')
        }

        if (computed.overflow !== 'hidden') {
            this.hasHostOverflowOverride = true
            this.hostOverflowPrev = host.style.overflow || null
            host.style.overflow = 'hidden'
            debugLog('instance.prepareDom applied overflow override')
        }

        this.originalImageOpacity = this.image.style.opacity || null
        this.originalImageVisibility = this.image.style.visibility || null
        this.image.style.opacity = '0'
        this.image.style.visibility = 'hidden'

        const overlay = document.createElement('div')
        overlay.className = 'fluted-image-surface'
        overlay.style.position = 'absolute'
        overlay.style.top = '0'
        overlay.style.left = '0'
        overlay.style.width = '100%' // Will be updated in updateViewport() to match image dimensions
        overlay.style.height = '100%' // Will be updated in updateViewport() to match image dimensions
        overlay.style.pointerEvents = 'none'
        overlay.style.zIndex = '1'
        overlay.style.display = 'block'
        overlay.style.transform = 'translateZ(0)'

        this.canvas = document.createElement('canvas')
        this.canvas.className = 'fluted-image-canvas'
        this.canvas.style.width = '100%'
        this.canvas.style.height = '100%'
        this.canvas.style.display = 'block'
        if (this.isMobileSafari) {
            this.canvas.style.setProperty('-webkit-transform', 'translate3d(0,0,0)')
        }

        this.preferredBorderRadius = this.resolveBorderRadius()
        if (this.preferredBorderRadius) {
            overlay.style.borderRadius = this.preferredBorderRadius
            this.canvas.style.borderRadius = this.preferredBorderRadius
            debugLog('instance.prepareDom applied border radius', {
                preferredBorderRadius: this.preferredBorderRadius,
            })
        }

        overlay.appendChild(this.canvas)
        host.appendChild(overlay)
        this.surface = overlay
        
        // Add controls button if drift is enabled
        this.createControlsButton()
        
        debugLog('instance.prepareDom overlay appended')

        if (typeof window !== 'undefined' && 'ResizeObserver' in window) {
            this.resizeObserver = new ResizeObserver(() => {
                this.updateViewport()
                this.ensureTicking()
            })
            // Observe the image element itself to track its actual rendered size
            this.resizeObserver.observe(this.image)
            debugLog('instance.prepareDom resize observer attached to image')
        } else if (typeof window !== 'undefined') {
            const handleResize = () => {
                this.updateViewport()
                this.ensureTicking()
            }

            window.addEventListener('resize', handleResize, { passive: true })
            window.addEventListener('orientationchange', handleResize, { passive: true })
            this.fallbackResizeCleanup = () => {
                window.removeEventListener('resize', handleResize)
                window.removeEventListener('orientationchange', handleResize)
            }

            handleResize()
            debugLog('instance.prepareDom resize observer fallback', {
                reason: 'ResizeObserver unavailable',
            })
        }
    }

    private restoreImageStyles(): void {
        if (this.originalImageOpacity !== null) {
            this.image.style.opacity = this.originalImageOpacity
        } else {
            this.image.style.removeProperty('opacity')
        }

        if (this.originalImageVisibility !== null) {
            this.image.style.visibility = this.originalImageVisibility
        } else {
            this.image.style.removeProperty('visibility')
        }
    }

    private resolveBorderRadius(): string {
        const elements: HTMLElement[] = []
        elements.push(this.image)
        if (this.host) {
            elements.push(this.host)
        }

        for (const el of elements) {
            const style = window.getComputedStyle(el)
            const radiusProps = [
                style.borderTopLeftRadius,
                style.borderTopRightRadius,
                style.borderBottomRightRadius,
                style.borderBottomLeftRadius,
            ]
            const hasRadius = radiusProps.some((val) => {
                return val !== '0px' && val !== '0'
            })
            if (hasRadius) {
                return `${style.borderTopLeftRadius} ${style.borderTopRightRadius} ${style.borderBottomRightRadius} ${style.borderBottomLeftRadius}`
            }
        }

        return ''
    }

    private createContext(): void {
        if (!this.canvas) {
            throw new Error('Canvas not created')
        }

        const contextOptions: WebGLContextAttributes = this.isMobileSafari
            ? {
                  alpha: false,
                  antialias: false,
                  depth: false,
                  stencil: false,
                  preserveDrawingBuffer: false,
                  powerPreference: 'default',
              }
            : {
                  alpha: true,
                  antialias: true,
                  depth: false,
                  stencil: false,
                  preserveDrawingBuffer: false,
                  powerPreference: 'high-performance',
              }

        const gl = this.canvas.getContext('webgl2', contextOptions) ||
            this.canvas.getContext('webgl', contextOptions) ||
            this.canvas.getContext('experimental-webgl', contextOptions)

        if (!gl) {
            throw new Error('Unable to create WebGL context for fluted image surface')
        }

        this.gl = gl
        const contextType =
            typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext
                ? 'webgl2'
                : 'webgl'
        debugLog('instance.createContext acquired WebGL context', {
            contextType,
            isMobileSafari: this.isMobileSafari,
        })

        const vertexShader = createShader(gl, gl.VERTEX_SHADER, vertexShaderSource)
        const fragmentShader = createShader(gl, gl.FRAGMENT_SHADER, fragmentShaderSource)
        this.program = createProgram(gl, vertexShader, fragmentShader)

        if (!this.program) {
            throw new Error('Failed to create WebGL program for fluted image surface')
        }

        this.uniformLocations = {
            time: gl.getUniformLocation(this.program, 'u_time'),
            resolution: gl.getUniformLocation(this.program, 'u_resolution'),
            imageResolution: gl.getUniformLocation(this.program, 'u_imageResolution'),
            amp: gl.getUniformLocation(this.program, 'u_amp'),
            freq: gl.getUniformLocation(this.program, 'u_freq'),
            driftSpeed: gl.getUniformLocation(this.program, 'u_driftSpeed'),
            chromaticAberration: gl.getUniformLocation(this.program, 'u_chromaticAberration'),
            highlight: gl.getUniformLocation(this.program, 'u_highlight'),
            shadow: gl.getUniformLocation(this.program, 'u_shadow'),
            highlightFocus: gl.getUniformLocation(this.program, 'u_highlightFocus'),
            bevelIntensity: gl.getUniformLocation(this.program, 'u_bevelIntensity'),
            bevelWidth: gl.getUniformLocation(this.program, 'u_bevelWidth'),
            stainScale: gl.getUniformLocation(this.program, 'u_stainScale'),
            stainIntensity: gl.getUniformLocation(this.program, 'u_stainIntensity'),
            noiseInfluence: gl.getUniformLocation(this.program, 'u_noiseInfluence'),
            colorBleed: gl.getUniformLocation(this.program, 'u_colorBleed'),
            maskProgress: gl.getUniformLocation(this.program, 'u_maskProgress'),
            maskFeather: gl.getUniformLocation(this.program, 'u_maskFeather'),
            fluteAngle: gl.getUniformLocation(this.program, 'u_fluteAngle'),
            diagonalDirection: gl.getUniformLocation(this.program, 'u_diagonalDirection'),
            zoomAmount: gl.getUniformLocation(this.program, 'u_zoomAmount'),
            zoomProgress: gl.getUniformLocation(this.program, 'u_zoomProgress'),
        }

        gl.useProgram(this.program)

        const textureIndex = 0
        const samplerLocation = gl.getUniformLocation(this.program, 'u_image')
        if (samplerLocation) {
            gl.uniform1i(samplerLocation, textureIndex)
        }
        debugLog('instance.createContext program configured', {
            hasUniformLocations: Boolean(this.uniformLocations),
        })
    }

    private createGeometry(): void {
        if (!this.gl || !this.program) {
            throw new Error('WebGL context not ready')
        }
        const gl = this.gl

        const positions = new Float32Array([
            -1, -1,
            1, -1,
            -1, 1,
            -1, 1,
            1, -1,
            1, 1,
        ])

        const texCoords = new Float32Array([
            0, 0,
            1, 0,
            0, 1,
            0, 1,
            1, 0,
            1, 1,
        ])

        const positionLocation = gl.getAttribLocation(this.program, 'a_position')
        const texCoordLocation = gl.getAttribLocation(this.program, 'a_texCoord')

        this.vertexBuffer = gl.createBuffer()
        gl.bindBuffer(gl.ARRAY_BUFFER, this.vertexBuffer)
        gl.bufferData(gl.ARRAY_BUFFER, positions, gl.STATIC_DRAW)
        gl.enableVertexAttribArray(positionLocation)
        gl.vertexAttribPointer(positionLocation, 2, gl.FLOAT, false, 0, 0)

        this.uvBuffer = gl.createBuffer()
        gl.bindBuffer(gl.ARRAY_BUFFER, this.uvBuffer)
        gl.bufferData(gl.ARRAY_BUFFER, texCoords, gl.STATIC_DRAW)
        gl.enableVertexAttribArray(texCoordLocation)
        gl.vertexAttribPointer(texCoordLocation, 2, gl.FLOAT, false, 0, 0)

        gl.bindBuffer(gl.ARRAY_BUFFER, null)
        debugLog('instance.createGeometry buffers initialized')
    }

    private createControlsButton(): void {
        // Only show controls if drift is enabled (driftSpeed > 0)
        if (this.params.driftSpeed <= 0) {
            return
        }

        const controlsContainer = document.createElement('div')
        controlsContainer.className = 'flute-media-controls'
        controlsContainer.style.position = 'absolute'
        controlsContainer.style.bottom = '12px'
        controlsContainer.style.right = '12px'
        controlsContainer.style.zIndex = '2'
        controlsContainer.style.pointerEvents = 'auto'

        const playPauseContainer = document.createElement('div')
        playPauseContainer.className = 'flute-play-pause-container'

        const button = document.createElement('button')
        button.className = 'flute-play-pause-button'
        button.setAttribute('type', 'button')
        button.setAttribute('aria-label', 'Pause animation')
        button.setAttribute('aria-pressed', 'false')
        button.style.background = 'rgba(255, 255, 255, 0)'
        button.style.border = '1px solid rgba(255, 255, 255, 0.6)'
        button.style.borderRadius = '50%'
        button.style.width = '32px'
        button.style.height = '32px'
        button.style.cursor = 'pointer'
        button.style.display = 'flex'
        button.style.alignItems = 'center'
        button.style.justifyContent = 'center'
        button.style.color = 'white'
        button.style.transition = 'background-color 0.2s ease'

        // Play icon (hidden by default since animation is active)
        const playIcon = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
        playIcon.setAttribute('class', 'flute-play-icon')
        playIcon.setAttribute('viewBox', '0 0 24 24')
        playIcon.setAttribute('fill', 'white')
        playIcon.setAttribute('aria-hidden', 'true')
        playIcon.style.width = '16px'
        playIcon.style.height = '16px'
        playIcon.style.display = 'none'
        const playPath = document.createElementNS('http://www.w3.org/2000/svg', 'path')
        playPath.setAttribute('d', 'M8 5v14l11-7z')
        playIcon.appendChild(playPath)

        // Pause icon (visible by default since animation is active)
        const pauseIcon = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
        pauseIcon.setAttribute('class', 'flute-pause-icon')
        pauseIcon.setAttribute('viewBox', '0 0 24 24')
        pauseIcon.setAttribute('fill', 'white')
        pauseIcon.setAttribute('aria-hidden', 'true')
        pauseIcon.style.width = '16px'
        pauseIcon.style.height = '16px'
        pauseIcon.style.display = 'block'
        const pausePath = document.createElementNS('http://www.w3.org/2000/svg', 'path')
        pausePath.setAttribute('d', 'M6 19h4V5H6v14zm8-14v14h4V5h-4z')
        pauseIcon.appendChild(pausePath)

        button.appendChild(playIcon)
        button.appendChild(pauseIcon)

        // Add hover and focus effects
        button.addEventListener('mouseenter', () => {
            button.style.background = 'rgba(255, 255, 255, 0.1)'
        })
        button.addEventListener('mouseleave', () => {
            button.style.background = 'rgba(255, 255, 255, 0)'
        })
        button.addEventListener('focus', () => {
            button.style.outline = '1px solid rgba(255, 255, 255, 0.7)'
            button.style.outlineOffset = '2px'
        })
        button.addEventListener('blur', () => {
            button.style.outline = 'none'
        })

        // Toggle animation on click
        button.addEventListener('click', () => {
            const isCurrentlyActive = this.animationActive
            this.setAnimationActive(!isCurrentlyActive)
            
            // Update button icons and accessibility attributes
            if (isCurrentlyActive) {
                // Animation was active, now paused - show play icon
                playIcon.style.display = 'block'
                pauseIcon.style.display = 'none'
                button.setAttribute('aria-label', 'Play animation')
                button.setAttribute('aria-pressed', 'true')
            } else {
                // Animation was paused, now active - show pause icon
                playIcon.style.display = 'none'
                pauseIcon.style.display = 'block'
                button.setAttribute('aria-label', 'Pause animation')
                button.setAttribute('aria-pressed', 'false')
            }
        })

        playPauseContainer.appendChild(button)
        controlsContainer.appendChild(playPauseContainer)

        if (this.surface) {
            this.surface.appendChild(controlsContainer)
            this.controlsButton = controlsContainer
        }
    }

    private getUntransformedImageDimensions(): { width: number; height: number } {
        // Get the natural dimensions of the image
        const naturalWidth = this.image.naturalWidth
        const naturalHeight = this.image.naturalHeight
        
        // Get all relevant sizing information for debugging
        const attrWidth = this.image.getAttribute('width')
        const attrHeight = this.image.getAttribute('height')
        const computedStyle = window.getComputedStyle(this.image)
        const boundingRect = this.image.getBoundingClientRect()
        
        
        if (naturalWidth === 0 || naturalHeight === 0) {
            debugLog('instance.getUntransformedImageDimensions zero natural dimensions', {
                naturalWidth,
                naturalHeight,
            })
            return { width: 0, height: 0 }
        }

        // Try to get the actual rendered size without transforms
        // Use offsetWidth/offsetHeight as they represent the element's layout size
        const layoutWidth = this.image.offsetWidth
        const layoutHeight = this.image.offsetHeight
        
        if (layoutWidth > 0 && layoutHeight > 0) {
            return { width: layoutWidth, height: layoutHeight }
        }
        
        // Fallback to clientWidth/clientHeight
        const clientWidth = this.image.clientWidth
        const clientHeight = this.image.clientHeight
        
        if (clientWidth > 0 && clientHeight > 0) {
            return { width: clientWidth, height: clientHeight }
        }
        
        // Check for explicit width/height attributes
        if (attrWidth && attrHeight) {
            const width = parseFloat(attrWidth)
            const height = parseFloat(attrHeight)
            if (!isNaN(width) && !isNaN(height) && width > 0 && height > 0) {
                return { width, height }
            }
        }
        
        // If only width attribute is set, calculate height maintaining aspect ratio
        if (attrWidth && !attrHeight) {
            const width = parseFloat(attrWidth)
            if (!isNaN(width) && width > 0) {
                const height = (width * naturalHeight) / naturalWidth
                return { width, height }
            }
        }
        
        // If only height attribute is set, calculate width maintaining aspect ratio
        if (!attrWidth && attrHeight) {
            const height = parseFloat(attrHeight)
            if (!isNaN(height) && height > 0) {
                const width = (height * naturalWidth) / naturalHeight
                return { width, height }
            }
        }

        // Get the computed style to determine how the image is sized
        const displayWidth = computedStyle.width
        const displayHeight = computedStyle.height
        
        // If explicit width/height are set in CSS, use those
        if (displayWidth !== 'auto' && displayHeight !== 'auto') {
            const width = parseFloat(displayWidth)
            const height = parseFloat(displayHeight)
            if (!isNaN(width) && !isNaN(height) && width > 0 && height > 0) {
                return { width, height }
            }
        }
        
        // If only width is set in CSS, calculate height maintaining aspect ratio
        if (displayWidth !== 'auto') {
            const width = parseFloat(displayWidth)
            if (!isNaN(width) && width > 0) {
                const height = (width * naturalHeight) / naturalWidth
                return { width, height }
            }
        }
        
        // If only height is set in CSS, calculate width maintaining aspect ratio
        if (displayHeight !== 'auto') {
            const height = parseFloat(displayHeight)
            if (!isNaN(height) && height > 0) {
                const width = (height * naturalWidth) / naturalHeight
                return { width, height }
            }
        }
        
        // Final fallback: use the image's natural dimensions scaled to fit the container
        return { width: boundingRect.width, height: boundingRect.height }
    }

    private updateViewport(): void {
        if (!this.canvas || !this.gl || !this.uniformLocations) {
            debugLog('instance.updateViewport skipped', {
                hasCanvas: Boolean(this.canvas),
                hasGl: Boolean(this.gl),
                hasUniforms: Boolean(this.uniformLocations),
            })
            return
        }
        
        // Get the untransformed dimensions of the image
        const { width: imageWidth, height: imageHeight } = this.getUntransformedImageDimensions()
        if (imageWidth === 0 || imageHeight === 0) {
            debugLog('instance.updateViewport zero untransformed dimensions', {
                imageWidth,
                imageHeight,
            })
            return
        }

        const devicePixelRatio = window.devicePixelRatio || 1
        const effectiveDpr = this.isMobileSafari ? Math.min(devicePixelRatio, 2) : devicePixelRatio
        this.dpr = effectiveDpr

        const maxDimension = this.isMobileSafari ? SAFARI_MAX_SURFACE_DIMENSION : Number.POSITIVE_INFINITY
        const targetWidth = Math.round(imageWidth * effectiveDpr)
        const targetHeight = Math.round(imageHeight * effectiveDpr)
        const width = Math.max(1, Math.min(targetWidth, maxDimension))
        const height = Math.max(1, Math.min(targetHeight, maxDimension))

        if (this.canvas.width !== width || this.canvas.height !== height) {
            this.canvas.width = width
            this.canvas.height = height
            this.needsRender = true
            debugLog('instance.updateViewport resized canvas', {
                width,
                height,
                dpr: this.dpr,
                imageWidth,
                imageHeight,
                capped: this.isMobileSafari && (targetWidth > width || targetHeight > height),
            })
        }

        // Set canvas CSS size to match the untransformed image dimensions
        this.canvas.style.width = `${imageWidth}px`
        this.canvas.style.height = `${imageHeight}px`
        
        // Set surface wrapper size and position to match the actual image position
        if (this.surface) {
            // Get the image's position within its container
            const imageRect = this.image.getBoundingClientRect()
            const hostRect = this.host?.getBoundingClientRect()
            
            if (hostRect) {
                // Calculate the image's offset from the top-left of its container
                const offsetX = imageRect.left - hostRect.left
                const offsetY = imageRect.top - hostRect.top
                
                // Position the surface to match the image's actual position
                this.surface.style.left = `${offsetX}px`
                this.surface.style.top = `${offsetY}px`
            }
            
            // Set the surface size to match the image dimensions
            this.surface.style.width = `${imageWidth}px`
            this.surface.style.height = `${imageHeight}px`
        }
        

        const textureSource = this.textureSource ?? this.image

        this.gl.viewport(0, 0, this.canvas.width, this.canvas.height)
        this.gl.useProgram(this.program)
        this.gl.uniform2f(this.uniformLocations.resolution, this.canvas.width, this.canvas.height)
        this.gl.uniform2f(
            this.uniformLocations.imageResolution,
            textureSource.naturalWidth,
            textureSource.naturalHeight,
        )

        this.displayDiagonal = Math.hypot(this.canvas.width, this.canvas.height)
        if (this.normalizationDiagonal <= 1 && this.displayDiagonal > 0) {
            this.normalizationDiagonal = this.displayDiagonal
        }
        debugLog('instance.updateViewport uniforms updated', {
            canvasWidth: this.canvas.width,
            canvasHeight: this.canvas.height,
            displayDiagonal: this.displayDiagonal,
            normalizationDiagonal: this.normalizationDiagonal,
        })
    }

    private startAnimationLoop(): void {
        debugLog('instance.startAnimationLoop')
        this.ensureTicking()
    }

    private ensureTicking(): void {
        if (this.disposed) {
            return
        }
        if (this.rafHandle === null) {
            this.rafHandle = requestAnimationFrame(this.tick)
        }
    }

    private tick = () => {
        if (this.disposed) {
            this.rafHandle = null
            return
        }

        this.rafHandle = null

        if (this.animationActive || this.needsRender) {
            this.render()
        }

        if (this.animationActive || this.needsRender) {
            this.ensureTicking()
        }
    }

    private render(): void {
        if (!this.canvas || !this.gl || !this.program || !this.uniformLocations || !this.texture) {
            debugLog('instance.render skipped due to missing context', {
                hasCanvas: Boolean(this.canvas),
                hasGl: Boolean(this.gl),
                hasProgram: Boolean(this.program),
                hasUniforms: Boolean(this.uniformLocations),
                hasTexture: Boolean(this.texture),
            })
            return
        }

        const gl = this.gl
        gl.useProgram(this.program)

        const elapsed = (performance.now() - this.startTime) / 1000
        gl.uniform1f(this.uniformLocations.time, elapsed)
        const computedZoomProgress = this.computeZoomProgress()
        this.zoomProgress = this.zoomEnabled ? computedZoomProgress : 0
        const referenceDiagonal = Math.max(1, this.normalizationDiagonal)
        const currentDiagonal = Math.max(1, this.displayDiagonal || Math.hypot(this.canvas.width, this.canvas.height))
        const amplitudeScale = referenceDiagonal / currentDiagonal
        const frequencyScale = currentDiagonal / referenceDiagonal
        gl.uniform1f(this.uniformLocations.amp, this.params.amp * amplitudeScale)
        gl.uniform1f(this.uniformLocations.freq, this.params.freq * frequencyScale)
        gl.uniform1f(this.uniformLocations.driftSpeed, this.params.driftSpeed)
        gl.uniform1f(this.uniformLocations.chromaticAberration, this.params.chromaticAberration)
        gl.uniform1f(this.uniformLocations.highlight, this.params.highlight)
        gl.uniform1f(this.uniformLocations.shadow, this.params.shadow)
        gl.uniform1f(this.uniformLocations.highlightFocus, this.params.highlightFocus)
        gl.uniform1f(this.uniformLocations.bevelIntensity, this.params.bevelIntensity)
        gl.uniform1f(this.uniformLocations.bevelWidth, this.params.bevelWidth)
        gl.uniform1f(this.uniformLocations.stainScale, this.params.stainScale)
        gl.uniform1f(this.uniformLocations.stainIntensity, this.params.stainIntensity)
        gl.uniform1f(this.uniformLocations.noiseInfluence, this.params.noiseInfluence)
        gl.uniform1f(this.uniformLocations.colorBleed, this.params.colorBleed)
        gl.uniform1f(this.uniformLocations.maskProgress, this.maskProgress)
        gl.uniform1f(this.uniformLocations.maskFeather, this.params.maskFeather)
        gl.uniform1f(this.uniformLocations.fluteAngle, this.params.fluteAngle)
        gl.uniform1f(this.uniformLocations.diagonalDirection, this.params.diagonalDirection)
        gl.uniform1f(this.uniformLocations.zoomAmount, this.params.zoomAmount)
        gl.uniform1f(this.uniformLocations.zoomProgress, this.zoomProgress)

        gl.activeTexture(gl.TEXTURE0)
        gl.bindTexture(gl.TEXTURE_2D, this.texture)

        gl.drawArrays(gl.TRIANGLES, 0, 6)

        this.needsRender = false
        if (!this.debugLoggedFirstRender) {
            this.debugLoggedFirstRender = true
            debugLog('instance.render drew frame', {
                elapsed,
                zoomProgress: this.zoomProgress,
                zoomEnabled: this.zoomEnabled,
                maskProgress: this.maskProgress,
            })
        }
    }

    private async createTexture(): Promise<void> {
        if (!this.gl) {
            throw new Error('WebGL context not ready for texture')
        }
        const gl = this.gl

        const uploadFromSource = (source: HTMLImageElement) => {
            gl.bindTexture(gl.TEXTURE_2D, this.texture)
            gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 1)
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
            gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source)
            gl.bindTexture(gl.TEXTURE_2D, null)
        }

        this.texture = gl.createTexture()
        if (!this.texture) {
            throw new Error('Unable to create texture for fluted image surface')
        }

        const primarySource = this.image

        try {
            uploadFromSource(primarySource)
            this.textureSource = primarySource
            debugLog('instance.createTexture texture uploaded', {
                via: 'original',
                naturalWidth: primarySource.naturalWidth,
                naturalHeight: primarySource.naturalHeight,
            })
            return
        } catch (error) {
            if (!this.isCrossOriginProtectionError(error)) {
                throw error
            }

            const resolvedSrc = this.getResolvedImageSrc(primarySource)
            debugLog('instance.createTexture retry with CORS image', {
                message: error instanceof Error ? error.message : String(error),
                resolvedSrc,
            })

            if (!resolvedSrc) {
                throw error
            }

            const corsImage = await this.loadCorsEnabledImage(resolvedSrc)
            uploadFromSource(corsImage)
            this.textureSource = corsImage
            debugLog('instance.createTexture texture uploaded', {
                via: 'cors-clone',
                naturalWidth: corsImage.naturalWidth,
                naturalHeight: corsImage.naturalHeight,
            })
        }
    }

    private getResolvedImageSrc(image: HTMLImageElement): string | null {
        if (typeof window === 'undefined') {
            return image.src || null
        }
        const currentSrc = image.currentSrc || image.src
        if (currentSrc) {
            return currentSrc
        }
        const srcset = image.getAttribute('srcset')
        if (srcset) {
            const firstEntry = srcset.split(',').map((segment) => segment.trim()).find(Boolean)
            if (firstEntry) {
                return firstEntry.split(' ')[0] ?? null
            }
        }
        return null
    }

    private async loadCorsEnabledImage(src: string): Promise<HTMLImageElement> {
        return new Promise((resolve, reject) => {
            const corsImage = new Image()
            corsImage.crossOrigin = 'anonymous'
            corsImage.decoding = 'async'
            const cleanup = () => {
                corsImage.onload = null
                corsImage.onerror = null
            }
            corsImage.onload = () => {
                cleanup()
                if (corsImage.naturalWidth > 0 && corsImage.naturalHeight > 0) {
                    debugLog('instance.loadCorsEnabledImage success', {
                        src,
                        naturalWidth: corsImage.naturalWidth,
                        naturalHeight: corsImage.naturalHeight,
                    })
                    resolve(corsImage)
                } else {
                    reject(new Error('CORS image loaded without dimensions'))
                }
            }
            corsImage.onerror = () => {
                cleanup()
                debugLog('instance.loadCorsEnabledImage error', {
                    src,
                })
                reject(new Error(`Unable to load CORS-enabled image: ${src}`))
            }
            corsImage.src = src
            if (corsImage.complete && corsImage.naturalWidth > 0) {
                cleanup()
                debugLog('instance.loadCorsEnabledImage success', {
                    src,
                    naturalWidth: corsImage.naturalWidth,
                    naturalHeight: corsImage.naturalHeight,
                })
                resolve(corsImage)
            }
        })
    }

    private isCrossOriginProtectionError(error: unknown): boolean {
        if (!error) {
            return false
        }

        const message = typeof (error as { message?: unknown }).message === 'string' ? (error as { message: string }).message : ''

        if (message && /(cross[- ]origin|tainted canvas|may not be loaded)/i.test(message)) {
            return true
        }

        if (message && /operation is insecure/i.test(message)) {
            return true
        }

        if (typeof DOMException !== 'undefined' && error instanceof DOMException && error.name === 'SecurityError') {
            return true
        }

        if (error instanceof Error && 'name' in error && typeof (error as Error).name === 'string') {
            return /(securityerror)/i.test((error as Error).name)
        }

        return false
    }
}
