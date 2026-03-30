// @ts-nocheck
import LucidModule from './LucidModule'
import lottie from 'lottie-web/build/player/lottie_svg'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'

gsap.registerPlugin(ScrollTrigger)

export default class LottieElement extends LucidModule
{
    private shouldSkipAnimation: boolean = false

    // Define what options this module accepts
    protected get optionDefinitions(): OptionDefinition[]
    {
        return [
            {
                name: 'url',
                type: 'string',
                default: '',
                description: 'Url to the lottie file.',
            },
            {
                name: 'loop',
                type: 'boolean',
                default: false,
                description: 'Should this animation loop continuously?',
            },
            {
                name: 'scrollTrigger',
                type: 'boolean',
                default: false,
                description: 'Should this animation be triggered by scroll?',
            },
            {
                name: 'triggerStart',
                type: 'string',
                default: 'top bottom',
                description: 'ScrollTrigger start position (GSAP format)',
            },
            {
                name: 'triggerEnd',
                type: 'string',
                default: 'bottom top',
                description: 'ScrollTrigger end position (GSAP format)',
            },
            {
                name: 'scrub',
                type: 'boolean',
                default: false,
                description: 'Tie animation progress to scroll position',
            },
            {
                name: 'scrubSmooth',
                type: 'number',
                default: 0,
                description: 'Smoothing amount for scrub (0 = instant, higher = smoother)',
            },
            {
                name: 'toggleActions',
                type: 'string',
                default: 'play none none none',
                description: 'Actions for onEnter onLeave onEnterBack onLeaveBack (GSAP format)',
            },
            {
                name: 'playOnce',
                type: 'boolean',
                default: false,
                description: 'Only play animation once (useful for scroll-triggered animations)',
            },
            {
                name: 'speed',
                type: 'number',
                default: 1,
                validate: (value) => typeof value === 'number' && value > 0,
                description: 'Animation playback speed (1 = normal, 2 = double speed, 0.5 = half speed)',
            },
            {
                name: 'pin',
                type: 'boolean',
                default: false,
                description: 'Pin the element during animation',
            },
            {
                name: 'markers',
                type: 'boolean',
                default: false,
                description: 'Show ScrollTrigger markers for debugging',
            },
            {
                name: 'staticFrameOverride',
                type: 'number',
                default: null,
                description:
                    'Frame index to display when animations are disabled (reduced motion or low battery). If not set, uses final frame.',
            },
        ]
    }

    protected get requiredRefs(): RefRequirement[]
    {
        return [
            { name: 'pause-button', type: 'button', required: false },
            { name: 'paused-text', type: 'button', required: false },
        ]
    }

    constructor(element: HTMLElement, options: object)
    {
        super(element, options)
    }

    /**
     * Initializes the module by finding elements and binding events.
     */
    protected init()
    {
        this.container = this.element.querySelector('[data-lottie-container]') || this.element

        if (!this.container && !this.options.url) return

        // Subscribe to accessibility state changes
        this.subscribeToAccessibility()

        // Check if we should skip animations
        this.shouldSkipAnimation = this.checkShouldSkipAnimation()

        // Load the animation - setupTimeline will handle ScrollTrigger setup
        this.loadAnimation()
    }

    /**
     * Subscribe to accessibility state changes from LucidCore
     */
    protected subscribeToAccessibility()
    {
        // Listen for initial accessibility state
        this.subscribe('framework:accessibilityState', (data) =>
        {
            this.handleAccessibilityChange(data)
        })

        // Listen for reduced motion preference changes
        this.subscribe('framework:prefersReducedMotionChanged', (data) =>
        {
            this.handleAccessibilityChange(data)
        })

        // Listen for battery state changes
        this.subscribe('framework:lowBatteryChanged', (data) =>
        {
            this.handleAccessibilityChange(data)
        })
    }

    /**
     * Check if animations should be skipped based on accessibility settings
     * @returns {boolean} True if animations should be skipped
     */
    protected checkShouldSkipAnimation(): boolean
    {
        // Check if LucidCore accessibility is available
        if (window.Lucid && window.Lucid.accessibility)
        {
            return window.Lucid.accessibility.shouldReduceMotion()
        }

        // Fallback: check directly if LucidCore isn't available yet
        const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)')
        return mediaQuery.matches
    }

    /**
     * Handle accessibility state changes
     * @param {Object} data - Accessibility state data
     */
    protected handleAccessibilityChange(data: any)
    {
        const shouldSkip = this.checkShouldSkipAnimation()

        // If state changed, update animation behavior
        if (shouldSkip !== this.shouldSkipAnimation)
        {
            this.shouldSkipAnimation = shouldSkip

            if (this.shouldSkipAnimation)
            {
                // Clean up any existing ScrollTrigger
                if (this.scroll)
                {
                    this.scroll.kill()
                    this.scroll = null
                }

                // Clean up timeline
                if (this.tl)
                {
                    this.tl.kill()
                    this.tl = null
                }

                // Skip animations - show static frame
                this.showStaticFrame()
            }
            else
            {
                // Accessibility requirements lifted - rebuild timeline if animation exists
                if (this.animation)
                {
                    this.setupTimeline()
                }
            }
        }
    }

    /**
     * Show a static frame instead of playing animation
     */
    protected showStaticFrame()
    {
        if (!this.animation) return

        // Check if animation is loaded (totalFrames will be 0 if not loaded yet)
        if (!this.animation.totalFrames || this.animation.totalFrames === 0)
        {
            return
        }

        // Stop any playing animation
        this.stopAnimation()

        // Determine which frame to show
        let frameToShow = this.animation.totalFrames - 1 // Default to final frame

        if (this.options.staticFrameOverride !== null && this.options.staticFrameOverride !== undefined)
        {
            frameToShow = this.options.staticFrameOverride
         
        }
        else
        {
            console.warn('[Lottie Accessibility] Using default final frame:', frameToShow)
        }

        // Ensure frame is within valid range
        frameToShow = Math.max(0, Math.min(frameToShow, this.animation.totalFrames - 1))

        // Go to the static frame
        this.animation.goToAndStop(frameToShow, true)

        // Log a warning if this might be a blank frame
        if (this.options.staticFrameOverride !== null && this.options.staticFrameOverride !== undefined)
        {
            console.warn(
                '[Lottie Accessibility] If animation appears blank, frame',
                frameToShow,
                'may be empty. Try a different staticFrameOverride value (0-' +
                    (this.animation.totalFrames - 1) +
                    '), or omit it to use the final frame.'
            )
        }
    }

    setupScrollTrigger()
    {
        // Don't set up ScrollTrigger if animations should be skipped
        if (this.shouldSkipAnimation)
        {
            return
        }

        // If using scrub mode, link animation progress to scroll position
        if (this.options.scrub)
        {
            this.scroll = ScrollTrigger.create({
                trigger: this.element,
                start: this.options.triggerStart,
                end: this.options.triggerEnd,
                scrub: this.options.scrubSmooth || true,
                pin: this.options.pin,
                markers: this.options.markers,
                animation: this.tl,
                once: this.options.playOnce,
            })
        }
        else
        {
            // Use toggleActions for more flexible control
            this.scroll = ScrollTrigger.create({
                trigger: this.element,
                start: this.options.triggerStart,
                end: this.options.triggerEnd,
                toggleActions: this.options.toggleActions,
                pin: this.options.pin,
                markers: this.options.markers,
                animation: this.tl,
                once: this.options.playOnce,
            })
        }
    }

    loadAnimation()
    {
        // Prevent duplicate animations - if animation already exists, don't create a new one
        if (this.animation)
        {
            return
        }

        this.animation = lottie.loadAnimation({
            container: this.container,
            renderer: 'svg',
            loop: this.options.loop,
            autoplay: false,
            path: this.options.url,
        })

        this.animation.addEventListener('DOMLoaded', () =>
        {
            this.animation.setSpeed(this.getAnimationSpeed())
            this.setupTimeline()
        })
    }

    startAnimation()
    {
        // Don't start if animations should be skipped
        if (this.shouldSkipAnimation)
        {
            return
        }

        // If animation doesn't exist, load it first
        if (!this.animation)
        {
            this.loadAnimation()
            // Wait for DOMLoaded event to start
            return
        }

        // If timeline exists, play it
        if (this.tl)
        {
            this.tl.play()
        }
    }

    protected getAnimationSpeed(): number
    {
        const speed = Number(this.options.speed)

        if (!Number.isFinite(speed) || speed <= 0)
        {
            return 1
        }

        return speed
    }

    setupTimeline()
    {
        const pausedText = this.refs.pausedText as HTMLElement | null
        const pauseButton = this.refs.pauseButton as HTMLElement | null

        // If animations should be skipped, just show the static frame
        if (this.shouldSkipAnimation)
        {
            this.showStaticFrame()
            return
        }

        this.playhead = {
            frame: 0,
        }

        const speed = this.getAnimationSpeed()

        // Calculate duration based on frame rate and speed
        const frameRate = this.animation.frameRate || 30
        const baseDuration = this.animation.totalFrames / frameRate
        const duration = baseDuration / speed

        this.tl = gsap.timeline({
            repeat: this.options.loop ? -1 : 0,
            ease: 'none',
            repeatDelay: 0,
            paused: true, // Start paused, will be played when needed
        })

        this.tl.fromTo(
            this.playhead,
            {
                frame: 0,
            },
            {
                frame: this.animation.totalFrames - 1,
                duration: duration,
                ease: 'none',
                onUpdate: () =>
                {
                    this.animation.goToAndStop(this.playhead.frame, true)
                },
            }
        )

        // Setup ScrollTrigger if enabled, otherwise start immediately
        if (this.options.scrollTrigger)
        {
            this.setupScrollTrigger()
        }
        else
        {
            this.startAnimation()
        }

        if (pauseButton)
        {
            pauseButton.addEventListener('click', () =>
            {
                if (this.tl.paused())
                {
                    this.tl.play()
                    pauseButton.classList.remove('paused')
                    pausedText && (pausedText.textContent = 'pause motion')
                }
                else
                {
                    this.tl.pause()
                    pauseButton.classList.add('paused')
                    pausedText && (pausedText.textContent = 'play motion')
                }
            })
        }
    }

    stopAnimation()
    {
        if (this.tl)
        {
            this.tl.pause()
        }
        if (this.animation)
        {
            this.animation.pause()
        }
    }

    resumeAnimation()
    {
        // Don't resume if animations should be skipped
        if (this.shouldSkipAnimation)
        {
            return
        }

        if (this.tl)
        {
            this.tl.play()
        }
        if (this.animation)
        {
            this.animation.play()
        }
    }

    resetAnimation()
    {
        if (this.tl)
        {
            this.tl.pause()
            this.tl.restart()
        }
        if (this.animation)
        {
            this.animation.goToAndStop(0, true)
        }
        if (this.playhead)
        {
            this.playhead.frame = 0
        }
    }

    /**
     * Cleans up event listeners to prevent memory leaks.
     * This is crucial for performance, especially in single-page applications.
     */
    destroy()
    {
        // Clean up ScrollTrigger
        if (this.scroll)
        {
            this.scroll.kill()
            this.scroll = null
        }

        // Clean up GSAP timeline
        if (this.tl)
        {
            this.tl.kill()
            this.tl = null
        }

        // Clean up Lottie animation
        if (this.animation)
        {
            this.animation.destroy()
            this.animation = null
        }

        // Call parent destroy to clean up subscriptions
        super.destroy()
    }
}
