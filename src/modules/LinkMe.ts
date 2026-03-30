// @ts-nocheck
import LucidModule from './LucidModule'
import type { OptionDefinition } from './LucidModule'

export default class LinkMe extends LucidModule
{
    private targetUrl: string | null = null
    private anchorElement: HTMLAnchorElement | null = null
    private anchorTarget: string | null = null
    private anchorRel: string | null = null
    private originalCursor: string | null = null
    private appliedRole = false
    private appliedTabIndex = false

    constructor(element: HTMLElement, options: object)
    {
        super(element, options)
    }

    protected get optionDefinitions(): OptionDefinition[]
    {
        return [
            {
                name: 'url',
                type: 'string',
                required: false,
                description: 'Destination URL to use when no anchor is provided'
            },
            {
                name: 'target',
                type: 'string',
                required: false,
                description: 'Optional window target (e.g., _blank)'
            },
        ]
    }

    protected init()
    {
        

        setTimeout(() => {
            this.anchorElement = this.findAnchor()
        this.targetUrl = this.resolveTargetUrl()

        

        if (!this.targetUrl)
        {
            if (typeof window !== 'undefined' && window?.Lucid?.debug)
            {
                console.warn('[LinkMe] No target URL found for element', this.element)
            }
            return
        }

        this.anchorTarget = this.resolveTargetAttribute()
        this.anchorRel = this.resolveRelAttribute()


        const self = this;

            self.prepareElement()
            self.element.addEventListener('click', self.handleClick.bind(self))
            self.element.addEventListener('keydown', self.handleKeydown.bind(self))
        }, 1000)

       
    }

    private findAnchor(): HTMLAnchorElement | null
    {
        if (this.element instanceof HTMLAnchorElement)
        {
            return this.element
        }

        return this.element.querySelector('a[href]')
    }

    private resolveTargetUrl(): string | null
    {
        const optionUrl = typeof this.options.url === 'string' ? this.options.url.trim() : ''

        if (optionUrl)
        {
            if (this.anchorElement)
            {
                this.anchorElement.setAttribute('href', optionUrl)
            }
            return optionUrl
        }

        if (this.anchorElement && this.anchorElement.href)
        {
            return this.anchorElement.href
        }

        return null
    }

    private resolveTargetAttribute(): string | null
    {
        if (typeof this.options.target === 'string' && this.options.target.trim())
        {
            return this.options.target.trim()
        }

        if (this.anchorElement)
        {
            const anchorTarget = this.anchorElement.getAttribute('target')
            return anchorTarget && anchorTarget.trim() ? anchorTarget : null
        }

        const attrTarget = this.element.getAttribute('target')
        return attrTarget && attrTarget.trim() ? attrTarget.trim() : null
    }

    private resolveRelAttribute(): string | null
    {
        if (this.anchorElement)
        {
            const rel = this.anchorElement.getAttribute('rel')
            return rel && rel.trim() ? rel.trim() : null
        }
        return null
    }

    private prepareElement()
    {
        this.originalCursor = this.element.style.cursor || null
        this.element.style.cursor = 'pointer'

        if (!(this.element instanceof HTMLAnchorElement))
        {
            if (!this.element.hasAttribute('role'))
            {
                this.element.setAttribute('role', 'link')
                this.appliedRole = true
            }

            if (!this.element.hasAttribute('tabindex'))
            {
                this.element.setAttribute('tabindex', '0')
                this.appliedTabIndex = true
            }
        }
    }

    private handleClick(event: MouseEvent)
    {
        if (!this.targetUrl)
        {
            return
        }

        if (event.defaultPrevented || (event.button !== undefined && event.button !== 0))
        {
            return
        }

        const targetElement = event.target as Element | null

        if (this.anchorElement && targetElement && this.anchorElement.contains(targetElement))
        {
            return
        }

        const interactiveSelector = 'a, button, input, textarea, select, [role="button"], [role="link"]'
        if (targetElement)
        {
            const interactiveAncestor = targetElement.closest(interactiveSelector)
            if (interactiveAncestor && interactiveAncestor !== this.element)
            {
                return
            }
        }

        const isModifiedClick = event.metaKey || event.ctrlKey || event.shiftKey || event.altKey

        event.preventDefault()

        if (this.anchorElement)
        {
            if (!this.anchorElement.getAttribute('href'))
            {
                this.anchorElement.setAttribute('href', this.targetUrl)
            }

            if (isModifiedClick)
            {
                this.openWithSyntheticAnchor(this.anchorTarget || '_blank', this.anchorRel)
                return
            }

            this.anchorElement.click()
            return
        }

        const target = isModifiedClick ? '_blank' : (this.anchorTarget || '_self')
        this.openWithSyntheticAnchor(target, this.anchorRel)
    }

    private handleKeydown(event: KeyboardEvent)
    {
        if (!this.targetUrl)
        {
            return
        }

        if (event.key !== 'Enter' && event.key !== ' ')
        {
            return
        }

        event.preventDefault()

        const openInNewTab = event.metaKey || event.ctrlKey
        this.followLink(openInNewTab)
    }

    private followLink(openInNewTab: boolean)
    {
        if (!this.targetUrl)
        {
            return
        }

        if (openInNewTab)
        {
            this.openWithSyntheticAnchor(this.anchorTarget || '_blank', this.anchorRel)
            return
        }

        if (this.anchorElement)
        {
            if (!this.anchorElement.getAttribute('href'))
            {
                this.anchorElement.setAttribute('href', this.targetUrl)
            }
            this.anchorElement.click()
            return
        }

        this.openWithSyntheticAnchor(this.anchorTarget || '_self', this.anchorRel)
    }

    private openWithSyntheticAnchor(target: string | null, rel: string | null)
    {
        if (!this.targetUrl || typeof document === 'undefined')
        {
            return
        }

        const tempAnchor = document.createElement('a')
        tempAnchor.href = this.targetUrl

        if (target)
        {
            tempAnchor.target = target
        }

        if (rel)
        {
            tempAnchor.rel = rel
        }
        else if (target === '_blank')
        {
            tempAnchor.rel = 'noopener noreferrer'
        }

        tempAnchor.style.display = 'none'
        document.body.appendChild(tempAnchor)
        tempAnchor.click()
        document.body.removeChild(tempAnchor)
    }

    destroy()
    {
        this.element.removeEventListener('click', this.handleClick)
        this.element.removeEventListener('keydown', this.handleKeydown)

        if (this.originalCursor !== null)
        {
            this.element.style.cursor = this.originalCursor
        }
        else
        {
            this.element.style.removeProperty('cursor')
        }

        if (this.appliedRole)
        {
            this.element.removeAttribute('role')
        }

        if (this.appliedTabIndex)
        {
            this.element.removeAttribute('tabindex')
        }

        super.destroy()
    }
}
