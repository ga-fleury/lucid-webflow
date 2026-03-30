import LucidModule from './LucidModule'
import type { RefRequirement, OptionDefinition } from './LucidModule'

export default class Accordion extends LucidModule {
    constructor(element: HTMLElement, options: object) {
        super(element, options)
    }

    // Define what refs this module requires
    protected get requiredRefs(): RefRequirement[] {
        return [
            { name: 'accordion-toggle', type: 'button' },
            { name: 'info-section', type: 'container' },
            { name: 'accordion-icon', type: 'icon', required: false },
        ]
    }

    // Define what options this module accepts
    protected get optionDefinitions(): OptionDefinition[] {
        return [
            {
                name: 'startOpen',
                type: 'boolean',
                default: false,
                description: 'Whether the accordion should be open on initialization'
            },
            {
                name: 'animationDuration',
                type: 'number',
                default: 300,
                description: 'Duration of the accordion animation in milliseconds'
            }
        ]
    }

    protected init(): void {
        // Module will only reach here if all required refs exist (otherwise it self-destructs)
        // We can safely access refs knowing they're validated
        const accordionToggle = this.refs.accordionToggle as HTMLElement
        const infoSection = this.refs.infoSection as HTMLElement
        const accordionIcon = this.refs.accordionIcon as HTMLElement | null

        // Options are automatically collected from data-options-* attributes
        // data-options-start-open="true" becomes this.options.startOpen
        if (this.options.startOpen) {
            infoSection.classList.add('is-open')
            if (accordionIcon) {
                accordionIcon.classList.add('is-open')
            }

            // Fire continuous resize events during initial open animation
            // This ensures smooth updates for all modules as the accordion opens
            const animationDuration = this.options.animationDuration  // Already has default from option definition
            const intervalTime = 5  // Fire event every 5ms (matching toggle behavior)
            const numberOfEvents = Math.floor(animationDuration / intervalTime)

            setTimeout(() => {
                let eventCount = 0
                const resizeInterval = setInterval(() => {
                    this.publish('framework:requestResize', {
                        source: 'accordion',
                        reason: 'initial-opening',
                        delay: 0  // No additional delay needed
                    })

                    eventCount++
                    if (eventCount >= numberOfEvents) {
                        clearInterval(resizeInterval)

                        // Fire one final event to ensure final position is captured
                        this.publish('framework:requestResize', {
                            source: 'accordion',
                            reason: 'initial-open-complete',
                            delay: 0
                        })
                    }
                }, intervalTime)
            }, 0) // Small delay to ensure DOM is ready
        }

        // Now we don't need to check if accordionToggle exists - we know it does
        accordionToggle.addEventListener('click', () => this.toggle())
        // Subscribe to the framework's global resize event.
        this.subscribe('framework:resize', () => this.resize())

        // Also subscribe to initial size event for first layout
        this.subscribe('framework:initialSize', () => this.resize())
    }

    toggle() {
        // We can still access refs directly for methods called after init
        // Since module would have self-destructed if required refs were missing
        const infoSection = this.refs.infoSection as HTMLElement
        const accordionIcon = this.refs.accordionIcon as HTMLElement | null

        const wasOpen = infoSection.classList.contains('is-open')
        infoSection.classList.toggle('is-open')

        // Only toggle icon if it exists (it's optional)
        if (accordionIcon) {
            accordionIcon.classList.toggle('is-open')
        }

        const isNowOpen = !wasOpen

        // Fire continuous resize events during the animation
        // This ensures smooth updates for all modules as the accordion animates
        const animationDuration = this.options.animationDuration  // Already has default from option definition
        const intervalTime = 5  // Fire event every 5ms
        const numberOfEvents = Math.floor(animationDuration / intervalTime)

        let eventCount = 0
        const resizeInterval = setInterval(() => {
            this.publish('framework:requestResize', {
                source: 'accordion',
                reason: isNowOpen ? 'opening' : 'closing',
                delay: 0  // No additional delay needed
            })

            eventCount++
            if (eventCount >= numberOfEvents) {
                clearInterval(resizeInterval)

                // Fire one final event to ensure final position is captured
                this.publish('framework:requestResize', {
                    source: 'accordion',
                    reason: 'animation-complete',
                    delay: 0
                })
            }
        }, intervalTime)

        if (isNowOpen) {
            // Get the accordion's position relative to the viewport
            const rect = infoSection.getBoundingClientRect()

            const isFullyVisible = rect.top >= 0 && rect.bottom + 300 <= window.innerHeight

            if (!isFullyVisible) {
                infoSection.addEventListener('transitionend', () => {
                    infoSection.scrollIntoView({
                        behavior: 'smooth', // Makes the scroll animated
                        block: 'center',    // Scrolls the minimum amount to bring the element into view
                    })
                }, { once: true })
            }
        }

        this.log('accordion toggled - now ' + (isNowOpen ? 'open' : 'closed'))
    }

    resize() {
    }
}
