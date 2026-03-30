// @ts-nocheck
import LucidModule from './LucidModule'
import type { RefRequirement, OptionDefinition } from './LucidModule'
import { horizontalLoop } from '../utils/HorizontalLoop'

export default class Carosusel extends LucidModule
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
                default: '32px',
                description: 'Gap between items',
            },
            {
                name: 'width',
                type: 'string',
                default: 'auto',
                description: 'Item width',
            },
        ]
    }

    protected get requiredRefs(): RefRequirement[]
    {
        return [
            { name: 'item', type: 'div', multiple: true, required: true },
            { name: 'list', type: 'div', multiple: false, required: true },
            { name: 'arrow-left', type: 'div', multiple: false, required: true },
            { name: 'arrow-right', type: 'div', multiple: false, required: true },
        ]
    }

    /**
     * Initializes the module by finding elements and binding events.
     */
    protected init()
    {
        this.runSlider()
    }

    runSlider()
    {
        const items = this.refs.item as HTMLElement[]
        const list = this.refs.list as HTMLElement

        // Duplicate items for seamless looping
        items.forEach((item) =>
        {
            const clone = item.cloneNode(true) as HTMLElement
            list.appendChild(clone)
        })

        // Get all items including clones
        const allItems = Array.from(list.children) as HTMLElement[]

        // Wrap each item with a div and add padding
        allItems.forEach((item) =>
        {
            const wrapper = document.createElement('div')
            wrapper.style.paddingRight = this.options.gap
            wrapper.style.width = this.options.width
            wrapper.style.flex = 'none'
            item.parentNode?.insertBefore(wrapper, item)
            wrapper.appendChild(item)
        })

        // Get all wrappers for the horizontal loop
        const wrappedItems = Array.from(list.children) as HTMLElement[]
        this.loop = horizontalLoop(wrappedItems, { paused: true, draggable: true })

        const carousel = this.loop

        this.loopActive = true

        this.refs.arrowLeft.addEventListener('click', () =>
        {
            carousel.previous({ duration: 0.6, ease: 'power3' })
        })

        this.refs.arrowRight.addEventListener('click', () =>
        {
            carousel.next({ duration: 0.6, ease: 'power3' })
        })
    }

    killLoop()
    {
        if (this.loop)
        {
            // Kill draggable instance if it exists
            if (this.loop.draggable)
            {
                this.loop.draggable.kill()
            }
            // Kill the timeline
            this.loop.kill()
            this.loop = null
        }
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
