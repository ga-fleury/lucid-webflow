import LucidModule from './LucidModule'

// ============================================================================
// TYPES
// ============================================================================

interface ParallaxItem {
    selector: string
    speedMobile: number
    speedDesktop: number
}

interface ParallaxTarget {
    element: HTMLElement
    speed: number
}

interface ParallaxState {
    targets: ParallaxTarget[]
    sectionElement: HTMLElement | null
    isUpdating: boolean
    rafId: number | null
}

// ============================================================================
// SINGLETON STATE (persists outside class instances)
// ============================================================================

const MOBILE_BREAKPOINT = 767

const parallaxConfig: ParallaxItem[] = [
    { selector: '.questions', speedMobile: 250, speedDesktop: 500 },
    { selector: '.schedule', speedMobile: 180, speedDesktop: 400 },
    { selector: '.mobile-center', speedMobile: 140, speedDesktop: 300 },
    { selector: '.upload', speedMobile: 100, speedDesktop: 200 },
    { selector: '.steps', speedMobile: 60, speedDesktop: 120 },
]

// Global state that persists
const state: ParallaxState = {
    targets: [],
    sectionElement: null,
    isUpdating: false,
    rafId: null
}

let isInitialized = false

function setupTargets(): void {
    const isMobile = window.innerWidth <= MOBILE_BREAKPOINT
    state.targets = []

    parallaxConfig.forEach(item => {
        const element = document.querySelector(item.selector) as HTMLElement
        if (!element) return

        const speed = isMobile ? item.speedMobile : item.speedDesktop
        element.style.willChange = 'transform'

        state.targets.push({ element, speed })
    })
}

function update(): void {
    if (!state.sectionElement) return

    const rect = state.sectionElement.getBoundingClientRect()
    const viewportHeight = window.innerHeight

    const startPoint = viewportHeight
    const endPoint = viewportHeight * 0.2
    const totalDistance = startPoint - endPoint

    const rawProgress = (startPoint - rect.top) / totalDistance
    const progress = Math.min(Math.max(rawProgress, 0), 1)

    state.targets.forEach(target => {
        const yOffset = target.speed * (1 - progress)
        target.element.style.transform = `translateY(${yOffset}px)`
    })
}

function onScroll(): void {
    if (!state.isUpdating) {
        state.isUpdating = true
        state.rafId = requestAnimationFrame(() => {
            update()
            state.isUpdating = false
        })
    }
}

function onResize(): void {
    setupTargets()
    update()
}

function initParallax(sectionElement: HTMLElement): void {
    if (isInitialized) return

    state.sectionElement = sectionElement
    setupTargets()

    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onResize)

    update()

    isInitialized = true
}

// ============================================================================
// MODULE (thin wrapper)
// ============================================================================

export default class ParallaxScroll extends LucidModule {
    constructor(element: HTMLElement, options: Record<string, unknown> = {}) {
        super(element, options)
    }

    protected init(): void {
        initParallax(this.element)
    }

    protected destroy(): void {
        // Don't actually destroy since other instances may need it
        // Only clean up if we want to fully remove
    }
}