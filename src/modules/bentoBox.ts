// @ts-nocheck
import LucidModule from './LucidModule'
import type { RefRequirement, OptionDefinition } from './LucidModule'
import lottie from 'lottie-web/build/player/lottie_svg'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'

gsap.registerPlugin(ScrollTrigger)

export default class BentoBox extends LucidModule
{
    private timeline: gsap.core.Timeline | null = null
    private animations: any[] = []
    private scrollTrigger: ScrollTrigger | null = null

    constructor(element: HTMLElement, options: object)
    {
        super(element, options)
    }

    // Define what refs this module requires
    protected get requiredRefs(): RefRequirement[]
    {
        return [
            { name: 'lottie1', type: 'div' },
            { name: 'lottie2', type: 'div' },
            { name: 'lottie3', type: 'div' },
            { name: 'lottie4', type: 'div' },
            { name: 'lottie5', type: 'div' },
            { name: 'lottie6', type: 'div' },

        ]
    }


    /**
     * Initializes the module by finding elements and binding events.
     */
    protected async init()
    {
        // Get all lottie containers from refs (lottie1-lottie6)
        const lottieContainers = [
            this.refs.lottie1,
            this.refs.lottie2,
            this.refs.lottie3,
            this.refs.lottie4,
            this.refs.lottie5,
            this.refs.lottie6,
        ].filter(Boolean) // Filter out any undefined refs

        // Load all Lottie animations sequentially so init waits for each one
        // console.log('[BentoBox] Loading animations')
        const loadedAnimations = []
        for (const container of lottieContainers)
        {
            loadedAnimations.push(await this.loadLottie(container, lottie))
        }
        this.animations = loadedAnimations
        // console.log('[BentoBox] Animations loaded', this.animations)
        
        // Create and play the timeline
        this.createTimeLine(this.animations)
    }

    createTimeLine(animations)
    {
        // Create timeline as paused - ScrollTrigger will control playback
        this.timeline = gsap.timeline({ paused: true })
        const stagger = 0.2 // Small overlap between animations (in seconds)

        // Play each animation sequentially with a small overlapping stagger
        animations.forEach(({ animation }, index) =>
        {
            const startTime = index * stagger

            // Start the animation at the staggered time
            this.timeline.call(
                () =>
                {
                    animation.goToAndPlay(0)
                },
                null,
                startTime
            )
        })

        // Set up ScrollTrigger to play timeline when element enters viewport
        // Triggers both when scrolling down into view and scrolling back up into view
        this.scrollTrigger = ScrollTrigger.create({
            trigger: this.element,
            start: 'top 80%', // Trigger when top of element reaches 80% of viewport
            end: 'bottom 20%', // End trigger when bottom reaches 20% of viewport
            onEnter: () => {
                // Reset all animations to frame 0
                this.resetAnimations()
                // Restart timeline from beginning
                this.timeline.restart()
            },
            onEnterBack: () => {
                // Reset all animations to frame 0 when scrolling back into view
                this.resetAnimations()
                // Restart timeline from beginning
                this.timeline.restart()
            }
        })
    }

    /**
     * Reset all Lottie animations to frame 0
     */
    private resetAnimations()
    {
        this.animations.forEach(({ animation }) =>
        {
            if (animation)
            {
                animation.goToAndStop(0, true)
            }
        })
    }

    async loadLottie(item, lottieRuntime)
    {
        const link = item.getAttribute('data-options-url')

        return new Promise((resolve, reject) =>
        {
            let resolved = false
            const safeResolve = (value) => {
                if (!resolved) {
                    resolved = true
                    resolve(value)
                }
            }

            const animation = lottieRuntime.loadAnimation({
                container: item,
                renderer: 'svg',
                loop: false,
                autoplay: false,
                path: link,
            })

            // Check if animation is already loaded (data_ready fires before DOMLoaded)
            const checkAndResolve = () => {
                if (animation.totalFrames > 0 && animation.isLoaded) {
                    safeResolve({ playhead: animation.totalFrames - 1, animation })
                    return true
                }
                return false
            }

            // If already loaded, resolve immediately
            if (checkAndResolve()) {
                return
            }

            // Use data_ready event (fires earlier than DOMLoaded - when data is loaded but before DOM rendering)
            const onDataReady = () => {
                safeResolve({ playhead: animation.totalFrames - 1, animation })
            }

            const onDOMLoaded = () => {
                // Fallback to DOMLoaded if data_ready didn't fire
                safeResolve({ playhead: animation.totalFrames - 1, animation })
            }

            animation.addEventListener('data_ready', onDataReady, { once: true })
            animation.addEventListener('DOMLoaded', onDOMLoaded, { once: true })

            animation.addEventListener('data_failed', () =>
            {
                if (!resolved) {
                    resolved = true
                    reject(new Error('Failed to load lottie animation'))
                }
            }, { once: true })
        })
    }

    /**
     * Cleans up event listeners to prevent memory leaks.
     * This is crucial for performance, especially in single-page applications.
     */
    destroy()
    {
        // Kill ScrollTrigger if it exists
        if (this.scrollTrigger)
        {
            this.scrollTrigger.kill()
            this.scrollTrigger = null
        }

        // Kill the timeline if it exists
        if (this.timeline)
        {
            this.timeline.kill()
            this.timeline = null
        }

        // Destroy all Lottie animations
        this.animations.forEach(({ animation }) =>
        {
            if (animation)
            {
                animation.destroy()
            }
        })
        this.animations = []

        // Call parent destroy to clean up subscriptions
        super.destroy()
    }
}
