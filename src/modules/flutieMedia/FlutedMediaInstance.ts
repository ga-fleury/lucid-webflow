import { createProgram, createShader, fragmentShaderSource, vertexShaderSource } from './shaders'
import type { FlutedMediaParams, MediaSources, UniformLocations } from './types'
import type { FlutedMediaInstanceHooks } from './types'
import { DEFAULT_PARAMS } from './types'

const MOBILE_BREAKPOINT = 768
const SAFARI_MAX_SURFACE_DIMENSION = 1024

type GLContext = WebGLRenderingContext | WebGL2RenderingContext

export class FlutedMediaInstance {
    // Core elements
    private container: HTMLElement
    private canvas: HTMLCanvasElement | null = null
    private surface: HTMLElement | null = null

    // WebGL
    private gl: GLContext | null = null
    private program: WebGLProgram | null = null
    private texture: WebGLTexture | null = null
    private uniformLocations: UniformLocations | null = null
    private vertexBuffer: WebGLBuffer | null = null
    private uvBuffer: WebGLBuffer | null = null

    // Media state
    private isVideo: boolean
    private sources: MediaSources
    private currentVariant: 'desktop' | 'mobile' = 'desktop'
    private mediaElement: HTMLImageElement | HTMLVideoElement | null = null
    private flutingEnabled: boolean
    private params: FlutedMediaParams

    // Animation state
    private animationActive: boolean = true
    private rafHandle: number | null = null
    private startTime: number = performance.now()
    private disposed: boolean = false
    private needsRender: boolean = true
    private maskProgress: number = 1 // Fully revealed by default
    private zoomProgress: number = 0

    // Sizing
    private dpr: number = 1
    private displayDiagonal: number = 0
    private normalizationDiagonal: number = 0
    private isMobileSafari: boolean = false

    // Observers
    private resizeObserver: ResizeObserver | null = null
    private mediaQueryList: MediaQueryList | null = null

    // Hooks
    private hooks: FlutedMediaInstanceHooks<FlutedMediaInstance>

    constructor(
        container: HTMLElement,
        options: {
            isVideo: boolean
            sources: MediaSources
            flutingEnabled: boolean
            params?: Partial<FlutedMediaParams>
            hooks?: FlutedMediaInstanceHooks<FlutedMediaInstance>
        }
    ) {
        this.container = container
        this.isVideo = options.isVideo
        this.sources = options.sources
        this.flutingEnabled = options.flutingEnabled
        this.params = { ...DEFAULT_PARAMS, ...options.params }
        this.hooks = options.hooks || {}

        // Detect mobile Safari
        if (typeof navigator !== 'undefined') {
            const ua = navigator.userAgent
            this.isMobileSafari = /iPhone|iPad|iPod/.test(ua) && /WebKit/.test(ua) && !/CriOS|FxiOS|OPiOS|mercury/.test(ua)
        }

        // Determine initial viewport
        this.currentVariant = this.isMobileViewport() ? 'mobile' : 'desktop'
    }

    async init(): Promise<void> {
        try {
            this.prepareDom()
            this.createContext()
            this.createGeometry()
            await this.loadMedia(this.currentVariant)
            this.setupViewportListener()
            this.updateViewport()
            this.startAnimationLoop()
            this.hooks.onReady?.(this)
        } catch (error) {
            console.error('[flutieMedia] Initialization failed:', error)
            this.hooks.onError?.(this, error)
            throw error
        }
    }

    private isMobileViewport(): boolean {
        if (typeof window === 'undefined') return false
        return window.innerWidth <= MOBILE_BREAKPOINT
    }

    private prepareDom(): void {
        const computed = window.getComputedStyle(this.container)
        if (computed.position === 'static') {
            this.container.style.position = 'relative'
        }
        if (computed.overflow !== 'hidden') {
            this.container.style.overflow = 'hidden'
        }

        const overlay = document.createElement('div')
        overlay.className = 'fluted-media-surface'
        overlay.style.cssText = `
            position: absolute;
            top: 0;
            left: 0;
            width: 100%;
            height: 100%;
            pointer-events: none;
            z-index: 1;
            display: block;
            transform: translateZ(0);
        `

        this.canvas = document.createElement('canvas')
        this.canvas.className = 'fluted-media-canvas'
        this.canvas.style.cssText = `
            width: 100%;
            height: 100%;
            display: block;
        `

        if (this.isMobileSafari) {
            this.canvas.style.setProperty('-webkit-transform', 'translate3d(0,0,0)')
        }

        // Preserve border radius from container
        const borderRadius = computed.borderRadius
        if (borderRadius && borderRadius !== '0px') {
            overlay.style.borderRadius = borderRadius
            this.canvas.style.borderRadius = borderRadius
        }

        overlay.appendChild(this.canvas)
        this.container.appendChild(overlay)
        this.surface = overlay

        // Setup resize observer
        if (typeof window !== 'undefined' && 'ResizeObserver' in window) {
            this.resizeObserver = new ResizeObserver(() => {
                this.updateViewport()
                this.ensureTicking()
            })
            this.resizeObserver.observe(this.container)
        }
    }

    private createContext(): void {
        if (!this.canvas) {
            throw new Error('[flutieMedia] Canvas not created')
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
            throw new Error('[flutieMedia] Unable to create WebGL context')
        }

        this.gl = gl as GLContext

        const vertexShader = createShader(gl as GLContext, gl.VERTEX_SHADER, vertexShaderSource)
        const fragmentShader = createShader(gl as GLContext, gl.FRAGMENT_SHADER, fragmentShaderSource)
        this.program = createProgram(gl as GLContext, vertexShader, fragmentShader)

        if (!this.program) {
            throw new Error('[flutieMedia] Failed to create WebGL program')
        }

        this.uniformLocations = {
            image: gl.getUniformLocation(this.program, 'u_image'),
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

        const samplerLocation = gl.getUniformLocation(this.program, 'u_image')
        if (samplerLocation) {
            gl.uniform1i(samplerLocation, 0)
        }
    }

    private createGeometry(): void {
        if (!this.gl || !this.program) {
            throw new Error('[flutieMedia] WebGL context not ready')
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
    }

    private async loadMedia(variant: 'desktop' | 'mobile'): Promise<void> {
        if (this.isVideo) {
            await this.loadVideo(variant)
        } else {
            await this.loadImage(variant)
        }
        await this.createTexture()
    }

    private getSourceUrl(variant: 'desktop' | 'mobile'): string {
        if (this.isVideo) {
            const primary = variant === 'mobile' ? this.sources.mobileVideo : this.sources.desktopVideo
            const fallback = variant === 'mobile' ? this.sources.desktopVideo : this.sources.mobileVideo
            return primary || fallback
        } else {
            const primary = variant === 'mobile' ? this.sources.mobileImage : this.sources.desktopImage
            const fallback = variant === 'mobile' ? this.sources.desktopImage : this.sources.mobileImage
            return primary || fallback
        }
    }

    private async loadImage(variant: 'desktop' | 'mobile'): Promise<void> {
        const url = this.getSourceUrl(variant)
        if (!url) {
            throw new Error('[flutieMedia] No image source provided')
        }

        return new Promise((resolve, reject) => {
            const img = new Image()
            img.crossOrigin = 'anonymous'
            img.decoding = 'async'

            img.onload = () => {
                if (img.naturalWidth > 0 && img.naturalHeight > 0) {
                    this.mediaElement = img
                    resolve()
                } else {
                    reject(new Error('[flutieMedia] Image loaded without dimensions'))
                }
            }

            img.onerror = () => {
                reject(new Error(`[flutieMedia] Failed to load image: ${url}`))
            }

            img.src = url

            if (img.complete && img.naturalWidth > 0) {
                this.mediaElement = img
                resolve()
            }
        })
    }

    private async loadVideo(variant: 'desktop' | 'mobile'): Promise<void> {
        const url = this.getSourceUrl(variant)
        if (!url) {
            throw new Error('[flutieMedia] No video source provided')
        }

        return new Promise((resolve, reject) => {
            const video = document.createElement('video')
            video.crossOrigin = 'anonymous'
            video.muted = true
            video.playsInline = true
            video.loop = true
            video.preload = 'auto'
            video.setAttribute('playsinline', '')
            video.setAttribute('muted', '')

            const handleReady = () => {
                cleanup()
                this.mediaElement = video
                // Try to play the video
                video.play().catch(err => {
                    console.warn('[flutieMedia] Autoplay blocked:', err)
                })
                resolve()
            }

            const handleError = () => {
                cleanup()
                reject(new Error(`[flutieMedia] Failed to load video: ${url}`))
            }

            const cleanup = () => {
                video.removeEventListener('canplaythrough', handleReady)
                video.removeEventListener('error', handleError)
            }

            video.addEventListener('canplaythrough', handleReady, { once: true })
            video.addEventListener('error', handleError, { once: true })

            video.src = url

            // Check if already ready
            if (video.readyState >= 3) {
                handleReady()
            }
        })
    }

    private async createTexture(): Promise<void> {
        if (!this.gl || !this.mediaElement) {
            throw new Error('[flutieMedia] WebGL context or media not ready')
        }
        const gl = this.gl

        this.texture = gl.createTexture()
        if (!this.texture) {
            throw new Error('[flutieMedia] Unable to create texture')
        }

        gl.bindTexture(gl.TEXTURE_2D, this.texture)
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 1)
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)

        if (this.isVideo && this.mediaElement instanceof HTMLVideoElement) {
            // For video, upload initial frame
            if (this.mediaElement.readyState >= 2) {
                gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, this.mediaElement)
            }
        } else if (this.mediaElement instanceof HTMLImageElement) {
            gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, this.mediaElement)
        }

        gl.bindTexture(gl.TEXTURE_2D, null)
    }

    private updateVideoTexture(): void {
        if (!this.gl || !this.texture || !this.isVideo) return

        const video = this.mediaElement as HTMLVideoElement
        if (!video || video.paused || video.readyState < 2) return

        const gl = this.gl
        gl.bindTexture(gl.TEXTURE_2D, this.texture)
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, video)
    }

    private setupViewportListener(): void {
        if (typeof window === 'undefined') return

        this.mediaQueryList = window.matchMedia(`(max-width: ${MOBILE_BREAKPOINT}px)`)

        const handleChange = (e: MediaQueryListEvent | MediaQueryList) => {
            const newVariant = e.matches ? 'mobile' : 'desktop'
            if (newVariant !== this.currentVariant) {
                this.handleViewportChange(newVariant)
            }
        }

        this.mediaQueryList.addEventListener('change', handleChange as (e: MediaQueryListEvent) => void)
    }

    async handleViewportChange(newVariant: 'desktop' | 'mobile'): Promise<void> {
        if (newVariant === this.currentVariant) return

        this.currentVariant = newVariant

        // Pause video if switching
        if (this.isVideo && this.mediaElement instanceof HTMLVideoElement) {
            this.mediaElement.pause()
        }

        try {
            await this.loadMedia(newVariant)
            this.updateViewport()
            this.needsRender = true
            this.ensureTicking()
            this.hooks.onMediaSwitch?.(this, newVariant)
        } catch (error) {
            console.error('[flutieMedia] Failed to switch viewport:', error)
            this.hooks.onError?.(this, error)
        }
    }

    private updateViewport(): void {
        if (!this.canvas || !this.gl || !this.uniformLocations || !this.mediaElement) return

        const containerRect = this.container.getBoundingClientRect()
        const width = containerRect.width
        const height = containerRect.height

        if (width === 0 || height === 0) return

        const devicePixelRatio = window.devicePixelRatio || 1
        const effectiveDpr = this.isMobileSafari ? Math.min(devicePixelRatio, 2) : devicePixelRatio
        this.dpr = effectiveDpr

        const maxDimension = this.isMobileSafari ? SAFARI_MAX_SURFACE_DIMENSION : Number.POSITIVE_INFINITY
        const targetWidth = Math.round(width * effectiveDpr)
        const targetHeight = Math.round(height * effectiveDpr)
        const canvasWidth = Math.max(1, Math.min(targetWidth, maxDimension))
        const canvasHeight = Math.max(1, Math.min(targetHeight, maxDimension))

        if (this.canvas.width !== canvasWidth || this.canvas.height !== canvasHeight) {
            this.canvas.width = canvasWidth
            this.canvas.height = canvasHeight
            this.needsRender = true
        }

        // Get media dimensions
        let mediaWidth: number
        let mediaHeight: number

        if (this.mediaElement instanceof HTMLVideoElement) {
            mediaWidth = this.mediaElement.videoWidth || 1920
            mediaHeight = this.mediaElement.videoHeight || 1080
        } else {
            mediaWidth = this.mediaElement.naturalWidth || 1920
            mediaHeight = this.mediaElement.naturalHeight || 1080
        }

        this.gl.viewport(0, 0, this.canvas.width, this.canvas.height)
        this.gl.useProgram(this.program)
        this.gl.uniform2f(this.uniformLocations.resolution, this.canvas.width, this.canvas.height)
        this.gl.uniform2f(this.uniformLocations.imageResolution, mediaWidth, mediaHeight)

        this.displayDiagonal = Math.hypot(this.canvas.width, this.canvas.height)
        if (this.normalizationDiagonal <= 1 && this.displayDiagonal > 0) {
            this.normalizationDiagonal = this.displayDiagonal
        }
    }

    private startAnimationLoop(): void {
        this.ensureTicking()
    }

    private ensureTicking(): void {
        if (this.disposed) return
        if (this.rafHandle === null) {
            this.rafHandle = requestAnimationFrame(this.tick)
        }
    }

    private tick = (): void => {
        if (this.disposed) {
            this.rafHandle = null
            return
        }

        this.rafHandle = null

        // For video, always update texture if playing
        if (this.isVideo) {
            this.updateVideoTexture()
        }

        if (this.animationActive || this.needsRender || this.isVideo) {
            this.render()
        }

        // Keep ticking for video or when animation is active
        if (this.animationActive || this.isVideo) {
            this.ensureTicking()
        }
    }

    private render(): void {
        if (!this.canvas || !this.gl || !this.program || !this.uniformLocations || !this.texture) {
            return
        }

        const gl = this.gl
        gl.useProgram(this.program)

        const elapsed = (performance.now() - this.startTime) / 1000
        gl.uniform1f(this.uniformLocations.time, elapsed)

        const referenceDiagonal = Math.max(1, this.normalizationDiagonal)
        const currentDiagonal = Math.max(1, this.displayDiagonal || Math.hypot(this.canvas.width, this.canvas.height))
        const amplitudeScale = referenceDiagonal / currentDiagonal
        const frequencyScale = currentDiagonal / referenceDiagonal

        // When fluting is disabled, set maskProgress to 0 to show original image
        // (mask=0 shows fluted, mask=1 shows original in the shader)
        const effectiveAmp = this.flutingEnabled ? this.params.amp * amplitudeScale : 0
        const effectiveMaskProgress = this.flutingEnabled ? this.maskProgress : 0
        const effectiveHighlight = this.flutingEnabled ? this.params.highlight : 0
        const effectiveShadow = this.flutingEnabled ? this.params.shadow : 0
        const effectiveChromaticAberration = this.flutingEnabled ? this.params.chromaticAberration : 0
        const effectiveBevelIntensity = this.flutingEnabled ? this.params.bevelIntensity : 0

        gl.uniform1f(this.uniformLocations.amp, effectiveAmp)
        gl.uniform1f(this.uniformLocations.freq, this.params.freq * frequencyScale)
        gl.uniform1f(this.uniformLocations.driftSpeed, this.flutingEnabled ? this.params.driftSpeed : 0)
        gl.uniform1f(this.uniformLocations.chromaticAberration, effectiveChromaticAberration)
        gl.uniform1f(this.uniformLocations.highlight, effectiveHighlight)
        gl.uniform1f(this.uniformLocations.shadow, effectiveShadow)
        gl.uniform1f(this.uniformLocations.highlightFocus, this.params.highlightFocus)
        gl.uniform1f(this.uniformLocations.bevelIntensity, effectiveBevelIntensity)
        gl.uniform1f(this.uniformLocations.bevelWidth, this.params.bevelWidth)
        gl.uniform1f(this.uniformLocations.stainScale, this.params.stainScale)
        gl.uniform1f(this.uniformLocations.stainIntensity, this.flutingEnabled ? this.params.stainIntensity : 0)
        gl.uniform1f(this.uniformLocations.noiseInfluence, this.flutingEnabled ? this.params.noiseInfluence : 0)
        gl.uniform1f(this.uniformLocations.colorBleed, this.flutingEnabled ? this.params.colorBleed : 0)
        gl.uniform1f(this.uniformLocations.maskProgress, effectiveMaskProgress)
        gl.uniform1f(this.uniformLocations.maskFeather, this.params.maskFeather)
        gl.uniform1f(this.uniformLocations.fluteAngle, this.params.fluteAngle)
        gl.uniform1f(this.uniformLocations.diagonalDirection, this.params.diagonalDirection)
        gl.uniform1f(this.uniformLocations.zoomAmount, this.params.zoomAmount)
        gl.uniform1f(this.uniformLocations.zoomProgress, this.zoomProgress)

        gl.activeTexture(gl.TEXTURE0)
        gl.bindTexture(gl.TEXTURE_2D, this.texture)

        gl.drawArrays(gl.TRIANGLES, 0, 6)

        this.needsRender = false
    }

    // Public API

    setFlutingEnabled(enabled: boolean): void {
        this.flutingEnabled = enabled
        this.needsRender = true
        this.ensureTicking()
    }

    setParams(params: Partial<FlutedMediaParams>): void {
        this.params = { ...this.params, ...params }
        this.needsRender = true
        this.ensureTicking()
    }

    setAnimationActive(active: boolean): void {
        this.animationActive = active
        if (active) {
            this.ensureTicking()
        }
    }

    setMaskProgress(progress: number): void {
        this.maskProgress = Math.max(0, Math.min(1, progress))
        this.needsRender = true
        this.ensureTicking()
    }

    destroy(): void {
        this.disposed = true

        if (this.rafHandle !== null) {
            cancelAnimationFrame(this.rafHandle)
            this.rafHandle = null
        }

        if (this.resizeObserver) {
            this.resizeObserver.disconnect()
            this.resizeObserver = null
        }

        if (this.mediaQueryList) {
            // Remove listener - mediaQueryList doesn't have a direct removeEventListener in older browsers
            this.mediaQueryList = null
        }

        // Pause video
        if (this.isVideo && this.mediaElement instanceof HTMLVideoElement) {
            this.mediaElement.pause()
            this.mediaElement.src = ''
            this.mediaElement.load()
        }

        // Cleanup WebGL resources
        if (this.gl) {
            if (this.texture) {
                this.gl.deleteTexture(this.texture)
                this.texture = null
            }
            if (this.vertexBuffer) {
                this.gl.deleteBuffer(this.vertexBuffer)
                this.vertexBuffer = null
            }
            if (this.uvBuffer) {
                this.gl.deleteBuffer(this.uvBuffer)
                this.uvBuffer = null
            }
            if (this.program) {
                this.gl.deleteProgram(this.program)
                this.program = null
            }
        }

        // Remove DOM elements
        if (this.surface && this.surface.parentNode) {
            this.surface.parentNode.removeChild(this.surface)
        }

        this.canvas = null
        this.surface = null
        this.gl = null
        this.mediaElement = null
    }
}
