// @ts-nocheck
import LucidModule from './LucidModule'
import type { RefRequirement, OptionDefinition } from './LucidModule'

export default class ArticleContent extends LucidModule
{
    private h2s: Element[] = []
    private blogContentItems: HTMLElement[] = []
    private activeIndex: number = 0
    private scrollDirection: number = 1
    private lastScrollY: number = 0
    private observer: IntersectionObserver | null = null
    private isScrolling: boolean = false
    private scrollTimeout: number | null = null

    constructor(element: HTMLElement, options: object)
    {
        super(element, options)
    }

    // Define what refs this module requires
    protected get requiredRefs(): RefRequirement[]
    {
        return [
            { name: 'article', type: 'div' },
            { name: 'content', type: 'div' },
            { name: 'share', type: 'a', multiple: true, required: false },
            { name: 'copy', type: 'a', required: false },
        ]
    }

    // Define what options this module accepts
    protected get optionDefinitions(): OptionDefinition[]
    {
        return []
    }

    protected init(): void
    {
        this.buildTableOfContents()
        this.trackScrollDirection()
        this.setupScrollTracking()
        this.setupSocialShare()
        this.setupCopyLink()
    }

    private trackScrollDirection(): void
    {
        window.addEventListener('scroll', () =>
        {
            const currentScrollY = window.scrollY
            this.scrollDirection = currentScrollY > this.lastScrollY ? 1 : -1
            this.lastScrollY = currentScrollY
        })
    }

    private buildTableOfContents(): void
    {
        // Get all h2 and h3 headings from the article
        const headings = this.refs.article.querySelectorAll('h2')

        if (headings.length === 0)
        {
            // Hide the entire "In this article" section (title + TOC content)
            this.refs.content.parentElement.style.display = 'none'

            return
        }

        // Clear existing content and reset items array
        this.refs.content.innerHTML = ''
        this.blogContentItems = []
        this.h2s = []

        // Process each heading
        headings.forEach((heading, index) =>
        {
            // Store heading reference FIRST
            this.h2s.push(heading)

            const content = heading.textContent
            if (!content) return

            const lower = content.toLowerCase()
            const id = lower
                .trim()
                .replace(/\s+/g, '-')
                .replace(/[^a-z0-9-]/g, '')

            // Add id and data attribute to heading for tracking
            heading.id = id
            heading.setAttribute('data-toc-index', index.toString())

            // Add scroll margin to prevent content from being hidden behind fixed navigation
            if (heading instanceof HTMLElement)
            {
                heading.style.scrollMarginTop = '120px'
            }

            // Create table of contents item BEFORE modifying heading innerHTML
            const tocItem = document.createElement('a')
            tocItem.href = `#${id}`
            tocItem.textContent = content
            tocItem.classList.add('article_info-content-item')

            // Add click handler to scroll with offset
            tocItem.addEventListener('click', (e) =>
            {
                e.preventDefault()
                e.stopPropagation()

                // console.log('TOC item clicked:', id)

                const targetHeading = document.getElementById(id)
                if (targetHeading)
                {
                    // console.log('Target found, scrolling...')

                    // Set scrolling flag to prevent observer from changing active item
                    this.isScrolling = true

                    // Immediately set the clicked item as active
                    this.makeActive(index)

                    // Scroll to element with block: 'start' and offset handled by scroll-margin-top
                    targetHeading.scrollIntoView({
                        behavior: 'smooth',
                        block: 'start',
                    })

                    // Clear any existing timeout
                    if (this.scrollTimeout !== null)
                    {
                        clearTimeout(this.scrollTimeout)
                    }

                    // Re-enable observer after scrolling completes
                    this.scrollTimeout = window.setTimeout(() =>
                    {
                        this.isScrolling = false
                        this.scrollTimeout = null
                    }, 1000)

                    // Update URL hash
                    setTimeout(() =>
                    {
                        history.pushState(null, '', `#${id}`)
                    }, 100)
                }
                else
                {
                    // console.log('Target heading not found:', id)
                }
            })

            this.refs.content.appendChild(tocItem)
            this.blogContentItems.push(tocItem)

            // Now wrap heading content with anchor link and icon
            heading.innerHTML = `
                <a href="#${id}">
                    ${content}
                    <span>
                        <svg width="100%" height="100%" viewBox="0 0 28 29" fill="none" xmlns="http://www.w3.org/2000/svg">
                        <g clip-path="url(#clip0_8058_122669)">
                        <path d="M13.7803 19.3587L11.8891 21.2346C11.3136 21.8026 10.5375 22.1212 9.72882 22.1212C8.92017 22.1212 8.14406 21.8026 7.56856 21.2346C7.28799 20.9546 7.0654 20.6221 6.91352 20.256C6.76165 19.89 6.68347 19.4975 6.68347 19.1012C6.68347 18.7049 6.76165 18.3124 6.91352 17.9464C7.0654 17.5803 7.28799 17.2478 7.56856 16.9678L11.1741 13.393C11.7496 12.8249 12.5257 12.5064 13.3344 12.5064C14.143 12.5064 14.9192 12.8249 15.4947 13.393C15.8609 13.7569 16.1259 14.21 16.2634 14.7076C16.3391 14.6452 16.4086 14.5757 16.471 14.5001L17.4627 13.516C17.2406 13.0539 16.9416 12.6328 16.5786 12.2706C15.715 11.4162 14.5492 10.9369 13.3344 10.9369C12.1195 10.9369 10.9537 11.4162 10.0901 12.2706L6.47689 15.8762C6.05129 16.2985 5.7135 16.8009 5.48298 17.3544C5.25247 17.9079 5.13379 18.5016 5.13379 19.1012C5.13379 19.7008 5.25247 20.2944 5.48298 20.848C5.7135 21.4015 6.05129 21.9039 6.47689 22.3262C7.34048 23.1807 8.50628 23.6599 9.72114 23.6599C10.936 23.6599 12.1018 23.1807 12.9654 22.3262L15.7714 19.5432H15.387C14.8457 19.5527 14.3054 19.4907 13.7803 19.3587Z" fill="#C07858"/>
                        <path d="M22.2445 6.67386C21.3809 5.81941 20.2151 5.34015 19.0003 5.34015C17.7854 5.34015 16.6196 5.81941 15.756 6.67386L12.95 9.45683H13.3267C13.872 9.4567 14.4149 9.52909 14.9411 9.67209L16.8323 7.79627C17.4078 7.22819 18.1839 6.90967 18.9926 6.90967C19.8012 6.90967 20.5773 7.22819 21.1528 7.79627C21.4334 8.0762 21.656 8.40872 21.8079 8.7748C21.9598 9.14087 22.0379 9.5333 22.0379 9.92963C22.0379 10.326 21.9598 10.7184 21.8079 11.0845C21.656 11.4505 21.4334 11.7831 21.1528 12.063L17.5473 15.6378C16.9718 16.2059 16.1957 16.5244 15.387 16.5244C14.5784 16.5244 13.8022 16.2059 13.2267 15.6378C12.8605 15.2739 12.5955 14.8208 12.458 14.3232C12.381 14.3755 12.309 14.4347 12.2427 14.5L11.251 15.4841C11.4732 15.9462 11.7721 16.3673 12.1351 16.7295C12.9987 17.5839 14.1645 18.0632 15.3793 18.0632C16.5942 18.0632 17.76 17.5839 18.6236 16.7295L22.2291 13.1547C22.6538 12.7318 22.9908 12.2292 23.2207 11.6758C23.4507 11.1223 23.569 10.5289 23.569 9.92963C23.569 9.33033 23.4507 8.73693 23.2207 8.18349C22.9908 7.63005 22.6538 7.12747 22.2291 6.70461L22.2445 6.67386Z" fill="#C07858"/>
                        </g>
                        <defs>
                        <clipPath id="clip0_8058_122669">
                        <rect width="27.676" height="27.676" fill="white" transform="translate(0.25 0.661987)"/>
                        </clipPath>
                        </defs>
                        </svg>
                    </span>
                </a>`

            heading.addEventListener('click', (e) =>
            {
                const link = `${window.location.origin}${window.location.pathname}#${id}`
                navigator.clipboard.writeText(link)

                heading.classList.add('copied')

                setTimeout(() => heading.classList.remove('copied'), 1500)
            })
        })

        // Initialize the first item as active
        if (this.blogContentItems.length > 0)
        {
            this.makeActive(0)
        }

        if (window.location.hash)
        {
            const targetId = window.location.hash.substring(1)
            const targetHeading = document.getElementById(targetId)
            if (targetHeading)
            {
                setTimeout(() =>
                {
                    targetHeading.scrollIntoView({ behavior: 'smooth', block: 'start' })
                }, 100)
            }
        }
    }

    private setupScrollTracking(): void
    {
        // Re-query headings after innerHTML modifications
        const headings = this.refs.article.querySelectorAll('h2[data-toc-index]')

        if (headings.length === 0) return

        this.observer = new IntersectionObserver(
            (entries) =>
            {
                // Skip observer updates if user clicked on a TOC item
                if (this.isScrolling) return

                entries.forEach((entry) =>
                {
                    // Get index from data attribute
                    if (!(entry.target instanceof HTMLElement)) return

                    const dataIndex = entry.target.getAttribute('data-toc-index')
                    if (dataIndex === null) return

                    const index = parseInt(dataIndex, 10)
                    if (isNaN(index)) return

                    if (entry.isIntersecting)
                    {
                        // Element is entering the viewport
                        this.activeIndex = index
                        this.makeActive(index)
                    }
                    else
                    {
                        if (this.scrollDirection === -1 && index === this.activeIndex)
                        {
                            if (index > 0)
                            {
                                this.activeIndex = index - 1
                                this.makeActive(this.activeIndex)
                            }
                        }
                    }
                })
            },
            {
                root: null,
                // Adjust for fixed navigation (120px) at top, and keep 25% margin at bottom
                rootMargin: '-120px 0px -25% 0px',
                threshold: [0, 0.25], // Multiple thresholds for better tracking
            }
        )

        headings.forEach((heading) => this.observer!.observe(heading))
    }

    private makeActive(item: number | Element): void
    {
        const index = typeof item === 'number' ? item : this.h2s.indexOf(item)

        if (index === -1) return

        this.activeIndex = index

        const asideItems = this.refs.content.querySelectorAll('.article_info-content-item')
        const currentAsideItem = asideItems[index] as HTMLElement | null

        if (!currentAsideItem) return

        const top = currentAsideItem.getBoundingClientRect().top - this.refs.content.getBoundingClientRect().top
        const height = currentAsideItem.offsetHeight

        this.refs.content.style.setProperty('--top', top + 'px')
        this.refs.content.style.setProperty('--height', height + 'px')

        asideItems.forEach((item) => item.classList.remove('active'))
        currentAsideItem.classList.add('active')
    }

    private setupSocialShare(): void
    {
        // Check if share refs exist
        if (!this.refs.share || this.refs.share.length === 0) return

        const shareURLs = {
            facebook: 'https://www.facebook.com/sharer/sharer.php?u=',
            x: 'https://twitter.com/share?url=',
            linkedin: 'https://www.linkedin.com/sharing/share-offsite/?url=',
        }

        const link = window.location.href

        // Process each share button
        this.refs.share.forEach((btn) =>
        {
            const platform = btn.getAttribute('data-social')
            if (platform && shareURLs[platform])
            {
                btn.setAttribute('target', '_blank')
                btn.setAttribute('href', `${shareURLs[platform]}${encodeURIComponent(link)}`)
            }
        })
    }

    private setupCopyLink(): void
    {
        // Check if copy ref exists
        if (!this.refs.copy) return

        this.refs.copy.addEventListener('click', (e) =>
        {
            e.preventDefault()

            const link = window.location.href

            navigator.clipboard.writeText(link)
        })
    }
}
