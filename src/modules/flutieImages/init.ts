import GUI from 'lil-gui'
import type { Controller } from 'lil-gui'
import { FlutedImageManager } from './manager'
import type { FlutedImageConfig } from './manager'

declare global {
    interface Window {
        __flutedImageManager?: FlutedImageManager
        FLUTED_IMAGE_DEBUG?: boolean
    }
}

const manager = new FlutedImageManager()
let gui: GUI | null = null
let resizeRaf: number | null = null
let syncGuiState: (() => void) | null = null

type GuiState = {
    amplitude: number
    frequency: number
    frequencyDesktop: number
    frequencyMobile: number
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
    maskStart: number
    maskEnd: number
    angleDegrees: number
    reverseDirection: boolean
    scrollStartOffset: number
    scrollEndOffset: number
    zoomAmount: number
    disableMaskOnScroll: boolean
    disableDrift: boolean
}

const GUI_STATE_NUMERIC_KEYS: Array<Exclude<keyof GuiState, 'reverseDirection'>> = [
    'amplitude',
    'frequency',
    'frequencyDesktop',
    'frequencyMobile',
    'driftSpeed',
    'chromaticAberration',
    'highlight',
    'shadow',
    'highlightFocus',
    'bevelIntensity',
    'bevelWidth',
    'stainScale',
    'stainIntensity',
    'noiseInfluence',
    'colorBleed',
    'maskFeather',
    'maskStart',
    'maskEnd',
    'angleDegrees',
    'scrollStartOffset',
    'scrollEndOffset',
    'zoomAmount',
]

function bootstrap(): void {
    // MODIFIED: Instead of scanning the entire document, we now work with individual images
    // This allows a framework to handle finding and passing image elements one at a time
    // For testing: find the first image with data-fluted-image attribute
    const firstImage = document.querySelector('img[data-fluted-image]') as HTMLImageElement
    if (firstImage) {
        manager.initSingleImage(firstImage)
    }

    updateGuiVisibility()

    if (typeof window !== 'undefined') {
        window.addEventListener('resize', handleResize, { passive: true })
        window.addEventListener('hashchange', handleHashChange)
    }
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootstrap, { once: true })
} else {
    bootstrap()
}

if (typeof window !== 'undefined') {
    // Expose for debugging and manual interaction during development
    Object.defineProperty(window, '__flutedImageManager', {
        value: manager,
        configurable: true,
        enumerable: false,
        writable: false,
    })
}

if (import.meta.hot) {
    import.meta.hot.dispose(() => {
        gui?.destroy()
        gui = null
        syncGuiState = null
        if (typeof window !== 'undefined') {
            window.removeEventListener('resize', handleResize)
            window.removeEventListener('hashchange', handleHashChange)
        }
        if (resizeRaf !== null) {
            cancelAnimationFrame(resizeRaf)
            resizeRaf = null
        }
        manager.destroy()
    })
}

function shouldEnableGui(): boolean {
    if (typeof window === 'undefined') {
        return false
    }

    let hashFlag = false
    let searchFlag = false

    if (typeof window.location?.hash === 'string') {
        const normalizedHash = window.location.hash.replace(/^#/, '').toLowerCase()
        const hashSegments = normalizedHash.split(/[&]/).filter(Boolean)
        hashFlag = hashSegments.some((segment) =>
            segment === 'debug-flute-images' || segment.startsWith('debug-flute-images=')
        )
    }

    if (typeof window.location?.search === 'string') {
        const params = new URLSearchParams(window.location.search)
        searchFlag = Array.from(params.keys()).some((key) => key.toLowerCase() === 'debug-flute-images')
    }

    return hashFlag || searchFlag
}

function setupGui(): void {
    if (gui) {
        return
    }
    const state = createGuiState(manager.getConfig())
    const controllers: Partial<Record<keyof GuiState, Controller>> = {}

    gui = new GUI({ title: 'Fluted Image Controls', width: 320 })

    controllers.amplitude = gui.add(state, 'amplitude', 0, 0.5, 0.005).onChange((value: number) => {
        manager.updateConfig({ amp: value })
    })
    controllers.frequency = gui
        .add(state, 'frequency', 10, 140, 0.5)
        .name('Frequency (effective)')
        .onChange((value: number) => {
            const isMobileViewport = manager.isMobileViewport()
            const update: Partial<FlutedImageConfig> = { freq: value }
            if (isMobileViewport) {
                update.frequencyMobile = value
            } else {
                update.frequencyDesktop = value
            }
            manager.updateConfig(update)
            syncStateFromManager()
        })
    controllers.frequencyDesktop = gui
        .add(state, 'frequencyDesktop', 10, 140, 0.5)
        .name('Frequency desktop')
        .onChange((value: number) => {
            manager.updateConfig({ frequencyDesktop: value })
            syncStateFromManager()
        })
    controllers.frequencyMobile = gui
        .add(state, 'frequencyMobile', 10, 140, 0.5)
        .name('Frequency mobile')
        .onChange((value: number) => {
            manager.updateConfig({ frequencyMobile: value })
            syncStateFromManager()
        })
    controllers.driftSpeed = gui.add(state, 'driftSpeed', 0, 0.5, 0.005).onChange((value: number) => {
        manager.updateConfig({ driftSpeed: value })
    })
    controllers.chromaticAberration = gui
        .add(state, 'chromaticAberration', 0, 1, 0.01)
        .onChange((value: number) => {
            manager.updateConfig({ chromaticAberration: value })
        })
    controllers.highlight = gui.add(state, 'highlight', 0, 0.6, 0.01).onChange((value: number) => {
        manager.updateConfig({ highlight: value })
    })
    controllers.shadow = gui.add(state, 'shadow', 0, 1, 0.01).onChange((value: number) => {
        manager.updateConfig({ shadow: value })
    })
    controllers.highlightFocus = gui
        .add(state, 'highlightFocus', 1, 6, 0.05)
        .onChange((value: number) => {
            manager.updateConfig({ highlightFocus: value })
        })
    controllers.bevelIntensity = gui
        .add(state, 'bevelIntensity', 0, 0.5, 0.01)
        .onChange((value: number) => {
            manager.updateConfig({ bevelIntensity: value })
        })
    controllers.bevelWidth = gui.add(state, 'bevelWidth', 0.05, 1.2, 0.01).onChange((value: number) => {
        manager.updateConfig({ bevelWidth: value })
    })
    controllers.stainScale = gui.add(state, 'stainScale', 0.5, 6, 0.05).onChange((value: number) => {
        manager.updateConfig({ stainScale: value })
    })
    controllers.stainIntensity = gui
        .add(state, 'stainIntensity', 0, 1, 0.01)
        .onChange((value: number) => {
            manager.updateConfig({ stainIntensity: value })
        })
    controllers.noiseInfluence = gui
        .add(state, 'noiseInfluence', 0, 1, 0.01)
        .onChange((value: number) => {
            manager.updateConfig({ noiseInfluence: value })
        })
    controllers.colorBleed = gui.add(state, 'colorBleed', 0, 1, 0.01).onChange((value: number) => {
        manager.updateConfig({ colorBleed: value })
    })
    controllers.maskFeather = gui.add(state, 'maskFeather', 0.01, 0.6, 0.01).onChange((value: number) => {
        manager.updateConfig({ maskFeather: value })
    })
    controllers.zoomAmount = gui
        .add(state, 'zoomAmount', 0, 0.5, 0.005)
        .name('Zoom amount')
        .onChange((value: number) => {
            manager.updateConfig({ zoomAmount: value })
        })
    controllers.disableMaskOnScroll = gui
        .add(state, 'disableMaskOnScroll')
        .name('Disable mask on scroll')
        .onChange((value: boolean) => {
            manager.updateConfig({ disableMaskOnScroll: value })
            syncStateFromManager()
        })
    controllers.disableDrift = gui
        .add(state, 'disableDrift')
        .name('Disable drift')
        .onChange((value: boolean) => {
            manager.updateConfig({ disableDrift: value })
            syncStateFromManager()
        })

    const scrollFolder = gui.addFolder('Scroll Reveal')
    scrollFolder.open()
    controllers.maskStart = scrollFolder
        .add(state, 'maskStart', 0, 0.8, 0.01)
        .name('Mask start')
        .onChange((value: number) => {
            manager.updateConfig({ maskRevealStart: value })
        })
    controllers.maskEnd = scrollFolder
        .add(state, 'maskEnd', 0.2, 1, 0.01)
        .name('Mask end')
        .onChange((value: number) => {
            manager.updateConfig({ maskRevealEnd: value })
        })
    controllers.scrollStartOffset = scrollFolder
        .add(state, 'scrollStartOffset', -400, 400, 10)
        .name('Scroll start offset (px)')
        .onChange((value: number) => {
            manager.updateConfig({ scrollStartOffset: value })
        })
    controllers.scrollEndOffset = scrollFolder
        .add(state, 'scrollEndOffset', -400, 400, 10)
        .name('Scroll end offset (px)')
        .onChange((value: number) => {
            manager.updateConfig({ scrollEndOffset: value })
        })

    controllers.angleDegrees = gui.add(state, 'angleDegrees', -45, 45, 1).onChange((value: number) => {
        manager.updateConfig({ fluteAngle: (value * Math.PI) / 180 })
    })
    controllers.reverseDirection = gui.add(state, 'reverseDirection').onChange((value: boolean) => {
        manager.updateConfig({ diagonalDirection: value ? -1 : 1 })
    })

    const syncStateFromManager = () => {
        const latestState = createGuiState(manager.getConfig())
        ;(Object.keys(latestState) as Array<keyof GuiState>).forEach((key) => {
            state[key] = latestState[key]
            controllers[key]?.updateDisplay()
        })
    }
    syncGuiState = syncStateFromManager

    const clipboardActions = {
        async copySettings(): Promise<void> {
            const serialized = JSON.stringify(createGuiState(manager.getConfig()), null, 2)
            const copied = await writeTextToClipboard(serialized)
            if (!copied && typeof window !== 'undefined' && typeof window.prompt === 'function') {
                window.prompt('Copy Fluted Image settings JSON', serialized)
            }
        },
        async pasteSettings(): Promise<void> {
            let payload = await readTextFromClipboard()
            if (!payload && typeof window !== 'undefined' && typeof window.prompt === 'function') {
                payload = window.prompt('Paste Fluted Image settings JSON') ?? ''
            }
            if (!payload) {
                return
            }

            const parsed = parseGuiStatePayload(payload)
            if (!parsed) {
                console.warn('[FlutedImages] Unable to parse pasted settings.')
                return
            }

            const configUpdate = mapGuiStateToConfig(parsed)
            if (Object.keys(configUpdate).length === 0) {
                console.warn('[FlutedImages] No recognized settings found in pasted payload.')
                return
            }

            manager.updateConfig(configUpdate)
            syncStateFromManager()
        },
    }

    const clipboardFolder = gui.addFolder('Clipboard')
    clipboardFolder.open()
    clipboardFolder.add(clipboardActions, 'copySettings').name('Copy settings')
    clipboardFolder.add(clipboardActions, 'pasteSettings').name('Paste settings')
}

function updateGuiVisibility(): void {
    if (shouldEnableGui()) {
        setupGui()
    } else if (gui) {
        gui.destroy()
        gui = null
        syncGuiState = null
    }
}

function handleHashChange(): void {
    updateGuiVisibility()
}

function createGuiState(config: FlutedImageConfig): GuiState {
    return {
        amplitude: config.amp,
        frequency: config.freq,
        frequencyDesktop: config.frequencyDesktop,
        frequencyMobile: config.frequencyMobile,
        driftSpeed: config.driftSpeed,
        chromaticAberration: config.chromaticAberration,
        highlight: config.highlight,
        shadow: config.shadow,
        highlightFocus: config.highlightFocus,
        bevelIntensity: config.bevelIntensity,
        bevelWidth: config.bevelWidth,
        stainScale: config.stainScale,
        stainIntensity: config.stainIntensity,
        noiseInfluence: config.noiseInfluence,
        colorBleed: config.colorBleed,
        maskFeather: config.maskFeather,
        maskStart: config.maskRevealStart,
        maskEnd: config.maskRevealEnd,
        angleDegrees: (config.fluteAngle * 180) / Math.PI,
        reverseDirection: config.diagonalDirection < 0,
        scrollStartOffset: config.scrollStartOffset,
        scrollEndOffset: config.scrollEndOffset,
        zoomAmount: config.zoomAmount,
        disableMaskOnScroll: config.disableMaskOnScroll,
        disableDrift: config.disableDrift,
    }
}

function mapGuiStateToConfig(state: Partial<GuiState>): Partial<FlutedImageConfig> {
    const mapped: Partial<FlutedImageConfig> = {}

    if (state.amplitude !== undefined) {
        mapped.amp = state.amplitude
    }
    if (state.frequency !== undefined) {
        mapped.freq = state.frequency
        if (manager.isMobileViewport()) {
            mapped.frequencyMobile = state.frequency
        } else {
            mapped.frequencyDesktop = state.frequency
        }
    }
    if (state.frequencyDesktop !== undefined) {
        mapped.frequencyDesktop = state.frequencyDesktop
    }
    if (state.frequencyMobile !== undefined) {
        mapped.frequencyMobile = state.frequencyMobile
    }
    if (state.driftSpeed !== undefined) {
        mapped.driftSpeed = state.driftSpeed
    }
    if (state.chromaticAberration !== undefined) {
        mapped.chromaticAberration = state.chromaticAberration
    }
    if (state.highlight !== undefined) {
        mapped.highlight = state.highlight
    }
    if (state.shadow !== undefined) {
        mapped.shadow = state.shadow
    }
    if (state.highlightFocus !== undefined) {
        mapped.highlightFocus = state.highlightFocus
    }
    if (state.bevelIntensity !== undefined) {
        mapped.bevelIntensity = state.bevelIntensity
    }
    if (state.bevelWidth !== undefined) {
        mapped.bevelWidth = state.bevelWidth
    }
    if (state.stainScale !== undefined) {
        mapped.stainScale = state.stainScale
    }
    if (state.stainIntensity !== undefined) {
        mapped.stainIntensity = state.stainIntensity
    }
    if (state.noiseInfluence !== undefined) {
        mapped.noiseInfluence = state.noiseInfluence
    }
    if (state.colorBleed !== undefined) {
        mapped.colorBleed = state.colorBleed
    }
    if (state.maskFeather !== undefined) {
        mapped.maskFeather = state.maskFeather
    }
    if (state.maskStart !== undefined) {
        mapped.maskRevealStart = state.maskStart
    }
    if (state.maskEnd !== undefined) {
        mapped.maskRevealEnd = state.maskEnd
    }
    if (state.angleDegrees !== undefined) {
        mapped.fluteAngle = (state.angleDegrees * Math.PI) / 180
    }
    if (state.reverseDirection !== undefined) {
        mapped.diagonalDirection = state.reverseDirection ? -1 : 1
    }
    if (state.scrollStartOffset !== undefined) {
        mapped.scrollStartOffset = state.scrollStartOffset
    }
    if (state.scrollEndOffset !== undefined) {
        mapped.scrollEndOffset = state.scrollEndOffset
    }
    if (state.zoomAmount !== undefined) {
        mapped.zoomAmount = state.zoomAmount
    }
    if (state.disableMaskOnScroll !== undefined) {
        mapped.disableMaskOnScroll = state.disableMaskOnScroll
    }
    if (state.disableDrift !== undefined) {
        mapped.disableDrift = state.disableDrift
    }

    return mapped
}

function normalizeGuiStateInput(input: unknown): Partial<GuiState> | null {
    if (!input || typeof input !== 'object') {
        return null
    }

    const source = input as Record<string, unknown>
    const result: Partial<GuiState> = {}

    GUI_STATE_NUMERIC_KEYS.forEach((key) => {
        if (!Object.prototype.hasOwnProperty.call(source, key)) {
            return
        }
        const value = source[key as string]
        if (typeof value === 'number' && Number.isFinite(value)) {
            ;(result as Record<string, number>)[key] = value
        }
    })

    if (Object.prototype.hasOwnProperty.call(source, 'reverseDirection')) {
        const reverse = source['reverseDirection']
        if (typeof reverse === 'boolean') {
            result.reverseDirection = reverse
        }
    }

    if (Object.prototype.hasOwnProperty.call(source, 'disableMaskOnScroll')) {
        const disableMask = source['disableMaskOnScroll']
        if (typeof disableMask === 'boolean') {
            result.disableMaskOnScroll = disableMask
        }
    }

    if (Object.prototype.hasOwnProperty.call(source, 'disableDrift')) {
        const disable = source['disableDrift']
        if (typeof disable === 'boolean') {
            result.disableDrift = disable
        }
    }

    return Object.keys(result).length > 0 ? result : null
}

function parseGuiStatePayload(payload: string): Partial<GuiState> | null {
    const trimmed = payload.trim()
    if (!trimmed) {
        return null
    }

    try {
        const parsed = JSON.parse(trimmed)
        return normalizeGuiStateInput(parsed)
    } catch (error) {
        console.warn('[FlutedImages] Invalid JSON in pasted settings.', error)
        return null
    }
}

async function writeTextToClipboard(text: string): Promise<boolean> {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        try {
            await navigator.clipboard.writeText(text)
            return true
        } catch (error) {
            console.warn('[FlutedImages] Clipboard write failed.', error)
        }
    }

    if (typeof document === 'undefined') {
        return false
    }

    const textarea = document.createElement('textarea')
    textarea.value = text
    textarea.setAttribute('readonly', 'true')
    textarea.style.position = 'absolute'
    textarea.style.left = '-9999px'
    document.body.appendChild(textarea)

    const selection = document.getSelection()
    selection?.removeAllRanges()
    const range = document.createRange()
    range.selectNodeContents(textarea)
    selection?.addRange(range)

    let success = false
    try {
        if (typeof document.execCommand === 'function') {
            success = document.execCommand('copy')
        }
    } catch (error) {
        console.warn('[FlutedImages] Fallback clipboard write failed.', error)
    }

    selection?.removeAllRanges()
    textarea.remove()

    return success
}

async function readTextFromClipboard(): Promise<string | null> {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.readText) {
        try {
            return await navigator.clipboard.readText()
        } catch (error) {
            console.warn('[FlutedImages] Clipboard read failed.', error)
        }
    }

    return null
}

function handleResize(): void {
    if (resizeRaf !== null) {
        cancelAnimationFrame(resizeRaf)
    }
    resizeRaf = requestAnimationFrame(() => {
        resizeRaf = null
        manager.handleDprChange()
        syncGuiState?.()
    })
}