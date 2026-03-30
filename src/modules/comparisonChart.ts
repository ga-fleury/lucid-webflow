import LucidModule from './LucidModule'
import type { RefRequirement, OptionDefinition } from './LucidModule'

export default class ComparisonChart extends LucidModule
{
    private listItems: HTMLCollectionOf<Element> | null = null
    private firstListElement: HTMLElement | null = null
    private listItemHeight: number | undefined
    private paddingOffset: number | undefined

    constructor(element: HTMLElement, options: object)
    {
        super(element, options)
    }

    // Define what refs this module requires
    protected get requiredRefs(): RefRequirement[]
    {
        return [
            { name: 'comparison-highlight', type: 'container' },
            { name: 'comparison-healthcare', type: 'container' },
            { name: 'comparison-chart', type: 'container' },
            { name: 'comparison-list', type: 'container' },
            { name: 'checkbox', type: 'input', multiple: true },
            { name: 'x-icon', type: 'icon', multiple: true },
            { name: 'comparison-title', type: 'text', multiple: true },
            { name: 'check-wrapper', type: 'container', multiple: true },
            { name: 'x-wrapper', type: 'container', multiple: true },
        ]
    }

    // Define what options this module accepts
    protected get optionDefinitions(): OptionDefinition[]
    {
        return [
            {
                name: 'title',
                type: 'string',
                default: 'Number of tests covered yearly',
                description: 'Title text for the comparison',
            },
            {
                name: 'function',
                type: 'string',
                default: '100',
                description: 'Value for the Function column',
            },
            {
                name: 'healthcare',
                type: 'string',
                default: '~19',
                description: 'Value for the Healthcare column',
            },
        ]
    }

    /**
     * Initializes the module by finding elements and binding events.
     */
    protected init()
    {
        // Module will only reach here if all required refs exist (otherwise it self-destructs)
        // Access refs directly - they're already validated and available
        const comparisonHighlight = this.refs.comparisonHighlight as HTMLElement
        const comparisonHealthcare = this.refs.comparisonHealthcare as HTMLElement
        const comparisonChart = this.refs.comparisonChart as HTMLElement
        const comparisonList = this.refs.comparisonList as HTMLElement

        // Get list items BEFORE any DOM manipulation
        this.listItems = comparisonList?.children || null

        // Only move elements if they exist and aren't already in the chart
        if (comparisonHighlight && comparisonChart)
        {
            if (comparisonHighlight.parentElement !== comparisonChart)
            {
                comparisonChart.appendChild(comparisonHighlight)
            }
        }
        if (comparisonHealthcare && comparisonChart)
        {
            if (comparisonHealthcare.parentElement !== comparisonChart)
            {
                comparisonChart.appendChild(comparisonHealthcare)
            }
        }

        // Clone and modify the first list element if it exists
        if (comparisonList && comparisonList.firstElementChild)
        {
            this.firstListElement = comparisonList.firstElementChild.cloneNode(true) as HTMLElement

            // Ensure the cloned element has the comparison_item class
            if (!this.firstListElement.classList.contains('comparison_item'))
            {
                this.firstListElement.classList.add('comparison_item')
            }

            const titleElement = this.firstListElement.querySelector('[data-ref="comparison-title"]')
            const checkElement = this.firstListElement.querySelector('[data-ref="check-wrapper"]')
            const xElement = this.firstListElement.querySelector('[data-ref="x-wrapper"]')

            // Options are automatically validated and have defaults applied
            const title = this.options.title
            const functionValue = this.options.function
            const healthcareValue = this.options.healthcare

            if (titleElement) titleElement.innerHTML = `${title}`
            if (checkElement) checkElement.innerHTML = functionValue
            if (xElement) xElement.innerHTML = healthcareValue

            // Prepend the cloned element to the list
            if (this.firstListElement)
            {
                comparisonList.insertBefore(this.firstListElement, comparisonList.firstChild)
            }

            // Re-query list items after DOM manipulation
            this.listItems = comparisonList.getElementsByClassName('comparison_item') || null
        }

        // Subscribe to the framework's global resize event.
        this.subscribe('framework:resize', () => this.resize())

        // Also subscribe to initial size event for first layout
        this.subscribe('framework:initialSize', () => this.resize())

        // Perform an initial calculation for the layout.
        this.resize()
    }

    /**
     * Refresh list items after DOM changes
     */
    private refreshListItems(): void
    {
        const comparisonList = this.refs.comparisonList as HTMLElement
        if (comparisonList)
        {
            this.listItems = comparisonList.getElementsByClassName('comparison_item')
        }
    }

    /**
     * Recalculates and sets the --height CSS custom property.
     * This is useful for smooth CSS height transitions.
     */
    resize()
    {
        // Refresh list items to ensure we have current DOM state
        this.refreshListItems()

        // Access refs directly - they're validated on init
        const comparisonHighlight = this.refs.comparisonHighlight as HTMLElement
        const comparisonHealthcare = this.refs.comparisonHealthcare as HTMLElement
        const comparisonChart = this.refs.comparisonChart as HTMLElement

        // Handle multiple refs - get first element from arrays
        const checkboxes = this.refs.checkbox as HTMLElement[]
        const xIcons = this.refs.xIcon as HTMLElement[]
        const checkbox = checkboxes?.[0] as HTMLInputElement
        const xIcon = xIcons?.[0] as HTMLElement
        const xElement = this.firstListElement?.querySelector('[data-ref="x-wrapper"]')
        const isMobile = window.innerWidth <= 768 ? true : false

        if (!checkbox || !xIcon)
        {
            console.warn('[ComparisonChart] Missing checkbox or xIcon for resize')
            return
        }

        // Safety checks for list items
        if (!this.listItems || this.listItems.length < 2)
        {
            console.warn(
                '[ComparisonChart] Not enough list items for resize calculation (found:',
                this.listItems?.length || 0,
                ')'
            )
            return
        }

        try
        {
            // Recalculates height for list items
            this.listItemHeight = 0

            Array.from(this.listItems).forEach((item) =>
            {
                const itemHeight = (item as HTMLElement).clientHeight
                this.listItemHeight = (this.listItemHeight || 0) + itemHeight
            })

            // this.listItemHeight = this.listItems[1].clientHeight
            this.paddingOffset = parseInt(window.getComputedStyle(this.listItems[1]).paddingTop, 10)

            // Calculate and set the height
            const heightValue = isMobile ? 124 : 164
            const newHeight = heightValue + 24 + this.listItemHeight - this.paddingOffset
            comparisonHighlight.style.height = newHeight + 'px'

            // Adjusts the position of the highlight box
            const chartRect = comparisonChart.getBoundingClientRect()
            const checkboxRect = checkbox.getBoundingClientRect()
            const highlightRect = comparisonHighlight.getBoundingClientRect()
            const xElementRect = xElement?.getBoundingClientRect()
            const highlightLeft = checkboxRect.left - chartRect.left - highlightRect.width / 2 + checkboxRect.width / 2
            comparisonHighlight.style.left = highlightLeft + 'px'

            const highlightTop = isMobile ? -58 : -72
            comparisonHighlight.style.top = highlightTop + 'px'

            // Adjusts the position of the std. healthcare label
            const xIconRect = xIcon.getBoundingClientRect()
            const healthcareRect = comparisonHealthcare.getBoundingClientRect()
            const healthcareLeft = xIconRect.left - chartRect.left - healthcareRect.width / 2 + xIconRect.width / 2
            comparisonHealthcare.style.left = healthcareLeft + 'px'
            comparisonHealthcare.style.top = highlightTop + 'px'
        }
        catch (error)
        {
            console.error('[ComparisonChart] Error during resize:', error)
        }
    }

    /**
     * Cleans up event listeners to prevent memory leaks.
     * This is crucial for performance, especially in single-page applications.
     */
    destroy()
    {
        // Call parent destroy to clean up all subscriptions
        super.destroy()
    }
}
