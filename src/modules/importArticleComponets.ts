// @ts-nocheck
import LucidModule from './LucidModule'
import type { RefRequirement, OptionDefinition } from './LucidModule'

export default class importArticleComponets extends LucidModule
{
    constructor(element: HTMLElement, options: object)
    {
        super(element, options)
    }

    protected init()
    {
        // Find all instances within this.element that have the data-cta-component attribute
        const instances = this.element.querySelectorAll('[data-cta-component]')
        
        if (instances.length === 0) {
            console.warn(`[${this.constructor.name}] No elements with data-cta-component attribute found`)
            this.element.setAttribute('loaded', 'true')
            return
        }

        // Process each instance
        instances.forEach((instance) => {
            const componentId = instance.getAttribute('data-cta-component')
            
            if (!componentId) {
                console.warn(`[${this.constructor.name}] Found element with data-cta-component but no value:`, instance)
                return
            }

            // Create the wrapping div with class 'blog_biomarker'
            const divParent = document.createElement('div')
            divParent.classList.add('blog_biomarker')
            instance.appendChild(divParent)

            // Create the component container
            const componentDiv = document.createElement('div')
            componentDiv.classList.add('blog_biomarker-component')
            divParent.appendChild(componentDiv)

            // Find the component by ID in the document body
            const currentComponent = document.body.querySelector(`#${componentId}`)

            if (currentComponent) {
                componentDiv.appendChild(currentComponent)
            } else {
                console.error(`[${this.constructor.name}] No component found with id:`, componentId)
            }

            // Mark this instance as loaded
            instance.setAttribute('loaded', 'true')
        })

        // Mark the main element as loaded
        this.element.setAttribute('loaded', 'true')
    }
}
