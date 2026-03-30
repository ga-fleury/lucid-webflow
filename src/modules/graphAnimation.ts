import LucidModule from './LucidModule'

// ============================================================================
// MODULE
// ============================================================================

export default class GraphAnimation extends LucidModule {
    private graphLines: HTMLElement[] = []
    private observer: IntersectionObserver | null = null
    private targetHeights: Map<HTMLElement, string> = new Map()

    constructor(element: HTMLElement, options: Record<string, unknown> = {}) {
        super(element, options)
    }

    protected init(): void {
        // Small delay to ensure styles are computed
        setTimeout(() => {
            this.initGraphAnimation()
        }, 100)
    }

    private initGraphAnimation(): void {
        const allGraphLines = this.element.querySelectorAll('.graph_line-wrapper .graph-line')

        // Filter out hidden lines
        this.graphLines = Array.from(allGraphLines).filter((line): line is HTMLElement => {
            return window.getComputedStyle(line).display !== 'none'
        })

        if (this.graphLines.length === 0) {
            console.log('[GraphAnimation] No visible graph lines found')
            return
        }

        console.log('[GraphAnimation] Found', this.graphLines.length, 'graph lines')

        // Store target heights and set initial state
        this.graphLines.forEach(line => {
            const computedHeight = window.getComputedStyle(line).height
            this.targetHeights.set(line, computedHeight)
            gsap.set(line, { height: 0 })
        })

        // Set up intersection observer
        this.setupObserver()
    }

    private setupObserver(): void {
        this.observer = new IntersectionObserver(
            (entries) => {
                entries.forEach(entry => {
                    if (entry.isIntersecting) {
                        this.playAnimation()
                    } else {
                        this.resetAnimation()
                    }
                })
            },
            {
                threshold: 0.1
            }
        )

        this.observer.observe(this.element)
    }

    private playAnimation(): void {
        gsap.fromTo(
            this.graphLines,
            { height: 0 },
            {
                height: (index: number, target: HTMLElement) => this.targetHeights.get(target) || '0px',
                duration: 0.6,
                stagger: 0.05,
                ease: 'power2.out'
            }
        )
    }

    private resetAnimation(): void {
        gsap.set(this.graphLines, { height: 0 })
    }

    // Clean up observer when module is destroyed
    protected destroy(): void {
        if (this.observer) {
            this.observer.disconnect()
            this.observer = null
        }
    }
}