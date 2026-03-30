// @ts-nocheck
import LucidModule from './LucidModule'
import gsap from 'gsap'
import type { RefRequirement } from './LucidModule'

export default class MarqueeText extends LucidModule
{
    private move: number = 0
    private moveSecond: number = 0
    private scrollDirection: number = 1
    private isPaused: boolean = false
    private animationId: number | null = null

    // Define what options this module accepts
    protected get optionDefinitions(): OptionDefinition[]
    {
        return [
            {
                name: 'speed',
                type: 'number',
                default: 0.012,
                description: 'Animation speed (lower = slower, higher = faster)',
            },
        ]
    }

    constructor(element: HTMLElement, options: object)
    {
        super(element, options)
    }

    // standardizing the access to references using data-ref custom attribute instead of class query selectors
    protected get requiredRefs(): RefRequirement[]
    {
        return [
            { name: 'marquee', type: 'div', multiple: true },
            { name: 'pause-button', type: 'button', required: false },
            { name: 'paused-text', type: 'div', required: false },
        ]
    }

    protected init()
    {
        // switch case makes it more readable and makes it easier to add more variants if needed
        this.subscribe('framework:scroll', (data: any) => this.scroll(data))
        this.runMarquee()
    }

    runMarquee()
    {
        const pauseBtn = this.refs.pauseButton as HTMLElement | null
        const pauseText = this.refs.pausedText as HTMLElement | null

        this.fistRow = [...(this.refs.marquee as HTMLElement[])].filter((el) => el.dataset.direction === '1')
        this.secondRow = [...(this.refs.marquee as HTMLElement[])].filter((el) => el.dataset.direction === '-1')

        this.quicksFirst = this.fistRow.map((el) => gsap.quickSetter(el, 'x', '%'))
        this.quicksSecond = this.secondRow.map((el) => gsap.quickSetter(el, 'x', '%'))

        this.startAnimation()

        if (pauseBtn)
        {
            pauseBtn.addEventListener('click', () =>
            {
                this.isPaused = !this.isPaused
                if (this.isPaused)
                {
                    pauseBtn.classList.add('paused')
                    pauseText && (pauseText.textContent = 'play motion')
                    this.stopAnimation()
                }
                else
                {
                    pauseBtn.classList.remove('paused')
                    pauseText && (pauseText.textContent = 'pause motion')
                    this.startAnimation()
                }
            })
        }
    }

    scroll(data: any)
    {
        this.scrollDirection = data.direction === 'down' ? 1 : -1
    }

    startAnimation()
    {
        // Stop any existing animation first
        this.stopAnimation()

        this.tick()
    }

    stopAnimation()
    {
        if (this.animationId !== null)
        {
            cancelAnimationFrame(this.animationId)
            this.animationId = null
        }
    }

    tick()
    {
        this.update()

        // Always continue the loop, but update() handles the pause logic
        this.animationId = requestAnimationFrame(() => this.tick())
    }

    update()
    {
        this.quicksFirst.forEach((quick) => quick(this.move))
        this.quicksSecond.forEach((quick) => quick(this.moveSecond))
        const paused = this.isPaused ? 0 : 1

        this.move += this.options.speed * this.scrollDirection * paused
        this.moveSecond -= this.options.speed * this.scrollDirection * paused
        if (this.move > 100 || this.move < -100) this.move = 0
        if (this.moveSecond > 100 || this.moveSecond < -100) this.moveSecond = 0
    }

    /**
     * Cleans up the animation loop to prevent memory leaks
     */
    destroy()
    {
        this.stopAnimation()
        super.destroy()
    }
}
