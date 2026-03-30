// @ts-nocheck
import LucidModule from './LucidModule'
import type { RefRequirement, OptionDefinition } from './LucidModule'

export default class Burger extends LucidModule
{
    private accordions: Array<{
        toggle: HTMLElement
        infoSection: HTMLElement
        icon: HTMLElement | null
    }> = []
    private trigger: HTMLElement | null = null

    constructor(element: HTMLElement, options: object)
    {
        super(element, options)
    }

    protected get requiredRefs(): RefRequirement[]
    {
        return [
            { name: 'overlay', type: 'div' },
            // { name: 'close', type: 'div' },
        ]
    }

    /**
     * Initializes the module by finding elements and binding events.
     */
    protected init()
    {
        const trigger = this.element.parentElement?.querySelector('[data-burger-trigger]') as HTMLElement

        if (trigger)
        {
            this.trigger = trigger
            
            // Ensure menu element has an ID for aria-controls
            if (!this.element.id)
            {
                this.element.id = 'navigation-menu'
            }
            
            // Make trigger accessible
            trigger.setAttribute('role', 'button')
            trigger.setAttribute('tabindex', '0')
            trigger.setAttribute('aria-label', 'Toggle navigation menu')
            trigger.setAttribute('aria-expanded', 'false')
            trigger.setAttribute('aria-controls', this.element.id)
            trigger.style.setProperty('cursor', 'pointer')
            
            // Click handler
            trigger.addEventListener('click', () =>
            {
                if (this.active)
                {
                    this.close()
                }
                else
                {
                    this.open()
                }
            })
            
            // Keyboard handler for Enter and Space keys
            trigger.addEventListener('keydown', (e: KeyboardEvent) =>
            {
                if (e.key === 'Enter' || e.key === ' ')
                {
                    e.preventDefault()
                    if (this.active)
                    {
                        this.close()
                    }
                    else
                    {
                        this.open()
                    }
                }
            })
        }
        this.refs.overlay.addEventListener('click', () => this.close())
        // this.refs.close.addEventListener('click', () => this.close())

        document.addEventListener('keydown', (e) =>
        {
            if (e.key === 'Escape' && this.active)
            {
                this.close()
            }
        })
    }

    open()
    {
        this.active = true
        this.element.classList.add('open')
        document.body.classList.add('nav-open')
        document.body.style.overflow = 'hidden'
        
        // Update accessibility attributes
        if (this.trigger)
        {
            this.trigger.setAttribute('aria-expanded', 'true')
        }
    }

    close()
    {
        this.active = false
        this.element.classList.remove('open')
        document.body.classList.remove('nav-open')
        document.body.style.overflow = ''
        
        // Update accessibility attributes
        if (this.trigger)
        {
            this.trigger.setAttribute('aria-expanded', 'false')
            // Return focus to trigger when closing
            this.trigger.focus()
        }
    }
}
