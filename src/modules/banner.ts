import LucidModule from './LucidModule'
import type { RefRequirement } from './LucidModule'

export default class BannerModule extends LucidModule {
    constructor(element: HTMLElement, options: object) {
        super(element, options)

        // CRITICAL: Check session storage immediately to prevent flicker
        // This happens BEFORE init() is called
        if (this.isClosedInSession()) {
            this.element.classList.add('hidden')
        }
    }

    protected get requiredRefs(): RefRequirement[] {
        return [
            { name: 'banner-close', type: 'button' },
        ]
    }

    /**
     * Generates a storage key for this banner instance.
     * Falls back to data-ref or a generic key if no ID exists.
     */
    private getStorageKey(): string {
        if (this.element.id) {
            return `banner-closed-${this.element.id}`
        }

        // Fallback: use data-ref if available
        const dataRef = this.element.getAttribute('data-ref')
        if (dataRef) {
            return `banner-closed-${dataRef}`
        }

        // Last resort: generic key (means all banners without IDs share state)
        return 'banner-closed-default'
    }

    /**
     * Checks if this banner was closed during the current browser session.
     */
    private isClosedInSession(): boolean {
        try {
            const storageKey = this.getStorageKey()
            return sessionStorage.getItem(storageKey) === 'true'
        } catch (error) {
            // sessionStorage unavailable (privacy mode, etc.)
            console.warn('sessionStorage unavailable:', error)
            return false
        }
    }

    /**
     * Marks this banner as closed in the current browser session.
     */
    private markClosedInSession(): void {
        try {
            const storageKey = this.getStorageKey()
            sessionStorage.setItem(storageKey, 'true')
        } catch (error) {
            // sessionStorage unavailable or quota exceeded
            console.warn('Failed to persist banner state:', error)
        }
    }

    /**
     * Initializes the module by finding elements and binding events.
     */
    protected init() {
        // Check if banner was already closed in this session
        if (this.isClosedInSession()) {
            // Publish state for other modules but skip event setup
            this.publish('banner:closed', { id: this.element.id, fromSession: true })

            // Clean up and don't initialize further
            this.destroy()
            return
        }

        this.animateIn()

        // Discover internal elements using the robust data-ref contract.
        const closeButton = this.refs.bannerClose as HTMLElement

        if (closeButton) {
            closeButton.addEventListener('click', () => this.hide())
        }

        // Subscribe to the framework's global resize event.
        this.subscribe('framework:resize', () => this.resize())

        // Also subscribe to initial size event for first layout
        this.subscribe('framework:initialSize', () => this.resize())

        // Perform an initial calculation for the banner's height.
        this.resize()
    }


    animateIn(): void {
        this.element.classList.remove('out')
    }

    /**
     * Hides the banner element and publishes its state change.
     */
    hide() {
        // Persist closed state in session storage
        this.markClosedInSession()

        this.element.classList.add('hidden')

        // Publish a state change to the event bus for other modules to react to.
        this.publish('banner:closed', { id: this.element.id })

        // Request a global resize since the banner removal affects layout
        this.publish('framework:requestResize', {
            source: 'banner',
            reason: 'closed',
            delay: 0  // Fire immediately
        })

        // Once hidden, we no longer need to listen for resize events.
        this.destroy()
    }

    /**
     * Recalculates and sets the --height CSS custom property.
     * This is useful for smooth CSS height transitions.
     */
    resize() {
        // Don't calculate height for a hidden element.
        if (this.element.classList.contains('hidden')) {
            return
        }
    
        // Save original height if needed
        const originalHeight = this.element.style.height
        
        // Force recalculation by setting to auto
        this.element.style.height = 'auto'
        
        // Get the calculated height
        const height = this.element.scrollHeight  // Get full content height including padding
        
        // Restore original or set CSS variable
        this.element.style.height = originalHeight || ''
        this.element.style.setProperty('--height', `${height}px`)
        document.body.style.setProperty('--banner-height', `${height}px`)
    }

    /**
     * Cleans up event listeners to prevent memory leaks.
     * This is crucial for performance, especially in single-page applications.
     */
    destroy() {
        const closeButton = this.refs.bannerClose as HTMLElement
        // Remove close button listener
        if (closeButton) {
            closeButton.removeEventListener('click', () => this.hide())
        }

        // Call parent destroy to clean up subscriptions
        super.destroy()
    }
}
