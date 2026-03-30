// @ts-nocheck
import gsap from 'gsap'
import LucidModule from './LucidModule'

export default class TextLink extends LucidModule
{
    constructor(element: HTMLElement, options: object)
    {
        super(element, options)
    }

    /**
     * Initializes the module by finding elements and binding events.
     */
    protected init()
    {
        return;
        const arrow = this.element.querySelectorAll('.svg')[1]
        const arrowWidth = arrow?.getBoundingClientRect().width || 0
        const gap = parseInt(getComputedStyle(this.element).getPropertyValue('gap')) || 0

        this.element.style.setProperty('--move', arrowWidth + gap + 'px')
    }
}
