import LucidModule from './LucidModule'
import type { RefRequirement } from './LucidModule'

interface BlogPost
{
    id: string
    name: string
    slug: string
    title: string
    categories: string[]
    thumbnail?: any
    excerpt?: string
    publishedDate?: string
}

interface BlogCategory
{
    id: string
    name: string
    slug: string
}

interface APIResponse
{
    success: boolean
    collection: string
    items: any[]
    pagination: {
        offset: number
        limit: number
        total: number
        hasMore: boolean
    }
    cached?: boolean
}

export default class AllArticles extends LucidModule
{
    private allBlogPosts: BlogPost[] = []
    private filteredBlogPosts: BlogPost[] = []
    private categories: Map<string, BlogCategory> = new Map()
    private displayedCount: number = 0
    private readonly initialLoad: number = 9
    private readonly loadMoreCount: number = 6
    private loadMoreButton: HTMLElement | null = null
    private allCategoryButton: HTMLElement | null = null
    private activeCategory: string | null = null

    constructor(element: HTMLElement, options: object)
    {
        super(element, options)
    }

    protected get requiredRefs(): RefRequirement[]
    {
        return [
            { name: 'item', type: 'div', multiple: true, required: true },
            { name: 'buttonParent', type: 'div', multiple: false, required: true },
            { name: 'grid', type: 'div', multiple: false, required: true },
            { name: 'categoriesWrapper', type: 'div', multiple: false, required: true },
            { name: 'category', type: 'div', multiple: true, required: true },
        ]
    }

    /**
     * Initializes the module by finding elements and binding events.
     */
    protected init()
    {
        // Clear any existing items
        const grid = this.refs.grid as HTMLElement
        if (grid)
        {
            grid.innerHTML = ''
        }

        // Inject "All" category button at the beginning
        this.injectAllCategoryButton()

        // Set up category filter buttons
        const categoryButtons = this.refs.category as HTMLElement[]
        if (categoryButtons)
        {
            categoryButtons.forEach((button, index) =>
            {
                // Clone to strip Webflow's native event listeners
                const clone = button.cloneNode(true) as HTMLElement
                button.parentNode?.replaceChild(clone, button)
                categoryButtons[index] = clone

                clone.classList.remove('active', 'w--current')
                clone.addEventListener('click', (e) =>
                {
                    e.preventDefault()
                    const categoryId = clone.dataset.category
                    this.filterByCategory(categoryId || null)
                })
            })

            // Update refs to point to cloned elements
            ;(this.refs as any).category = categoryButtons
        }

        // Find the load more button inside buttonParent
        const buttonParent = this.refs.buttonParent as HTMLElement
        this.loadMoreButton = buttonParent?.querySelector('button, a, [role="button"]') as HTMLElement

        if (this.loadMoreButton)
        {
            this.loadMoreButton.addEventListener('click', (e) =>
            {
                e.preventDefault()
                this.loadMoreArticles()
            })
        }

        // Fetch data and render initial articles
        this.fetchAndRenderArticles()
    }

    /**
     * Inject "All" category button at the beginning of categoriesWrapper
     */
    private injectAllCategoryButton(): void
    {
        const categoriesWrapper = this.refs.categoriesWrapper as HTMLElement
        if (!categoriesWrapper) return

        // Create the "All" category button
        const allButton = document.createElement('div')
        allButton.setAttribute('data-category', 'all')
        allButton.setAttribute('role', 'listitem')
        allButton.className = 'tab-button w-dyn-item'
        this.allCategoryButton = allButton

        const buttonText = document.createElement('div')
        buttonText.textContent = 'All'
        allButton.appendChild(buttonText)

        // Add click event listener
        allButton.addEventListener('click', (e) =>
        {
            e.preventDefault()
            this.filterByCategory('all')
        })

        const descriptionText = document.createElement('div')
        descriptionText.className = 'custom-p u-text-s w-700 lh-150 flex-none'
        descriptionText.textContent = 'Filter by:'
        descriptionText.style.marginRight = '12px'
        descriptionText.style.marginTop = 'auto'
        descriptionText.style.marginBottom = 'auto'

        // Insert at the beginning of categoriesWrapper
        categoriesWrapper.insertBefore(allButton, categoriesWrapper.firstChild)
        categoriesWrapper.insertBefore(descriptionText, allButton)

        // Set "All" as active by default
        allButton.classList.add('active')
    }

    /**
     * Fetch all data and render initial articles
     */
    private async fetchAndRenderArticles(): Promise<void>
    {
        try
        {
            // Fetch categories and blog posts in parallel
            await Promise.all([this.fetchCategories(), this.fetchBlogPosts()])

            // Initialize filtered posts as all posts
            this.filteredBlogPosts = [...this.allBlogPosts]

            // Render initial 9 items
            this.renderArticles(this.initialLoad)

            // Hide load more button if we have fewer items than the initial load
            this.updateLoadMoreButton()
        }
        catch (error)
        {
            console.error('AllArticles: Error fetching data:', error)
        }
    }

    /**
     * Fetch all blog article categories from the API
     */
    private async fetchCategories(): Promise<void>
    {
        try
        {
            const response = await fetch(
                'https://lucid-function.webflow.io/lucid/api/CMS/collection?collection=blog-article-categories&all=true'
            )
            const data: APIResponse = await response.json()

            if (data.success && data.items)
            {
                data.items.forEach((category: BlogCategory) =>
                {
                    this.categories.set(category.id, category)
                })
            }
        }
        catch (error)
        {
            console.error('AllArticles: Error fetching categories:', error)
            throw error
        }
    }

    /**
     * Fetch all blog posts from the API
     */
    private async fetchBlogPosts(): Promise<void>
    {
        try
        {
            const response = await fetch(
                'https://lucid-function.webflow.io/lucid/api/CMS/collection?collection=blog-posts&all=true'
            )
            const data: APIResponse = await response.json()

            if (data.success && data.items)
            {
                this.allBlogPosts = data.items as BlogPost[]
            }
        }
        catch (error)
        {
            console.error('AllArticles: Error fetching blog posts:', error)
            throw error
        }
    }

    /**
     * Render a specific number of articles
     */
    private renderArticles(count: number): void
    {
        const startIndex = this.displayedCount
        const endIndex = Math.min(startIndex + count, this.filteredBlogPosts.length)

        for (let i = startIndex; i < endIndex; i++)
        {
            const post = this.filteredBlogPosts[i]
            const articleElement = this.createArticleElement(post)
            const grid = this.refs.grid as HTMLElement | undefined
            if (grid)
            {
                grid.appendChild(articleElement)
            }
        }

        this.displayedCount = endIndex
    }

    /**
     * Create an article element from the template
     */
    private createArticleElement(post: BlogPost): HTMLElement
    {
        // Create the article element from scratch
        const articleElement = document.createElement('div')
        articleElement.setAttribute('data-ref', 'item')
        articleElement.setAttribute('data-wf--journal-item--variant', 'base')
        articleElement.className = 'journal_item'

        // Build the HTML structure
        articleElement.innerHTML = `
            <div class="journal_image">
                <div data-wf--custom-image--variant="base" style="aspect-ratio: 416/328" class="custom-img">
                    <img src="${post.thumbnail?.url || ''}" loading="lazy" alt="${post.thumbnail?.alt || post.title || post.name}" class="img-cover">
                </div>
            </div>
            <div class="journal_info">
                <div data-ref="embed" class="articles_tags"></div>
                <h5 style="--max-w: 24ch;" class="custom-p u-text-l w-700 lh-130">${post.title || post.name}</h5>
            </div>
            <div class="journal_item-divider"></div>
            <a data-ref="slug" href="/article/${post.slug}" class="w-inline-block journal_link"></a>
        `

        // Find the category container and inject categories
        const categoryContainer = articleElement.querySelector('[data-ref="embed"]') as HTMLElement
        categoryContainer.style.opacity = '1';
        if (categoryContainer && post.categories && post.categories.length > 0)
        {
            post.categories.forEach((categoryId) =>
            {
                const category = this.categories.get(categoryId)
                if (category)
                {
                    const categoryTag = this.createCategoryTag(category.name)
                    categoryContainer.appendChild(categoryTag)
                }
            })
        }

        return articleElement
    }

    /**
     * Create a category tag element
     */
    private createCategoryTag(name: string): HTMLElement
    {
        const category = document.createElement('div')
        category.classList.add('category_tag')
        const categoryText = document.createElement('div')
        categoryText.classList.add('custom-p', 'lh-120')
        categoryText.textContent = name
        category.appendChild(categoryText)
        return category
    }

    /**
     * Load more articles when button is clicked
     */
    private loadMoreArticles(): void
    {
        this.renderArticles(this.loadMoreCount)
        this.updateLoadMoreButton()
    }

    /**
     * Update the load more button visibility
     */
    private updateLoadMoreButton(): void
    {
        const buttonParent = this.refs.buttonParent as HTMLElement

        if (this.displayedCount >= this.filteredBlogPosts.length)
        {
            // Hide button if all articles are displayed
            buttonParent.style.display = 'none'
        }
        else
        {
            // Show button if there are more articles
            buttonParent.style.display = 'flex'
        }
    }

    /**
     * Filter articles by category name
     */
    private filterByCategory(categoryName: string | null): void
    {
        this.activeCategory = categoryName

        // Filter posts based on category name
        if (categoryName === null || categoryName === '' || categoryName === 'all')
        {
            // Show all posts
            this.filteredBlogPosts = [...this.allBlogPosts]
        }
        else
        {
            // Filter by category name - check if the post has a category with this name
            this.filteredBlogPosts = this.allBlogPosts.filter((post) =>
            {
                // Check if post has categories and if any of them match the filter
                if (!post.categories || post.categories.length === 0) return false

                // Check if any of the post's category IDs map to a category with the matching name
                return post.categories.some((categoryId) =>
                {
                    const category = this.categories.get(categoryId)
                    return category && category.name === categoryName
                })
            })
        }

        // Clear grid and reset counter
        const grid = this.refs.grid as HTMLElement
        if (grid)
        {
            grid.innerHTML = ''
        }
        this.displayedCount = 0

        // Render initial items with filtered posts
        this.renderArticles(this.initialLoad)

        // Update load more button visibility
        this.updateLoadMoreButton()

        // Update active state on category buttons
        this.updateCategoryButtons()
    }

    /**
     * Update active state on category buttons
     */
    private updateCategoryButtons(): void
    {
        const categoriesWrapper = this.refs.categoriesWrapper as HTMLElement
        if (!categoriesWrapper) return

        const allButtons = Array.from(categoriesWrapper.querySelectorAll<HTMLElement>('[data-category]'))

        allButtons.forEach((button) =>
        {
            const categoryId = button.dataset.category

            if (
                (this.activeCategory === null && (categoryId === 'all' || categoryId === '')) ||
                categoryId === this.activeCategory
            )
            {
                button.classList.add('active')
            }
            else
            {
                button.classList.remove('active', 'w--current')
            }
        })
    }
}
