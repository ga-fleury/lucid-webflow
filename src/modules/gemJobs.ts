// @ts-nocheck
import LucidModule from './LucidModule'
// import type { RefRequirement, OptionDefinition } from './LucidModule'

export default class GemJobs extends LucidModule
{
    private accordions: Array<{
        toggle: HTMLElement
        infoSection: HTMLElement
        icon: HTMLElement | null
    }> = []

    constructor(element: HTMLElement, options: object)
    {
        super(element, options)
    }

    // protected get optionDefinitions(): OptionDefinition[]
    // {
    //     return []
    // }

    // protected get requiredRefs(): RefRequirement[]
    // {
    //     return []
    // }

    /**
     * Initializes the module by finding elements and binding events.
     */
    protected init()
    {
        this.fetchAndDisplayJobs()
    }

    async fetchAndDisplayJobs()
    {
        const url = 'https://api.gem.com/job_board/v0/function-health/job_posts/'
        try
        {
            const response = await fetch(url)
            if (!response.ok)
            {
                throw new Error('Network response was not ok')
            }


            const data = await response.json()
            if (!data || data.length === 0)
            {
                throw new Error('No jobs found.')
            }
            const organizedJobs = this.organizeJobsByDepartment(data)
            const htmlContent = this.generateHTMLContent(organizedJobs)

            this.element.innerHTML = htmlContent

            // Initialize accordions after HTML is inserted
            this.initializeAccordions()
        }
        catch (error)
        {
            console.error('Error fetching and displaying jobs:', error)

            const htmlContent = `
        <div data-options-start-open="false" data-module="accordion" class="faq_item_wrapper">
          <div data-ref="accordion-toggle" class="faq_title_wrapper">
            <div class="faq_title">No current openings</div>
          </div>
        </div>`

            this.element.innerHTML = htmlContent
        }
    }

    organizeJobsByDepartment(data)
    {
        const jobsByDepartment = {}

        data.forEach((job) =>
        {
            job.departments.forEach((department) =>
            {
                const deptName = department.name
                if (!jobsByDepartment[deptName])
                {
                    jobsByDepartment[deptName] = []
                }
                jobsByDepartment[deptName].push(job)
            })
        })

        return jobsByDepartment
    }

    generateHTMLContent(organizedJobs)
    {
        let htmlContent = ''

        if (Object.keys(organizedJobs).length === 0)
        {
            htmlContent = `
        <div data-options-start-open="true" class="faq_item_wrapper">
          <div data-ref="accordion-toggle" class="faq_title_wrapper">
            <div class="faq_title">No current openings</div>
          </div>
        </div>`
            return htmlContent
        }

        for (const department in organizedJobs)
        {
            const jobs = organizedJobs[department]

            htmlContent += `
        <div data-options-start-open="false" class="faq_item_wrapper">
          <div data-ref="accordion-toggle" class="faq_title_wrapper">
            <div class="faq_title">${department}</div>
            <div class="toggle_wrap">
              <div data-ref="accordion-icon" class="svg u-transition w-embed">
                <svg width="14" height="14" viewBox="0 0 14 14" fill="none" xmlns="http://www.w3.org/2000/svg">
                  <path d="M7.75 1.25V6.25H12.75C13.1562 6.25 13.5 6.59375 13.5 7C13.5 7.4375 13.1562 7.75 12.75 7.75H7.75V12.75C7.75 13.1875 7.40625 13.5 7 13.5C6.5625 13.5 6.25 13.1875 6.25 12.75V7.75H1.25C0.8125 7.75 0.5 7.4375 0.5 7C0.5 6.59375 0.8125 6.25 1.25 6.25H6.25V1.25C6.25 0.84375 6.5625 0.5 7 0.5C7.40625 0.5 7.75 0.84375 7.75 1.25Z" fill="currentColor"></path>
                </svg>
              </div>
            </div>
          </div>
          <div data-ref="info-section" class="info-section is-career">
            <div class="career_list">`

            jobs.forEach((job) =>
            {
                htmlContent += `
              <div class="career_item">
                <div class="career_item-left">
                  <div style="--max-w: 40ch;" class="custom-p u-text-l w-700">${job.title}</div>
                  <div style="--max-w: auto;" class="custom-p lh-120">${job.employment_type.replace('_', ' ')} - ${job.location.name}</div>
                </div>
                <a data-wf--button--variant="outline" href="${job.absolute_url}" target="_blank" class="button w-variant-f86ff25c-efbb-18cc-d0e1-a12dd4842c63 header-cta w-button">Apply now</a>
              </div>`
            })

            htmlContent += `
            </div>
          </div>
        </div>`
        }

        return htmlContent
    }

    initializeAccordions()
    {
        // Find all accordion wrappers in the generated content
        const accordionWrappers = this.element.querySelectorAll('.faq_item_wrapper')

        accordionWrappers.forEach((wrapper) =>
        {
            const toggle = wrapper.querySelector('[data-ref="accordion-toggle"]') as HTMLElement
            const infoSection = wrapper.querySelector('[data-ref="info-section"]') as HTMLElement
            const icon = wrapper.querySelector('[data-ref="accordion-icon"]') as HTMLElement | null

            if (toggle && infoSection)
            {
                // Store reference
                this.accordions.push({ toggle, infoSection, icon })

                // Check if should start open
                const startOpen = wrapper.getAttribute('data-options-start-open') === 'true'
                if (startOpen)
                {
                    infoSection.classList.add('is-open')
                    if (icon)
                    {
                        icon.classList.add('is-open')
                    }

                    // Fire continuous resize events during initial open animation
                    const animationDuration = 300
                    const intervalTime = 5
                    const numberOfEvents = Math.floor(animationDuration / intervalTime)

                    setTimeout(() =>
                    {
                        let eventCount = 0
                        const resizeInterval = setInterval(() =>
                        {
                            this.publish('framework:requestResize', {
                                source: 'accordion',
                                reason: 'initial-opening',
                                delay: 0,
                            })

                            eventCount++
                            if (eventCount >= numberOfEvents)
                            {
                                clearInterval(resizeInterval)

                                this.publish('framework:requestResize', {
                                    source: 'accordion',
                                    reason: 'initial-open-complete',
                                    delay: 0,
                                })
                            }
                        }, intervalTime)
                    }, 0)
                }

                // Add click event listener
                toggle.addEventListener('click', () => this.toggleAccordion(infoSection, icon))
            }
        })
    }

    toggleAccordion(infoSection: HTMLElement, icon: HTMLElement | null)
    {
        const wasOpen = infoSection.classList.contains('is-open')
        infoSection.classList.toggle('is-open')

        if (icon)
        {
            icon.classList.toggle('is-open')
        }

        const isNowOpen = !wasOpen

        // Fire continuous resize events during the animation
        const animationDuration = 300
        const intervalTime = 5
        const numberOfEvents = Math.floor(animationDuration / intervalTime)

        let eventCount = 0
        const resizeInterval = setInterval(() =>
        {
            this.publish('framework:requestResize', {
                source: 'accordion',
                reason: isNowOpen ? 'opening' : 'closing',
                delay: 0,
            })

            eventCount++
            if (eventCount >= numberOfEvents)
            {
                clearInterval(resizeInterval)

                this.publish('framework:requestResize', {
                    source: 'accordion',
                    reason: 'animation-complete',
                    delay: 0,
                })
            }
        }, intervalTime)

        if (isNowOpen)
        {
            const rect = infoSection.getBoundingClientRect()
            const isFullyVisible = rect.top >= 0 && rect.bottom + 300 <= window.innerHeight

            if (!isFullyVisible)
            {
                infoSection.addEventListener(
                    'transitionend',
                    () =>
                    {
                        infoSection.scrollIntoView({
                            behavior: 'smooth',
                            block: 'center',
                        })
                    },
                    { once: true }
                )
            }
        }

        this.log('accordion toggled - now ' + (isNowOpen ? 'open' : 'closed'))
    }

    destroy()
    {
        // Clean up accordion event listeners
        this.accordions = []
        super.destroy()
    }
}
