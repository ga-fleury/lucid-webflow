// @ts-nocheck
import LucidModule from './LucidModule'
import type { RefRequirement, OptionDefinition } from './LucidModule'
import { LoadPlainVideo } from '@/utils/LoadPlainVideo'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'

// Register ScrollTrigger plugin
gsap.registerPlugin(ScrollTrigger)

export default class CustomVideo extends LucidModule
{
    private active: boolean = false
    private scrollTriggerInstance: ScrollTrigger | null = null
    private shouldSkipAnimation: boolean = false
    private loaded: boolean = false

    constructor(element: HTMLElement, options: object)
    {
        super(element, options)
    }

    protected get optionDefinitions(): OptionDefinition[]
    {
        return [
            {
                name: 'src',
                type: 'string',
                default: '',
                description: 'The url of the video to load',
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
                name: 'loop',
                type: 'boolean',
                default: false,
                description: 'Whether the video should loop (when scrollTrigger is enabled)',
            },
        ]
    }

    // standardizing the access to references using data-ref custom attribute instead of class query selectors
    protected get requiredRefs(): RefRequirement[]
    {
        return [
            { name: 'video', type: 'video', multiple: false, required: true },
            { name: 'source', type: 'source', multiple: false, required: true },
        ]
    }

    protected init()
    {
        // Subscribe to accessibility state changes
        this.subscribeToAccessibility()

        // Check if we should skip animations
        this.shouldSkipAnimation = this.checkShouldSkipAnimation()

        // const link = this.options.src

        this.load(this.options.src)

        // if (link)
        // {
        //     const videoElement = this.refs.video as HTMLVideoElement

        //     // Check if it's an MP4 video
        //     const isMP4 = /\.(mp4|webm|mov|avi|ogv)(\?.*)?$/i.test(link)

        //     LoadCloudVideo(videoElement, link)
        //         .then(() =>
        //         {
        //             this.active = true

        //             // If animations should be skipped, pause on first frame
        //             if (this.shouldSkipAnimation)
        //             {
        //                 this.pauseOnFirstFrame(videoElement)
        //             }
        //             // Setup ScrollTrigger only for MP4 videos and if enabled
        //             else if (isMP4 && this.options.scrollTrigger)
        //             {
        //                 this.setupScrollTrigger(videoElement)
        //             }
        //         })
        //         .catch((error) =>
        //         {
        //             console.error('[CustomVideo] Failed to load video:', error)
        //         })

        //     // Add error event listener
        //     videoElement.addEventListener('error', (e) =>
        //     {
        //         console.error('[CustomVideo] Video error:', videoElement.error)
        //     })

        //     // Add loaded event listener
        //     videoElement.addEventListener('loadeddata', () =>
        //     {
        //         // Handle accessibility on load
        //         if (this.shouldSkipAnimation)
        //         {
        //             this.pauseOnFirstFrame(videoElement)
        //         }
        //     })
        // }
    }

    async load(link: string)
    {
        const videoElement = this.refs.video as HTMLVideoElement

        await LoadPlainVideo(this.refs.video, link)

        // Wait for video metadata to load before setting up controls
        await new Promise((resolve) =>
        {
            if (this.refs.video.readyState >= 1)
            {
                resolve(true)
            }
            else
            {
                this.refs.video.addEventListener('loadedmetadata', () => resolve(true), { once: true })
            }
        })

        this.loaded = true

        await videoElement.addEventListener('loadeddata', () =>
        {
            // Handle accessibility on load
            if (this.shouldSkipAnimation)
            {
                this.pauseOnFirstFrame(videoElement)
            }
        })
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

        // If state changed, update video behavior
        if (shouldSkip !== this.shouldSkipAnimation)
        {
            this.shouldSkipAnimation = shouldSkip

            const videoElement = this.refs.video as HTMLVideoElement

            if (this.shouldSkipAnimation)
            {
                // Skip animations - pause on first frame
                this.pauseOnFirstFrame(videoElement)
            }
            // else: Resume normal behavior - could restart video or let it continue
        }
    }

    /**
     * Pause video on first frame for accessibility
     */
    protected pauseOnFirstFrame(videoElement: HTMLVideoElement)
    {
        if (!videoElement) return

        // Pause the video
        videoElement.pause()

        // Reset to first frame
        videoElement.currentTime = 0

        // Disable autoplay
        videoElement.removeAttribute('autoplay')

        // Remove loop to prevent any playback
        videoElement.removeAttribute('loop')
        videoElement.loop = false
    }

    /**
     * Setup GSAP ScrollTrigger to control video playback
     */
    private setupScrollTrigger(videoElement: HTMLVideoElement)
    {
        // Ensure the video doesn't autoplay when ScrollTrigger is enabled
        videoElement.pause()
        videoElement.currentTime = 0

        // Handle loop attribute based on options
        // Default is to disable looping when using ScrollTrigger (especially for playOnce)
        if (this.options.loop)
        {
            videoElement.loop = true
        }
        else
        {
            videoElement.removeAttribute('loop')
            videoElement.loop = false
        }

        // Set playback speed if specified
        if (this.options.speed !== 1)
        {
            videoElement.playbackRate = this.options.speed
        }

        // Build ScrollTrigger config
        const scrollConfig: any = {
            trigger: this.element,
            start: this.options.triggerStart,
            end: this.options.triggerEnd,
            markers: this.options.markers,
        }

        // Add pin if enabled
        if (this.options.pin)
        {
            scrollConfig.pin = true
        }

        // Handle scrub mode (tie video progress to scroll position)
        if (this.options.scrub)
        {
            const scrubValue = this.options.scrubSmooth > 0 ? this.options.scrubSmooth : true
            scrollConfig.scrub = scrubValue

            // In scrub mode, we control the video currentTime based on scroll progress
            scrollConfig.onUpdate = (self) =>
            {
                const progress = self.progress
                const duration = videoElement.duration

                if (!isNaN(duration) && duration > 0)
                {
                    videoElement.currentTime = progress * duration
                }
            }

            // Ensure video is paused in scrub mode (we control it via currentTime)
            videoElement.pause()
        }
        else
        {
            // Use toggleActions for play/pause behavior
            scrollConfig.toggleActions = this.options.toggleActions

            // Parse toggleActions to handle video play/pause
            const actions = this.options.toggleActions.split(' ')
            const [onEnter, onLeave, onEnterBack, onLeaveBack] = actions

            scrollConfig.onEnter = () =>
            {
                this.handleVideoAction(videoElement, onEnter)
            }

            scrollConfig.onLeave = () =>
            {
                this.handleVideoAction(videoElement, onLeave)
            }

            scrollConfig.onEnterBack = () =>
            {
                this.handleVideoAction(videoElement, onEnterBack)
            }

            scrollConfig.onLeaveBack = () =>
            {
                this.handleVideoAction(videoElement, onLeaveBack)
            }

            // Handle playOnce option
            if (this.options.playOnce)
            {
                let hasPlayed = false
                const originalOnEnter = scrollConfig.onEnter

                scrollConfig.onEnter = () =>
                {
                    if (!hasPlayed)
                    {
                        originalOnEnter()
                        hasPlayed = true
                    }
                }
            }
        }

        // Create the ScrollTrigger instance
        this.scrollTriggerInstance = ScrollTrigger.create(scrollConfig)
    }

    /**
     * Handle video actions based on GSAP toggleActions
     */
    private handleVideoAction(videoElement: HTMLVideoElement, action: string)
    {
        switch (action)
        {
            case 'play':
                videoElement.play().catch((err) =>
                {
                    console.error('[CustomVideo] Failed to play video:', err)
                })
                break
            case 'pause':
                videoElement.pause()
                break
            case 'resume':
                videoElement.play().catch((err) =>
                {
                    console.error('[CustomVideo] Failed to resume video:', err)
                })
                break
            case 'reset':
                videoElement.pause()
                videoElement.currentTime = 0
                break
            case 'restart':
                videoElement.currentTime = 0
                videoElement.play().catch((err) =>
                {
                    console.error('[CustomVideo] Failed to restart video:', err)
                })
                break
            case 'complete':
                videoElement.currentTime = videoElement.duration
                videoElement.pause()
                break
            case 'reverse':
                // Videos don't natively support reverse, so we just pause
                videoElement.pause()
                break
            case 'none':
                // Do nothing
                break
            default:
                console.warn('[CustomVideo] Unknown action:', action)
        }
    }

    /**
     * Cleanup ScrollTrigger instance when module is destroyed
     */
    protected cleanup()
    {
        if (this.scrollTriggerInstance)
        {
            this.scrollTriggerInstance.kill()
            this.scrollTriggerInstance = null
        }
    }
}
