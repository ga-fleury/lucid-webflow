import LucidModule from './LucidModule'
import type { RefRequirement } from './LucidModule'

export default class FaqFilter extends LucidModule
{
    private inputElement: HTMLInputElement | null = null
    private categoriesContainer: HTMLElement | null = null
    private jumpMenu: HTMLElement | null = null
    private clearButton: SVGSVGElement | null = null
    private searchIcon: SVGSVGElement | null = null
    private searchTimeout: ReturnType<typeof setTimeout> | null = null
    private originalDisplayStates: Map<HTMLElement, string> = new Map()
    private boundSearchHandler: ((e: Event) => void) | null = null

    constructor(element: HTMLElement, options: object)
    {
        super(element, options)
    }

    protected get requiredRefs(): RefRequirement[]
    {
        return [
            { name: 'input', type: 'input', multiple: false, required: true },
            { name: 'categories-container', type: 'div', multiple: false, required: true },
            { name: 'jump-menu', type: 'div', multiple: false, required: false }, // Optional - may not exist on all pages
        ]
    }

    protected init()
    {
        // Check for both kebab-case and camelCase variations
        this.inputElement = (this.refs.input || this.refs.Input) as HTMLInputElement | null
        this.categoriesContainer = (this.refs.categoriesContainer || this.refs['categories-container']) as HTMLElement | null
        this.jumpMenu = (this.refs.jumpMenu || this.refs['jump-menu']) as HTMLElement | null

        if (!this.inputElement || !this.categoriesContainer)
        {
            console.error('[FaqFilter] Required refs not found', {
                input: this.refs.input,
                categoriesContainer: this.refs.categoriesContainer
            })
            return
        }

        if (!this.jumpMenu)
        {
            console.warn('[FaqFilter] Jump menu not found - category filtering will be disabled')
        }

        // Store references in local variables for setTimeout callback
        const input = this.inputElement

        // Create search icon immediately if input is empty
        if (!input.value.trim())
        {
            this.createSearchIcon()
        }

        // Delay event listener setup to ensure DOM is fully ready
        setTimeout(() => {
            if (!input || !input.parentElement)
            {
                console.error('[FaqFilter] Input element is not accessible after timeout')
                return
            }
            
            // Set up search input listener
            const boundHandler = (e: Event) => {
                this.handleSearch(e)
            }
            
            input.addEventListener('input', boundHandler)
            input.addEventListener('keyup', boundHandler)
            
            // Store the bound handler for cleanup
            this.boundSearchHandler = boundHandler
            
            // Ensure this.inputElement is set
            if (!this.inputElement)
            {
                this.inputElement = input
            }
            
            // Set up clear button if input has value (search icon should already be created if empty)
            if (input.value.trim())
            {
                if (this.searchIcon)
                {
                    this.removeSearchIcon()
                }
                this.createClearButton()
            }
            else
            {
                // Only create search icon if it doesn't exist yet
                if (!this.searchIcon)
                {
                    this.createSearchIcon()
                }
            }
        }, 1000)
    }

    private handleSearch = (event: Event) =>
    {
        const target = event.target as HTMLInputElement
        const searchTerm = target.value.trim().toLowerCase()

        // Clear existing timeout
        if (this.searchTimeout)
        {
            clearTimeout(this.searchTimeout)
        }

        // Debounce search
        this.searchTimeout = setTimeout(() =>
        {
            this.performFilter(searchTerm)
        }, 300)

        // Show/hide clear button - do this immediately, not debounced
        if (!this.inputElement && target)
        {
            this.inputElement = target
        }
        
        // Handle search icon and clear button visibility
        if (searchTerm)
        {
            // Always remove search icon first (this will also check DOM directly)
            this.removeSearchIcon()
            // Show/create clear button
            if (!this.clearButton)
            {
                this.createClearButton()
            }
        }
        else
        {
            // Remove clear button
            this.removeClearButton()
            // Show/create search icon
            if (!this.searchIcon)
            {
                this.createSearchIcon()
            }
        }
    }

    private performFilter(searchTerm: string)
    {
        // Re-fetch refs if they're null (might have been cleared)
        if (!this.categoriesContainer)
        {
            this.categoriesContainer = (this.refs.categoriesContainer || this.refs['categories-container']) as HTMLElement | null
        }

        if (!this.jumpMenu)
        {
            this.jumpMenu = (this.refs.jumpMenu || this.refs['jump-menu']) as HTMLElement | null
        }

        if (!this.categoriesContainer)
        {
            console.error('[FaqFilter] Categories container is null')
            return
        }

        if (!searchTerm)
        {
            this.resetFilter()
            return
        }

        // Find all FAQ items - prioritize .faq_item_wrapper, then fall back to broader search
        const allItems: HTMLElement[] = []
        const categorySections: Map<string, HTMLElement[]> = new Map()

        // First, try to find .faq_item_wrapper elements (most specific)
        let candidates = this.categoriesContainer.querySelectorAll('.faq_item_wrapper')

        // If no wrappers found, look for common FAQ item patterns
        if (candidates.length === 0)
        {
            candidates = this.categoriesContainer.querySelectorAll('[class*="faq_item"], [class*="faq-item"], article.faq, .faq-question')
        }

        // If still nothing, fall back to any article or item-like elements
        if (candidates.length === 0)
        {
            candidates = this.categoriesContainer.querySelectorAll('article, [class*="item"]')
        }

        if (candidates.length > 0)
        {
            candidates.forEach((element) =>
            {
                if (element instanceof HTMLElement)
                {
                    allItems.push(element)
                }
            })
        }
        else
        {
            // Last resort: use direct children
            console.warn('[FaqFilter] Could not find FAQ items with standard selectors, using direct children')
            Array.from(this.categoriesContainer.children).forEach((child) =>
            {
                if (child instanceof HTMLElement)
                {
                    allItems.push(child)
                }
            })
        }

        console.log(`[FaqFilter] Found ${allItems.length} items to search`)

        // Filter items based on search term
        const visibleItems: HTMLElement[] = []
        const visibleCategoryTitles: Set<string> = new Set()

        console.log(`[FaqFilter] Searching for: "${searchTerm}"`)

        allItems.forEach((item) =>
        {
            const itemText = this.getTextContent(item).toLowerCase()
            const matches = itemText.includes(searchTerm)

            // Find the .faq_item_wrapper that contains this item
            const itemWrapper = this.findItemWrapper(item)

            if (matches)
            {
                console.log('[FaqFilter] Match found:', itemText.substring(0, 100))
                visibleItems.push(item)
                
                // Show the wrapper if it exists, otherwise show the item itself
                if (itemWrapper)
                {
                    itemWrapper.style.display = ''
                }
                else
                {
                    item.style.display = ''
                }
                
                // Find which category this item belongs to
                const categoryTitleText = this.findItemCategory(item)
                if (categoryTitleText)
                {
                    visibleCategoryTitles.add(categoryTitleText.toLowerCase())
                }
            }
            else
            {
                // Hide the wrapper if it exists, otherwise hide the item itself
                if (itemWrapper)
                {
                    itemWrapper.style.display = 'none'
                }
                else
                {
                    item.style.display = 'none'
                }
            }
        })

        // Check if we have any results
        if (visibleItems.length === 0)
        {
            // No results - hide everything and show no results message
            console.log('[FaqFilter] No matching items found for:', searchTerm)
            this.flashInputRed()
            // Continue to hide non-matching items (don't return early)
        }

        // Hide/show category wraps and titles based on visible items
        this.filterCategoryWraps(visibleItems)

        // Filter categories in jump menu based on visible category titles (if jump menu exists)
        if (this.jumpMenu)
        {
            this.filterCategories(visibleCategoryTitles)
        }
    }

    private getTextContent(element: HTMLElement): string
    {
        // Get all text content, excluding script and style tags
        let text = ''
        const walker = document.createTreeWalker(
            element,
            NodeFilter.SHOW_TEXT,
            {
                acceptNode: (node) =>
                {
                    const parent = node.parentElement
                    if (!parent)
                    {
                        return NodeFilter.FILTER_REJECT
                    }
                    const tagName = parent.tagName.toLowerCase()
                    if (tagName === 'script' || tagName === 'style')
                    {
                        return NodeFilter.FILTER_REJECT
                    }
                    return NodeFilter.FILTER_ACCEPT
                }
            }
        )

        let node
        while ((node = walker.nextNode()))
        {
            if (node.textContent)
            {
                text += node.textContent + ' '
            }
        }

        return text.trim()
    }

    private findItemWrapper(item: HTMLElement): HTMLElement | null
    {
        // Walk up the DOM to find the .faq_item_wrapper that contains this item
        let current: HTMLElement | null = item
        
        while (current && current !== this.categoriesContainer)
        {
            if (current.classList.contains('faq_item_wrapper'))
            {
                return current
            }
            current = current.parentElement
        }

        return null
    }

    private findItemCategory(item: HTMLElement): string | null
    {
        // Strategy: Find the category title or category wrap that contains this item
        let current: HTMLElement | null = item
        
        // Walk up to find category wrap
        while (current && current !== this.categoriesContainer)
        {
            if (current.classList.contains('category_wrap'))
            {
                // Found the category wrap, now find the associated category title
                let sibling = current.previousElementSibling
                while (sibling)
                {
                    if (sibling instanceof HTMLElement && 
                        (sibling.classList.contains('faq_cat_title') || 
                         sibling.getAttribute('data-ref')?.includes('cat-title')))
                    {
                        const titleText = this.getTextContent(sibling).trim()
                        return titleText || null
                    }
                    sibling = sibling.previousElementSibling
                }
                
                // If no previous sibling title, check for title within the wrap
                const titleInWrap = current.querySelector('.faq_cat_title, [class*="cat_title"], [data-ref*="cat-title"]')
                if (titleInWrap instanceof HTMLElement)
                {
                    const titleText = this.getTextContent(titleInWrap).trim()
                    return titleText || null
                }
                
                // Fallback: use wrap's text content (first line or heading)
                const wrapText = this.getTextContent(current).trim()
                const firstLine = wrapText.split('\n')[0] || wrapText.split('.')[0] || wrapText
                return firstLine.trim() || null
            }
            current = current.parentElement
        }
        
        // Method 2: Check if item is right after a category title
        current = item
        let prevSibling = item.previousElementSibling
        while (prevSibling)
        {
            if (prevSibling instanceof HTMLElement && 
                (prevSibling.classList.contains('faq_cat_title') || 
                 prevSibling.getAttribute('data-ref')?.includes('cat-title')))
            {
                const titleText = this.getTextContent(prevSibling).trim()
                return titleText || null
            }
            prevSibling = prevSibling.previousElementSibling
        }

        return null
    }

    private filterCategoryWraps(visibleItems: HTMLElement[])
    {
        if (!this.categoriesContainer)
        {
            return
        }

        // Find all .category_wrap elements
        const categoryWraps = this.categoriesContainer.querySelectorAll('.category_wrap')

        // Track which wraps should be shown
        const wrapVisibilityMap = new Map<HTMLElement, boolean>()

        categoryWraps.forEach((wrap) =>
        {
            if (wrap instanceof HTMLElement)
            {
                // Check if this category wrap contains any visible items
                const hasVisibleItems = visibleItems.some(item => wrap.contains(item))
                
                // Also check for any visible .faq_item_wrapper elements within this wrap
                const itemWrappersInWrap = wrap.querySelectorAll('.faq_item_wrapper')
                let hasVisibleItemsInWrap = false
                
                if (itemWrappersInWrap.length > 0)
                {
                    itemWrappersInWrap.forEach((wrapper) =>
                    {
                        if (wrapper instanceof HTMLElement && wrapper.style.display !== 'none')
                        {
                            hasVisibleItemsInWrap = true
                        }
                    })
                }
                else
                {
                    // Fallback: check for items directly if no wrappers found
                    const itemsInWrap = wrap.querySelectorAll('article, [class*="item"], [class*="faq"], [class*="question"], [class*="answer"]')
                    if (itemsInWrap.length === 0)
                    {
                        // Fallback: check direct children
                        Array.from(wrap.children).forEach((child) =>
                        {
                            if (child instanceof HTMLElement && child.style.display !== 'none')
                            {
                                hasVisibleItemsInWrap = true
                            }
                        })
                    }
                    else
                    {
                        itemsInWrap.forEach((item) =>
                        {
                            if (item instanceof HTMLElement && item.style.display !== 'none')
                            {
                                hasVisibleItemsInWrap = true
                            }
                        })
                    }
                }

                const shouldShow = hasVisibleItems || hasVisibleItemsInWrap
                wrapVisibilityMap.set(wrap, shouldShow)

                wrap.style.display = shouldShow ? '' : 'none'
            }
        })

        // Now handle category titles
        const categoryTitles = this.categoriesContainer.querySelectorAll('.faq_cat_title, [class*="cat_title"], [data-ref*="cat-title"]')

        categoryTitles.forEach((title) =>
        {
            if (title instanceof HTMLElement)
            {
                // Find the corresponding category wrap for this title
                let correspondingWrap: HTMLElement | null = null
                
                // Method 1: Check next sibling
                let sibling = title.nextElementSibling
                while (sibling)
                {
                    if (sibling instanceof HTMLElement && sibling.classList.contains('category_wrap'))
                    {
                        correspondingWrap = sibling
                        break
                    }
                    sibling = sibling.nextElementSibling
                }
                
                // Method 2: Check if parent is a category wrap
                if (!correspondingWrap)
                {
                    let parent = title.parentElement
                    while (parent && parent !== this.categoriesContainer)
                    {
                        if (parent.classList.contains('category_wrap'))
                        {
                            correspondingWrap = parent
                            break
                        }
                        parent = parent.parentElement
                    }
                }
                
                // Method 3: Match by text content
                if (!correspondingWrap)
                {
                    const titleText = this.getTextContent(title).toLowerCase()
                    categoryWraps.forEach((wrap) =>
                    {
                        if (wrap instanceof HTMLElement)
                        {
                            const wrapText = this.getTextContent(wrap).toLowerCase()
                            if (wrapText.includes(titleText) || titleText.includes(wrapText))
                            {
                                correspondingWrap = wrap
                            }
                        }
                    })
                }

                // Determine if title should be shown based on corresponding wrap visibility
                let shouldShowTitle = false
                if (correspondingWrap)
                {
                    shouldShowTitle = wrapVisibilityMap.get(correspondingWrap) ?? false
                }
                else
                {
                    // If we can't find a corresponding wrap, check if title's parent section has visible items
                    let parent = title.parentElement
                    while (parent && parent !== this.categoriesContainer)
                    {
                        const hasVisible = visibleItems.some(item => parent!.contains(item))
                        if (hasVisible)
                        {
                            shouldShowTitle = true
                            break
                        }
                        parent = parent.parentElement
                    }
                }

                title.style.display = shouldShowTitle ? '' : 'none'
            }
        })
    }

    private filterCategories(visibleCategoryTitles: Set<string>)
    {
        if (!this.jumpMenu)
        {
            return
        }

        // Find all category items in jump menu
        const categoryItems = this.jumpMenu.querySelectorAll('a, button, [class*="category"], [class*="nav"], [class*="item"]')
        
        if (categoryItems.length === 0)
        {
            // Fallback: treat direct children as category items
            Array.from(this.jumpMenu.children).forEach((child) =>
            {
                if (child instanceof HTMLElement)
                {
                    const childText = this.getTextContent(child).toLowerCase().trim()
                    const hasVisibleContent = Array.from(visibleCategoryTitles).some(catTitle => 
                        catTitle.includes(childText) || childText.includes(catTitle) || catTitle === childText
                    )
                    child.style.display = hasVisibleContent ? '' : 'none'
                }
            })
            return
        }

        categoryItems.forEach((item) =>
        {
            if (item instanceof HTMLElement)
            {
                const itemText = this.getTextContent(item).toLowerCase().trim()
                const hasVisibleContent = Array.from(visibleCategoryTitles).some(catTitle => {
                    const normalizedCatTitle = catTitle.toLowerCase().trim()
                    return normalizedCatTitle.includes(itemText) || 
                           itemText.includes(normalizedCatTitle) || 
                           normalizedCatTitle === itemText
                })
                item.style.display = hasVisibleContent ? '' : 'none'
            }
        })
    }

    private hideAllCategories()
    {
        if (!this.jumpMenu)
        {
            return
        }

        const categoryItems = this.jumpMenu.querySelectorAll('a, button, [class*="category"], [class*="nav"], [class*="item"]')
        categoryItems.forEach((item) =>
        {
            if (item instanceof HTMLElement)
            {
                item.style.display = 'none'
            }
        })

        // Also hide direct children if no specific items found
        if (categoryItems.length === 0)
        {
            Array.from(this.jumpMenu.children).forEach((child) =>
            {
                if (child instanceof HTMLElement)
                {
                    child.style.display = 'none'
                }
            })
        }
    }

    private showAllCategories()
    {
        if (!this.jumpMenu)
        {
            return
        }

        const categoryItems = this.jumpMenu.querySelectorAll('a, button, [class*="category"], [class*="nav"]')
        categoryItems.forEach((item) =>
        {
            if (item instanceof HTMLElement)
            {
                item.style.display = ''
            }
        })

        // Also show direct children if no specific items found
        if (categoryItems.length === 0)
        {
            Array.from(this.jumpMenu.children).forEach((child) =>
            {
                if (child instanceof HTMLElement)
                {
                    child.style.display = ''
                }
            })
        }
    }

    private resetFilter()
    {
        if (!this.categoriesContainer)
        {
            return
        }

        // Show all items and their wrappers
        const allItems = this.categoriesContainer.querySelectorAll('article, [class*="item"], [class*="faq"], [class*="question"], [class*="answer"]')
        
        if (allItems.length > 0)
        {
            allItems.forEach((item) =>
            {
                if (item instanceof HTMLElement)
                {
                    const wrapper = this.findItemWrapper(item)
                    if (wrapper)
                    {
                        wrapper.style.display = ''
                    }
                    else
                    {
                        item.style.display = ''
                    }
                }
            })
        }
        else
        {
            Array.from(this.categoriesContainer.children).forEach((child) =>
            {
                if (child instanceof HTMLElement)
                {
                    child.style.display = ''
                }
            })
        }

        // Also show all .faq_item_wrapper elements directly
        const allWrappers = this.categoriesContainer.querySelectorAll('.faq_item_wrapper')
        allWrappers.forEach((wrapper) =>
        {
            if (wrapper instanceof HTMLElement)
            {
                wrapper.style.display = ''
            }
        })

        // Show all category wraps
        const categoryWraps = this.categoriesContainer.querySelectorAll('.category_wrap')
        categoryWraps.forEach((wrap) =>
        {
            if (wrap instanceof HTMLElement)
            {
                wrap.style.display = ''
            }
        })

        // Show all category titles
        const categoryTitles = this.categoriesContainer.querySelectorAll('.faq_cat_title, [class*="cat_title"], [data-ref*="cat-title"]')
        categoryTitles.forEach((title) =>
        {
            if (title instanceof HTMLElement)
            {
                title.style.display = ''
            }
        })

        // Show all categories (if jump menu exists)
        if (this.jumpMenu)
        {
            this.showAllCategories()
        }
    }

    private createClearButton()
    {
        if (!this.inputElement)
        {
            console.error('[FaqFilter] Cannot create clear button - inputElement is null')
            return
        }
        
        if (this.clearButton)
        {
            return
        }

        // Always ensure search icon is removed before creating clear button
        this.removeSearchIcon()

        // Create SVG X icon
        const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
        svg.setAttribute('xmlns', 'http://www.w3.org/2000/svg')
        svg.setAttribute('width', '10')
        svg.setAttribute('height', '10')
        svg.setAttribute('fill', 'none')
        svg.style.cursor = 'pointer'
        svg.style.pointerEvents = 'auto'
        svg.style.zIndex = '10'
        svg.style.display = 'none' // Hide until positioned
        svg.setAttribute('class', 'faq-filter-clear-button')

        const path = document.createElementNS('http://www.w3.org/2000/svg', 'path')
        path.setAttribute('fill', '#B05A36')
        path.setAttribute('d', 'm9.797 1.273-3.75 3.75 3.719 3.72a.684.684 0 0 1 0 1.03.684.684 0 0 1-1.032 0l-3.75-3.718-3.718 3.718a.684.684 0 0 1-1.032 0c-.312-.28-.312-.75 0-1.062l3.72-3.719-3.72-3.719c-.312-.28-.312-.75 0-1.062.282-.281.75-.281 1.063 0l3.719 3.75L8.734.242c.282-.312.75-.312 1.063 0a.736.736 0 0 1 0 1.031Z')

        svg.appendChild(path)

        // Add padding to input to make room for the button
        const inputComputedStyle = window.getComputedStyle(this.inputElement)
        const currentPaddingRight = inputComputedStyle.paddingRight
        
        // Store original padding to restore later
        if (!this.inputElement.dataset.originalPaddingRight)
        {
            this.inputElement.dataset.originalPaddingRight = currentPaddingRight || '0'
        }
        
        // Set padding to accommodate the clear button
        const buttonWidth = 10
        const buttonMargin = 12 // Padding from right edge inside input
        const totalPadding = buttonWidth + buttonMargin
        this.inputElement.style.paddingRight = `${totalPadding}px`
        
        // Append to input wrapper and position relative to input's right edge
        const inputWrapper = this.inputElement.parentElement
        if (inputWrapper)
        {
            // Ensure wrapper has relative positioning
            const wrapperStyle = window.getComputedStyle(inputWrapper)
            if (wrapperStyle.position === 'static')
            {
                inputWrapper.style.position = 'relative'
            }
            
            // Calculate position: icon should be inside input's right edge
            const inputRect = this.inputElement.getBoundingClientRect()
            const wrapperRect = inputWrapper.getBoundingClientRect()
            const inputBorderRight = parseFloat(inputComputedStyle.borderRightWidth) || 0
            
            // Distance from wrapper's left edge to input's right edge
            const inputRightEdge = inputRect.right - wrapperRect.left
            
            // Position icon: input right edge - border - margin - icon width
            const iconLeft = inputRightEdge - inputBorderRight - buttonMargin - buttonWidth
            
            // Calculate vertical center relative to input field
            const inputTop = inputRect.top - wrapperRect.top
            const inputHeight = inputRect.height
            const iconHeight = buttonWidth
            const iconTop = inputTop + (inputHeight / 2) - (iconHeight / 2)
            
            // Position relative to wrapper
            svg.style.position = 'absolute'
            svg.style.left = `${iconLeft}px`
            svg.style.right = 'auto'
            svg.style.top = `${iconTop}px`
            svg.style.transform = 'none'
            svg.style.display = 'block' // Show after positioning
            
            inputWrapper.appendChild(svg)
        }
        else
        {
            // Fallback: ensure input is relatively positioned and append to input's parent
            if (inputComputedStyle.position === 'static')
            {
                this.inputElement.style.position = 'relative'
            }
            svg.style.position = 'absolute'
            svg.style.right = `${buttonMargin}px`
            svg.style.display = 'block'
            
            const inputParent = this.inputElement.parentNode
            if (inputParent)
            {
                inputParent.appendChild(svg)
            }
        }

        this.clearButton = svg
        svg.addEventListener('click', this.handleClear)
    }

    private removeClearButton()
    {
        if (this.clearButton && this.clearButton.parentElement)
        {
            this.clearButton.removeEventListener('click', this.handleClear)
            this.clearButton.parentElement.removeChild(this.clearButton)
            this.clearButton = null
            
            // Reset input padding to original value
            if (this.inputElement && this.inputElement.dataset.originalPaddingRight)
            {
                const originalPadding = this.inputElement.dataset.originalPaddingRight
                if (originalPadding === '0' || originalPadding === '')
                {
                    this.inputElement.style.paddingRight = ''
                }
                else
                {
                    this.inputElement.style.paddingRight = originalPadding
                }
                delete this.inputElement.dataset.originalPaddingRight
            }
        }
    }

    private createSearchIcon()
    {
        if (!this.inputElement)
        {
            return
        }

        // Ensure clear button is removed before creating search icon
        if (this.clearButton)
        {
            this.removeClearButton()
        }

        if (this.searchIcon)
        {
            return
        }

        // Create SVG magnifying glass icon
        const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
        svg.setAttribute('xmlns', 'http://www.w3.org/2000/svg')
        svg.setAttribute('width', '16')
        svg.setAttribute('height', '17')
        svg.setAttribute('viewBox', '0 0 16 17')
        svg.setAttribute('fill', 'none')
        svg.style.cursor = 'default'
        svg.style.pointerEvents = 'none'
        svg.style.zIndex = '5'
        svg.style.display = 'none' // Hide until positioned
        svg.setAttribute('class', 'faq-filter-search-icon')

        const path = document.createElementNS('http://www.w3.org/2000/svg', 'path')
        path.setAttribute('fill', '#2a2b2f')
        path.setAttribute('d', 'M11.5 6.5c0-1.781-.969-3.406-2.5-4.312a4.94 4.94 0 0 0-5 0A4.96 4.96 0 0 0 1.5 6.5c0 1.813.938 3.438 2.5 4.344a4.94 4.94 0 0 0 5 0c1.531-.906 2.5-2.531 2.5-4.344m-.969 5.125A6.55 6.55 0 0 1 6.5 13 6.495 6.495 0 0 1 0 6.5C0 2.938 2.906 0 6.5 0 10.063 0 13 2.938 13 6.5a6.6 6.6 0 0 1-1.406 4.063l4.187 4.156c.281.312.281.781 0 1.062-.312.313-.781.313-1.062 0z')

        svg.appendChild(path)

        // Add padding to input to make room for the icon
        const inputComputedStyle = window.getComputedStyle(this.inputElement)
        const currentPaddingRight = inputComputedStyle.paddingRight
        
        // Store original padding if not already stored
        if (!this.inputElement.dataset.originalPaddingRight)
        {
            this.inputElement.dataset.originalPaddingRight = currentPaddingRight || '0'
        }
        
        // Set padding to accommodate the icon
        const iconWidth = 16
        const iconMargin = 12 // Padding from right edge inside input
        const totalPadding = iconWidth + iconMargin
        this.inputElement.style.paddingRight = `${totalPadding}px`
        
        // Append to input wrapper and position relative to input's right edge
        const inputWrapper = this.inputElement.parentElement
        if (inputWrapper)
        {
            // Ensure wrapper has relative positioning
            const wrapperStyle = window.getComputedStyle(inputWrapper)
            if (wrapperStyle.position === 'static')
            {
                inputWrapper.style.position = 'relative'
            }
            
            // Calculate position: icon should be inside input's right edge
            const inputRect = this.inputElement.getBoundingClientRect()
            const wrapperRect = inputWrapper.getBoundingClientRect()
            const inputBorderRight = parseFloat(inputComputedStyle.borderRightWidth) || 0
            
            // Distance from wrapper's left edge to input's right edge
            const inputRightEdge = inputRect.right - wrapperRect.left
            
            // Position icon: input right edge - border - margin - icon width
            const iconLeft = inputRightEdge - inputBorderRight - iconMargin - iconWidth
            
            // Calculate vertical center relative to input field
            const inputTop = inputRect.top - wrapperRect.top
            const inputHeight = inputRect.height
            const iconHeight = 17 // Search icon height
            const iconTop = inputTop + (inputHeight / 2) - (iconHeight / 2)
            
            // Position relative to wrapper
            svg.style.position = 'absolute'
            svg.style.left = `${iconLeft}px`
            svg.style.right = 'auto'
            svg.style.top = `${iconTop}px`
            svg.style.transform = 'none'
            svg.style.display = 'block' // Show after positioning
            
            inputWrapper.appendChild(svg)
        }
        else
        {
            // Fallback: ensure input is relatively positioned and append to input's parent
            if (inputComputedStyle.position === 'static')
            {
                this.inputElement.style.position = 'relative'
            }
            svg.style.position = 'absolute'
            svg.style.right = `${iconMargin}px`
            svg.style.display = 'block'
            
            const inputParent = this.inputElement.parentNode
            if (inputParent)
            {
                inputParent.appendChild(svg)
            }
        }

        this.searchIcon = svg
    }

    private removeSearchIcon()
    {
        // Always try to remove by reference first
        if (this.searchIcon)
        {
            if (this.searchIcon.parentElement)
            {
                this.searchIcon.parentElement.removeChild(this.searchIcon)
            }
            this.searchIcon = null
        }
        
        // Always also check DOM directly to ensure it's gone (defensive cleanup)
        const inputWrapper = this.inputElement?.parentElement
        if (inputWrapper)
        {
            const searchIconByClass = inputWrapper.querySelector('.faq-filter-search-icon')
            if (searchIconByClass)
            {
                searchIconByClass.remove()
            }
        }
    }

    private flashInputRed()
    {
        if (!this.inputElement)
        {
            return
        }

        // Store original colors if not already stored
        const computedStyle = window.getComputedStyle(this.inputElement)
        if (!this.inputElement.dataset.originalBorderColor)
        {
            this.inputElement.dataset.originalBorderColor = computedStyle.borderColor || ''
        }
        if (!this.inputElement.dataset.originalColor)
        {
            this.inputElement.dataset.originalColor = computedStyle.color || ''
        }

        // Flash red by temporarily changing border and text color
        this.inputElement.style.borderColor = '#ff0000'
        this.inputElement.style.color = '#ff0000'
        this.inputElement.style.transition = 'border-color 0.3s ease, color 0.3s ease'

        // Return to original colors after animation
        setTimeout(() => {
            if (this.inputElement)
            {
                const originalBorderColor = this.inputElement.dataset.originalBorderColor
                const originalColor = this.inputElement.dataset.originalColor
                
                if (!originalBorderColor || originalBorderColor === '')
                {
                    this.inputElement.style.borderColor = ''
                }
                else
                {
                    this.inputElement.style.borderColor = originalBorderColor
                }
                
                if (!originalColor || originalColor === '')
                {
                    this.inputElement.style.color = ''
                }
                else
                {
                    this.inputElement.style.color = originalColor
                }
                
                // Remove transition after animation completes
                setTimeout(() => {
                    if (this.inputElement)
                    {
                        this.inputElement.style.transition = ''
                    }
                }, 600)
            }
        }, 600)
    }

    private handleClear = (event: Event) =>
    {
        event.preventDefault()
        event.stopPropagation()

        if (this.inputElement)
        {
            this.inputElement.value = ''
            this.inputElement.dispatchEvent(new Event('input', { bubbles: true }))
        }

        this.resetFilter()
        this.removeClearButton()
    }

    public destroy(): void
    {
        if (this.searchTimeout)
        {
            clearTimeout(this.searchTimeout)
            this.searchTimeout = null
        }

        if (this.inputElement && this.boundSearchHandler)
        {
            this.inputElement.removeEventListener('input', this.boundSearchHandler)
            this.inputElement.removeEventListener('keyup', this.boundSearchHandler)
            this.boundSearchHandler = null
        }

        if (this.clearButton)
        {
            this.clearButton.removeEventListener('click', this.handleClear)
        }

        this.removeClearButton()
        this.removeSearchIcon()
        this.originalDisplayStates.clear()

        super.destroy()
    }
}
