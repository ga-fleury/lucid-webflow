// @ts-nocheck
import LucidModule from './LucidModule'
import gsap from 'gsap'
import type { RefRequirement } from './LucidModule'

export default class Scans extends LucidModule
{
    private active: boolean = false

    constructor(element: HTMLElement, options: object)
    {
        super(element, options)
    }

    // standardizing the access to references using data-ref custom attribute instead of class query selectors
    protected get requiredRefs(): RefRequirement[]
    {
        return [
            { name: 'item', type: 'div', multiple: true, required: true },
            { name: 'popup', type: 'div', multiple: true, required: true },
        ]
    }

    protected init()
    {
        this.refs.item.forEach((item: HTMLElement, index: number) =>
        {
            const trigger = item.querySelector('.scans_trigger')
            trigger?.addEventListener('click', () => this.open(index))
        })
        this.refs.popup.forEach((popup: HTMLElement, index: number) =>
        {
            const overlay = popup.querySelector('.scans_popup-overlay')
            overlay?.addEventListener('click', () => this.close(index))
            const closeBtn = popup.querySelector('.popup_close')
            closeBtn?.addEventListener('click', () => this.close(index))
        })
    }

    open(index)
    {
        this.active = true
        this.refs.popup[index].classList.add('open')
    }

    close()
    {
        this.active = false
        this.refs.popup.forEach((popup: HTMLElement) => popup.classList.remove('open'))
    }
}
