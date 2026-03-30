// @ts-nocheck
import LucidModule from './LucidModule'
import { horizontalLoop } from '../utils/HorizontalLoop'
import gsap from 'gsap'
import type { RefRequirement, OptionDefinition } from './LucidModule'

export default class Brands extends LucidModule
{
    private move: number = 0
    private scrollDirection: number = 1
    private isPaused: boolean = false
    private quicks: gsap.QuickSetter[] = []

    constructor(element: HTMLElement, options: object)
    {
        super(element, options)
    }

    // standardizing the access to references using data-ref custom attribute instead of class query selectors
    protected get requiredRefs(): RefRequirement[]
    {
        return [
            { name: 'brands-arrow', type: 'button', multiple: true, required: false },
            { name: 'brands-wrapper', type: 'div', multiple: true },
            { name: 'pause-button', type: 'button', required: false },
            { name: 'paused-text', type: 'div', required: false },
        ]
    }

    protected get optionDefinitions(): OptionDefinition[]
    {
        return [
            {
                name: 'sliderType',
                type: 'string',
                default: 'slider',
                description: "Whether it's a slider or marquee",
            },
            {
                name: 'speed',
                type: 'number',
                default: 0.0255,
                description: 'Animation speed for marquee (lower = slower, higher = faster)',
            },
            {
                name: 'ignoreScrollDirection',
                type: 'boolean',
                default: true,
                description: 'If true, marquee always scrolls right regardless of page scroll direction',
            },
        ]
    }

    protected init()
    {
        // switch case makes it more readable and makes it easier to add more variants if needed
        switch (this.options.sliderType)
        {
            case 'marquee':
                // Subscribe to framework scroll event instead of manual listener
                this.subscribe('framework:scroll', (data: any) => this.scroll(data))
                this.runMarquee()
                break
            case 'slider':
            default:
                this.runSlider()
                break
        }
    }

    runSlider()
    {
        const wrappers = this.refs.brandsWrapper as HTMLElement[]
        const arrows = this.refs.brandsArrow as HTMLElement[]
        wrappers.forEach((wrapper, index) =>
        {
            if (index !== 0)
            {
                wrapper.remove()
            }
            else
            {
                const list = wrapper.querySelector('.brands_list')
                let items = gsap.utils.toArray(list?.querySelectorAll('.brands_item') || [])

                const loop = horizontalLoop(items, { paused: true, draggable: false })

                arrows.forEach((arrow, index) =>
                {
                    arrow.addEventListener('click', () =>
                    {
                        if (index === 0)
                        {
                            loop.previous({ duration: 0.4, ease: 'power1.inOut' })
                        }
                        else
                        {
                            loop.next({ duration: 0.4, ease: 'power1.inOut' })
                        }
                    })
                })
            }
        })
    }

    runMarquee()
    {
        const pauseBtn = this.refs.pauseButton as HTMLElement | null
        const pauseText = this.refs.pausedText as HTMLElement | null

        window.requestAnimationFrame(() => this.tick())

        if (pauseBtn)
        {
            pauseBtn.addEventListener('click', () =>
            {
                this.isPaused = !this.isPaused
                if (this.isPaused)
                {
                    pauseBtn.classList.add('paused')
                    pauseText && (pauseText.textContent = 'play motion')
                }
                else
                {
                    pauseBtn.classList.remove('paused')
                    pauseText && (pauseText.textContent = 'pause motion')
                }
            })
        }
    }

    scroll(data: any)
    {
        this.scrollDirection = data.direction === 'down' ? 1 : -1
    }

    tick()
    {
        // Pre-calculate quicks on first frame for better performance
        if (this.quicks.length === 0)
        {
            const wrappers = this.refs.brandsWrapper as HTMLElement[]
            this.quicks = wrappers.map((el) => gsap.quickSetter(el, 'x', '%'))
        }

        this.update()

        requestAnimationFrame(() => this.tick())
    }

    update()
    {
        // Use pre-calculated quicks for better performance
        this.quicks.forEach((quick) => quick(this.move))
        const paused = this.isPaused ? 0 : 1

        // Use scroll direction unless ignoreScrollDirection is true
        const direction = this.options.ignoreScrollDirection ? 1 : this.scrollDirection

        this.move += this.options.speed * direction * paused
        if (this.move > 100 || this.move < -100) this.move = 0
    }
}
