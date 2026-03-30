// @ts-nocheck
import LucidModule from './LucidModule'
import type { RefRequirement, OptionDefinition } from './LucidModule'
import Core from 'smooothy'

export default class MobCarousel extends LucidModule
{
    private loop: any
    private loopActive: any

    constructor(element: HTMLElement, options: object)
    {
        super(element, options)
    }

    protected get optionDefinitions(): OptionDefinition[]
    {
        return [
            {
                name: 'gap',
                type: 'string',
                default: '20px',
                description: 'Gap between items',
            },
            {
                name: 'width',
                type: 'string',
                default: '90%',
                description: 'Item width',
            },
            {
                name: 'loop',
                type: 'boolean',
                default: 'true',
            },
        ]
    }

    protected get requiredRefs(): RefRequirement[]
    {
        return [{ name: 'item', type: 'div', multiple: true, required: true }]
    }

    /**
     * Initializes the module by finding elements and binding events.
     */
    protected init()
    {
        this.check()
        window.requestAnimationFrame(() => this.tick())
        window.addEventListener('resize', () => this.check())
    }

    tick()
    {
        if (!this.loopActive) return

        this.loop.update()

        requestAnimationFrame(() => this.tick())
    }

    check()
    {
        if (window.innerWidth < 991 && !this.loopActive)
        {
            this.runSlider()
        }
        else if (window.innerWidth >= 991 && this.loopActive)
        {
            this.killLoop()
            this.unwrapItems()
        }
    }

    runSlider()
    {
        const items = this.refs.item as HTMLElement[]

        // Wrap each item with a div and add padding
        items.forEach((item) =>
        {
            const wrapper = document.createElement('div')
            wrapper.style.paddingRight = this.options.gap
            wrapper.style.width = this.options.width
            wrapper.style.flex = 'none'
            wrapper.style.display = 'block'
            item.parentNode?.insertBefore(wrapper, item)
            wrapper.appendChild(item)
        })

        // Set parent container styles for better mobile/Safari compatibility
        this.element.style.display = 'flex'
        this.element.style.setProperty('flex-direction', 'row')
        this.element.style.willChange = 'transform'
        this.element.style.gap = '0px'

        // Use requestAnimationFrame to ensure layout is complete before initializing loop
        requestAnimationFrame(() =>
        {
            // const wrappedItems = this.element.children
            // this.loop = horizontalLoop(wrappedItems, { paused: true, draggable: true })
            this.loop = new Core(this.element, {
                snap: true,
                infinite: this.options.loop,
                lerpFactor: 0.1,
                dragSensitivity: 0.005,
            })
            this.loopActive = true
            this.tick()
        })
    }

    killLoop()
    {
        if (this.loop)
        {
            this.loop.destroy()
            this.loopActive = false
        }
    }

    unwrapItems()
    {
        const items = this.refs.item as HTMLElement[]
        items.forEach((item) =>
        {
            const wrapper = item.parentNode
            if (wrapper && wrapper !== this.element)
            {
                // Reset any inline transforms/styles added by GSAP
                item.style.transform = ''
                item.style.willChange = ''
                wrapper.parentNode?.insertBefore(item, wrapper)
                wrapper.remove()
            }
        })

        // Reset container styles
        this.element.style.willChange = ''
    }

    /**
     * Cleans up event listeners to prevent memory leaks.
     * This is crucial for performance, especially in single-page applications.
     */
    destroy()
    {
        // Call parent destroy to clean up subscriptions
        super.destroy()
    }
}
