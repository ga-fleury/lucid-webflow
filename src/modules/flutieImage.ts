import LucidModule from './LucidModule'
import type { OptionDefinition } from './LucidModule'

import GUI from 'lil-gui'
import type { Controller } from 'lil-gui'
import { FlutedImageManager } from './flutieImages/manager'
import type { FlutedImageConfig } from './flutieImages/manager'

declare global {
    interface Window {
        __flutedImageManager?: FlutedImageManager
        FLUTED_IMAGE_DEBUG?: boolean
        __flutedImageDebugActive?: boolean
    }
}

const manager = new FlutedImageManager()

// Expose manager globally for debugging and manual control
if (typeof window !== 'undefined') {
    window.__flutedImageManager = manager
}

let gui: GUI | null = null
let resizeRaf: number | null = null
let activeInstanceCount = 0
let globalListenersRegistered = false
let guiControllerInstance: flutieImage | null = null
const DEBUG_PREFIX = '[FlutieDebug]'
let isDebugEnabled = evaluateDebugToggle()
setGlobalDebugState(isDebugEnabled)
let runtimeConfigApplied = false
let syncStateFromManagerRef: (() => void) | null = null
let globalDisableFluting = false

type FlutieModuleOverrides = Partial<FlutedImageConfig> & {
    disableFluting?: boolean
}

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
    disableZoomOnScroll: boolean
}

const GUI_STATE_NUMERIC_KEYS: Array<Exclude<keyof GuiState, 'reverseDirection' | 'disableMaskOnScroll' | 'disableDrift' | 'disableZoomOnScroll'>> = [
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

function pickFlutedOverrides(candidate: Record<string, unknown>): FlutieModuleOverrides {
    const overrides: FlutieModuleOverrides = {}

    if (Object.prototype.hasOwnProperty.call(candidate, 'frequencyDesktop')) {
        const value = candidate.frequencyDesktop
        if (typeof value === 'number' && Number.isFinite(value)) {
            overrides.frequencyDesktop = value
        }
    }

    if (Object.prototype.hasOwnProperty.call(candidate, 'frequencyMobile')) {
        const value = candidate.frequencyMobile
        if (typeof value === 'number' && Number.isFinite(value)) {
            overrides.frequencyMobile = value
        }
    }

    if (Object.prototype.hasOwnProperty.call(candidate, 'disableMaskOnScroll')) {
        const value = candidate.disableMaskOnScroll
        if (typeof value === 'boolean') {
            overrides.disableMaskOnScroll = value
        }
    }

    if (Object.prototype.hasOwnProperty.call(candidate, 'disableDrift')) {
        const value = candidate.disableDrift
        if (typeof value === 'boolean') {
            overrides.disableDrift = value
        }
    }

    if (Object.prototype.hasOwnProperty.call(candidate, 'disableZoomOnScroll')) {
        const value = candidate.disableZoomOnScroll
        if (typeof value === 'boolean') {
            overrides.disableZoomOnScroll = value
        }
    }

    if (Object.prototype.hasOwnProperty.call(candidate, 'disableFluting')) {
        const value = candidate.disableFluting
        if (typeof value === 'boolean') {
            overrides.disableFluting = value
        }
    }

    return overrides
}

function extractOverridesFromContainer(container: unknown, visited = new Set<unknown>()): FlutieModuleOverrides {
    if (!container || typeof container !== 'object' || visited.has(container)) {
        return {}
    }

    visited.add(container)
    const record = container as Record<string, unknown>
    const matches: FlutieModuleOverrides[] = []

    const directCandidates = [record.flutieImage, record.flutieImages]
    directCandidates.forEach((candidate) => {
        if (candidate && typeof candidate === 'object') {
            matches.push(pickFlutedOverrides(candidate as Record<string, unknown>))
        }
    })

    const nestedKeys = [
        'modules',
        'moduleOptions',
        'moduleConfig',
        'moduleOverrides',
        'modulesConfig',
        'runtime',
        'config',
        'settings',
    ]
    nestedKeys.forEach((key) => {
        const nested = record[key]
        if (nested && typeof nested === 'object') {
            matches.push(extractOverridesFromContainer(nested, visited))
        }
    })

    if (matches.length === 0) {
        return {}
    }

    return Object.assign({}, ...matches)
}

function gatherRuntimeOverrides(): FlutieModuleOverrides {
    if (typeof window === 'undefined') {
        return {}
    }

    const globalAny = window as typeof window & Record<string, unknown>
    const sources: FlutieModuleOverrides[] = []

    if (globalAny.LucidConfig && typeof globalAny.LucidConfig === 'object') {
        sources.push(extractOverridesFromContainer(globalAny.LucidConfig))
    }

    if (globalAny.Lucid && typeof globalAny.Lucid === 'object') {
        sources.push(extractOverridesFromContainer(globalAny.Lucid))
    }

    if (globalAny.__flutedImageRuntimeConfig && typeof globalAny.__flutedImageRuntimeConfig === 'object') {
        sources.push(pickFlutedOverrides(globalAny.__flutedImageRuntimeConfig as Record<string, unknown>))
    }

    return Object.assign({}, ...sources)
}

function applyRuntimeOverridesOnce(): void {
    if (runtimeConfigApplied) {
        return
    }

    const overrides = gatherRuntimeOverrides()
    const { disableFluting, ...configOverrides } = overrides

    if (typeof disableFluting === 'boolean') {
        globalDisableFluting = disableFluting
        debugLog(disableFluting ? 'runtime override disabled fluting globally' : 'runtime override enabled fluting globally')
    }

    if (Object.keys(configOverrides).length > 0) {
        debugLog('applying runtime overrides', configOverrides as Record<string, unknown>)
        manager.updateConfig(configOverrides)
        syncStateFromManagerRef?.()
    }
    runtimeConfigApplied = true
}

export default class flutieImage extends LucidModule
{
    element: HTMLElement
    private targetImage: HTMLImageElement | null = null

    protected get optionDefinitions(): OptionDefinition[] {
        const defaults = manager.getConfig()
        return [
            {
                name: 'frequencyDesktop',
                type: 'number',
                default: defaults.frequencyDesktop ?? defaults.freq,
                description: 'Controls the number of flutes for desktop view.',
            },
            {
                name: 'frequencyMobile',
                type: 'number',
                default: defaults.frequencyMobile ?? defaults.freq,
                description: 'Controls the number of flutes for mobile view.',
            },
            {
                name: 'disableMaskOnScroll',
                type: 'boolean',
                default: defaults.disableMaskOnScroll,
                description: 'Toggles whether the masking effect is disabled during scroll (true = unmasked).',
            },
            {
                name: 'disableDrift',
                type: 'boolean',
                default: defaults.disableDrift,
                description: 'Toggles the drifting animation (true disables drift).',
            },
            {
                name: 'disableZoomOnScroll',
                type: 'boolean',
                default: defaults.disableZoomOnScroll,
                description: 'Toggles whether the zoom effect is disabled during scroll (true disables zoom).',
            },
            {
                name: 'disableFluting',
                type: 'boolean',
                default: false,
                description: 'Completely disables the fluted image effect for this instance.',
            },
        ]
    }

    constructor(element: HTMLElement, options: object)
    {
        super(element, options)
        this.element = element;
    }

    /**
     * Initializes the module by finding elements and binding events.
     */
    protected init()
    {   
        this.updateDebugToggle()
        const instanceOverrides = this.getInstanceOverrides()
        applyRuntimeOverridesOnce()
        const disableViaInstance = instanceOverrides.disableFluting === true
        const disableViaRuntime = globalDisableFluting === true

        if (disableViaInstance || disableViaRuntime) {
            debugLog('fluting disabled for this instance; skipping initialization', {
                disableViaInstance,
                disableViaRuntime,
            })
            this.targetImage = null
            return
        }

        const { disableFluting: _unusedDisableFluting, ...configOverrides } = instanceOverrides
        const imageToFlute = this.resolveTargetImage()

        if (!imageToFlute) {
            console.warn(`${DEBUG_PREFIX} Unable to locate target <img> for flutieImage module`, {
                elementTag: this.element.tagName,
                hasChildren: this.element.children.length > 0,
            })
            this.targetImage = null
            return
        }

        const usingFallback = imageToFlute !== this.element
        debugLog('init', {
            elementTag: this.element.tagName,
            imageTag: imageToFlute.tagName,
            usingFallback,
            src: imageToFlute.currentSrc || imageToFlute.src,
            complete: imageToFlute.complete,
            naturalWidth: imageToFlute.naturalWidth,
            instanceOverrides,
        })

        if (this.targetImage && this.targetImage !== imageToFlute) {
            manager.unmountImage(this.targetImage)
        }
        this.targetImage = imageToFlute

        const hasConfigOverrides = Object.keys(configOverrides).length > 0
        manager.initSingleImage(imageToFlute, hasConfigOverrides ? configOverrides : undefined)
        debugLog('initSingleImage dispatched to manager', {
            elementTag: imageToFlute.tagName,
            overrides: configOverrides,
        })
        this.updateGuiVisibility()
        this.registerGlobalListeners()

        activeInstanceCount += 1
        guiControllerInstance = this
        debugLog('instance initialized', {
            activeInstanceCount,
        })
    }

    shouldEnableGui(): boolean {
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

    setupGui(): void {
        debugLog('setupGui invoked', {
            guiAlreadyExists: Boolean(gui),
        })
        if (gui) {
            return
        }
        const state = this.createGuiState(manager.getConfig())
        const controllers: Partial<Record<keyof GuiState, Controller>> = {}

        gui = new GUI({ title: 'Fluted Image Controls', width: 320 })
        // Start collapsed by default
        gui.close()
        debugLog('GUI created with initial state', state)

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
        controllers.disableZoomOnScroll = gui
            .add(state, 'disableZoomOnScroll')
            .name('Disable zoom on scroll')
            .onChange((value: boolean) => {
                manager.updateConfig({ disableZoomOnScroll: value })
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
            const latestState = this.createGuiState(manager.getConfig())
            ;(Object.keys(latestState) as Array<keyof GuiState>).forEach((key) => {
                // @ts-ignore - TypeScript has issues with mixed number/boolean types in GuiState
                state[key] = latestState[key]
                controllers[key]?.updateDisplay()
            })
        }
        syncStateFromManagerRef = syncStateFromManager

        const clipboardActions = {
            copySettings: async (): Promise<void> => {
                const serialized = JSON.stringify(this.createGuiState(manager.getConfig()), null, 2)
                const copied = await this.writeTextToClipboard(serialized)
                if (!copied && typeof window !== 'undefined' && typeof window.prompt === 'function') {
                    window.prompt('Copy Fluted Image settings JSON', serialized)
                }
            },
            pasteSettings: async (): Promise<void> => {
                let payload = await this.readTextFromClipboard()
                if (!payload && typeof window !== 'undefined' && typeof window.prompt === 'function') {
                    payload = window.prompt('Paste Fluted Image settings JSON') ?? ''
                }
                if (!payload) {
                    return
                }

                const parsed = this.parseGuiStatePayload(payload)
                if (!parsed) {
                    console.warn('[FlutedImages] Unable to parse pasted settings.')
                    return
                }

                const configUpdate = this.mapGuiStateToConfig(parsed)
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

    updateGuiVisibility(): void {
        const enable = this.shouldEnableGui()
        debugLog('updateGuiVisibility evaluated', {
            enable,
            hasGui: Boolean(gui),
        })
        if (enable) {
            this.setupGui()
        } else if (gui) {
            gui.destroy()
            gui = null
            syncStateFromManagerRef = null
            debugLog('GUI destroyed due to visibility toggle')
        }
    }

    handleHashChange(): void {
        this.updateDebugToggle()
        debugLog('handleHashChange triggered')
        this.updateGuiVisibility()
    }

    private registerGlobalListeners(): void {
        if (typeof window === 'undefined') {
            debugLog('registerGlobalListeners skipped (no window)')
            return
        }
        if (globalListenersRegistered) {
            debugLog('registerGlobalListeners skipped (already registered)')
            return
        }

        window.addEventListener('resize', handleWindowResize, { passive: true })
        window.addEventListener('hashchange', handleWindowHashChange)
        globalListenersRegistered = true
        debugLog('registered global listeners')
    }

    private resolveTargetImage(): HTMLImageElement | null {
        if (this.element instanceof HTMLImageElement) {
            return this.element
        }

        const preferred = this.element.querySelector('img[data-fluted-image]')
        if (preferred instanceof HTMLImageElement) {
            debugLog('resolveTargetImage found preferred selector', {
                elementTag: this.element.tagName,
                src: preferred.currentSrc || preferred.src,
            })
            return preferred
        }

        const fallback = this.element.querySelector('img')
        if (fallback instanceof HTMLImageElement) {
            debugLog('resolveTargetImage falling back to first nested <img>', {
                elementTag: this.element.tagName,
                src: fallback.currentSrc || fallback.src,
            })
            return fallback
        }

        return null
    }

    private getInstanceOverrides(): FlutieModuleOverrides {
        const optionsRecord = (this.options ?? {}) as FlutieModuleOverrides
        const overrides: FlutieModuleOverrides = {}

        const frequencyDesktop = optionsRecord.frequencyDesktop
        if (typeof frequencyDesktop === 'number' && Number.isFinite(frequencyDesktop)) {
            overrides.frequencyDesktop = frequencyDesktop
        }

        const frequencyMobile = optionsRecord.frequencyMobile
        if (typeof frequencyMobile === 'number' && Number.isFinite(frequencyMobile)) {
            overrides.frequencyMobile = frequencyMobile
        }

        const disableMaskOnScroll = optionsRecord.disableMaskOnScroll
        if (typeof disableMaskOnScroll === 'boolean') {
            overrides.disableMaskOnScroll = disableMaskOnScroll
        }

        const disableDrift = optionsRecord.disableDrift
        if (typeof disableDrift === 'boolean') {
            overrides.disableDrift = disableDrift
        }

        const disableZoomOnScroll = optionsRecord.disableZoomOnScroll
        if (typeof disableZoomOnScroll === 'boolean') {
            overrides.disableZoomOnScroll = disableZoomOnScroll
        }

        const disableFluting = optionsRecord.disableFluting
        if (typeof disableFluting === 'boolean') {
            overrides.disableFluting = disableFluting
        }

        return overrides
    }

    private updateDebugToggle(): void {
        const prev = isDebugEnabled
        isDebugEnabled = evaluateDebugToggle()
        setGlobalDebugState(isDebugEnabled)
        if (prev !== isDebugEnabled) {
            debugLog(
                isDebugEnabled ? 'debug logging enabled via hash' : 'debug logging disabled (hash removed)'
            )
        }
    }

    createGuiState(config: FlutedImageConfig): GuiState {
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
            angleDegrees: normalizeAngleDegrees((config.fluteAngle * 180) / Math.PI),
            reverseDirection: config.diagonalDirection < 0,
            scrollStartOffset: config.scrollStartOffset,
            scrollEndOffset: config.scrollEndOffset,
            zoomAmount: config.zoomAmount,
            disableMaskOnScroll: config.disableMaskOnScroll,
            disableDrift: config.disableDrift,
            disableZoomOnScroll: config.disableZoomOnScroll,
        }
    }

    mapGuiStateToConfig(state: Partial<GuiState>): Partial<FlutedImageConfig> {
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
        if (state.disableZoomOnScroll !== undefined) {
            mapped.disableZoomOnScroll = state.disableZoomOnScroll
        }

        return mapped
    }

    normalizeGuiStateInput(input: unknown): Partial<GuiState> | null {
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

        if (Object.prototype.hasOwnProperty.call(source, 'disableZoomOnScroll')) {
            const disable = source['disableZoomOnScroll']
            if (typeof disable === 'boolean') {
                result.disableZoomOnScroll = disable
            }
        }

        return Object.keys(result).length > 0 ? result : null
    }

    parseGuiStatePayload(payload: string): Partial<GuiState> | null {
        const trimmed = payload.trim()
        if (!trimmed) {
            return null
        }

        try {
            const parsed = JSON.parse(trimmed)
            return this.normalizeGuiStateInput(parsed)
        } catch (error) {
            console.warn('[FlutedImages] Invalid JSON in pasted settings.', error)
            return null
        }
    }

    async writeTextToClipboard(text: string): Promise<boolean> {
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
        textarea.style.position = 'fixed'
        textarea.style.top = '-9999px'
        textarea.style.left = '-9999px'
        textarea.style.opacity = '0'
        document.body.appendChild(textarea)

        const previousFocus = document.activeElement as HTMLElement | null
        textarea.focus({ preventScroll: true })
        textarea.select()

        let success = false
        try {
            if (typeof document.execCommand === 'function') {
                success = document.execCommand('copy')
            }
        } catch (error) {
            console.warn('[FlutedImages] Fallback clipboard write failed.', error)
        }

        if (previousFocus && typeof previousFocus.focus === 'function') {
            previousFocus.focus({ preventScroll: true })
        }

        textarea.remove()

        return success
    }

    async readTextFromClipboard(): Promise<string | null> {
        if (typeof navigator !== 'undefined' && navigator.clipboard?.readText) {
            try {
                return await navigator.clipboard.readText()
            } catch (error) {
                console.warn('[FlutedImages] Clipboard read failed.', error)
            }
        }

        return null
    }

    /**
     * Cleans up event listeners to prevent memory leaks.
     * This is crucial for performance, especially in single-page applications.
     */
    destroy()
    {
        if (activeInstanceCount > 0) {
            activeInstanceCount -= 1
        }

        debugLog('destroy called', {
            activeInstanceCount,
            wasGuiController: guiControllerInstance === this,
        })

        if (this.targetImage) {
            manager.unmountImage(this.targetImage)
            this.targetImage = null
        }

        if (activeInstanceCount === 0 && typeof window !== 'undefined' && globalListenersRegistered) {
            window.removeEventListener('resize', handleWindowResize)
            window.removeEventListener('hashchange', handleWindowHashChange)
            globalListenersRegistered = false
            guiControllerInstance = null
            debugLog('removed global listeners')
        } else if (guiControllerInstance === this) {
            guiControllerInstance = null
            debugLog('cleared guiControllerInstance reference')
        }
        // Call parent destroy to clean up subscriptions
        super.destroy()
    }
}

function handleWindowResize(): void {
    debugLog('handleWindowResize invoked', {
        resizeRafPending: resizeRaf !== null,
    })
    if (resizeRaf !== null) {
        cancelAnimationFrame(resizeRaf)
    }
    resizeRaf = requestAnimationFrame(() => {
        resizeRaf = null
        manager.handleDprChange()
        syncStateFromManagerRef?.()
        debugLog('handleWindowResize -> manager.handleDprChange executed')
    })
}

function handleWindowHashChange(): void {
    debugLog('handleWindowHashChange invoked', {
        hasController: Boolean(guiControllerInstance),
    })
    guiControllerInstance?.handleHashChange()
}

function debugLog(message: string, payload?: Record<string, unknown>): void {
    if (!isDebugEnabled) {
        return
    }
    if (payload) {
        // console.log(`${DEBUG_PREFIX} ${message}`, payload)
    } else {
        // console.log(`${DEBUG_PREFIX} ${message}`)
    }
}

function evaluateDebugToggle(): boolean {
    if (typeof window === 'undefined') {
        return false
    }

    if (window.FLUTED_IMAGE_DEBUG === true) {
        return true
    }
    if (window.FLUTED_IMAGE_DEBUG === false) {
        return false
    }

    const hash = window.location?.hash ?? ''
    if (!hash) {
        return false
    }
    const normalized = hash.replace(/^#/, '').toLowerCase()
    return normalized.split(/[&]/).some((segment) => segment === 'debug-flute-images')
}

function setGlobalDebugState(value: boolean): void {
    if (typeof window === 'undefined') {
        return
    }
    window.__flutedImageDebugActive = value
}

function normalizeAngleDegrees(value: number): number {
    if (!Number.isFinite(value)) {
        return 1
    }
    if (Math.abs(value) < 0.001) {
        return 1
    }
    return value
}
