import LucidModule from './LucidModule'
import { horizontalLoop } from '../utils/HorizontalLoop'
import gsap from 'gsap'

export default class Trusted extends LucidModule
{
    private loop: any
    private loopActive: any

    constructor(element: HTMLElement, options: object)
    {
        super(element, options)
    }

    /**
     * Initializes the module by finding elements and binding events.
     */
    protected init()
    {
        const items = this.element.querySelectorAll('.trusted_item')
        items[0].classList.add('active')

        items.forEach((item) =>
        {
            const el = item as HTMLElement
            el.style.setProperty('--flex', `${1 / items.length}`)

            const content = el.querySelector('.trusted_content') as HTMLElement

            el.addEventListener('mouseenter', () =>
            {
                items.forEach((i) => i.classList.remove('active'))
                el.classList.add('active')
            })
        })

        if (window.innerWidth < 479)
        {
            this.runSlider()
        }

        window.addEventListener('resize', () =>
        {
            if (window.innerWidth < 479 && !this.loopActive)
            {
                this.runSlider()
            }
            else if (window.innerWidth >= 479 && this.loopActive)
            {
                this.loop.kill()
                this.loopActive = false
            }
        })
    }

    runSlider()
    {
        const items = this.element.querySelectorAll('.trusted_item')
        this.loop = horizontalLoop(items, { paused: true, draggable: true })

        this.loopActive = true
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
