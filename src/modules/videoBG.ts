// @ts-nocheck
import LucidModule from './LucidModule'
import type { RefRequirement, OptionDefinition } from './LucidModule'
import { LoadCloudVideo } from '@/utils/LoadVideo'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'

gsap.registerPlugin(ScrollTrigger)

export default class videoBG extends LucidModule
{
    private active: boolean = false
    private scrollTriggerInstance: ScrollTrigger | null = null
    private shouldSkipAnimation: boolean = false
    private metadataLoaded: boolean = false
    private videoElement: HTMLVideoElement | null = null
    private videoEventHandlers: Array<{ type: string, handler: EventListener }> = []
    private pendingFirstFrameHandler: EventListener | null = null
    private hasLoggedScrubUpdate: boolean = false

    constructor(element: HTMLElement, options: object)
    {
        super(element, options)

        // Defensive initialisation for runtimes where class fields are not eagerly applied
        this.videoEventHandlers = []
        this.pendingFirstFrameHandler = null
        this.hasLoggedScrubUpdate = false

        this.verbose('Constructor invoked', {
            tagName: element?.tagName,
            id: element?.id,
            options
        })
    }

    protected get optionDefinitions(): OptionDefinition[] {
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
            { name: 'source', type: 'source', multiple: false, required: false },
        ]
    }

    protected init()
    {
        this.verbose('init() called', {
            options: this.options,
            elementId: (this.element as HTMLElement | undefined)?.id ?? null,
            moduleActive: this.active
        })

        this.subscribeToAccessibility()
        this.shouldSkipAnimation = this.checkShouldSkipAnimation()
        this.verbose('Accessibility subscription established', { shouldSkipAnimation: this.shouldSkipAnimation })

        const link = this.options.src
        if (!link) {
            this.verbose('No video source provided; aborting init')
            return
        }

        const videoElement = this.refs.video as HTMLVideoElement
        this.videoElement = videoElement
        this.metadataLoaded = this.isMetadataReady(videoElement)
        this.verbose('Video element located', {
            metadataLoaded: this.metadataLoaded,
            readyState: videoElement?.readyState,
            duration: videoElement?.duration
        })

        const onVideoError: EventListener = (event: Event) => {
            const mediaError = videoElement.error
            console.error('[VideoBG] Video error event fired:', mediaError || event)
        }
        this.addTrackedVideoListener('error', onVideoError)
        this.verbose('Error listener attached')

        if (this.shouldSkipAnimation) {
            this.pauseOnFirstFrame(videoElement)
            this.verbose('Initialised in reduced-motion mode; paused on first frame')
        }

        const isMP4 = /\.(mp4|webm|mov|avi|ogv)(\?.*)?$/i.test(link)
        this.verbose('Loading video source', { link, isMP4, usesScrollTrigger: this.options.scrollTrigger })

        LoadCloudVideo(videoElement, link)
            .then(async () => {
                this.active = true
                this.verbose('Cloud video load succeeded')

                try {
                    this.verbose('Waiting for metadata...')
                    await this.waitForMetadata(videoElement)
                    this.verbose('Metadata available', {
                        readyState: videoElement.readyState,
                        duration: videoElement.duration
                    })
                } catch (metadataError) {
                    this.verbose('Metadata promise rejected', { metadataError })
                    return
                }

                if (this.shouldSkipAnimation) {
                    this.pauseOnFirstFrame(videoElement)
                    this.verbose('Reduced-motion still active post-load; keeping video paused')
                    return
                }

                if (isMP4 && this.options.scrollTrigger) {
                    this.verbose('Setting up ScrollTrigger for video')
                    this.setupScrollTrigger(videoElement)
                }
            })
            .catch((error) => {
                console.error('[VideoBG] Failed to load video:', error)
                this.verbose('LoadCloudVideo rejected', { error })
            })
    }

    /**
     * Subscribe to accessibility state changes from LucidCore
     */
    protected subscribeToAccessibility()
    {
        // Listen for initial accessibility state
        this.subscribe('framework:accessibilityState', (data) => {
            this.handleAccessibilityChange(data)
        })

        // Listen for reduced motion preference changes
        this.subscribe('framework:prefersReducedMotionChanged', (data) => {
            this.handleAccessibilityChange(data)
        })

        // Listen for battery state changes
        this.subscribe('framework:lowBatteryChanged', (data) => {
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
        if (window.Lucid && window.Lucid.accessibility) {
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
        if (shouldSkip !== this.shouldSkipAnimation) {
            this.shouldSkipAnimation = shouldSkip
            this.verbose('Accessibility state changed', { shouldSkipAnimation: this.shouldSkipAnimation })
            
            const videoElement = this.refs.video as HTMLVideoElement
            
            if (this.shouldSkipAnimation) {
                // Skip animations - pause on first frame
                this.pauseOnFirstFrame(videoElement)
                this.verbose('Applied reduced-motion pause from handler')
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

        this.safelyPause(videoElement, 'pause on first frame')
        this.verbose('Paused on first frame request received', {
            metadataLoaded: this.metadataLoaded,
            readyState: videoElement.readyState
        })

        if (this.isMetadataReady(videoElement) || this.metadataLoaded) {
            this.safelySetCurrentTime(videoElement, 0, 'pause on first frame')
            this.verbose('Current time reset immediately to 0')
        }
        else if (!this.pendingFirstFrameHandler) {
            const handler: EventListener = () => {
                this.removeTrackedVideoListener(handler)
                this.pendingFirstFrameHandler = null
                this.metadataLoaded = this.isMetadataReady(videoElement)
                this.safelySetCurrentTime(videoElement, 0, 'pause on first frame (metadata ready)')
                this.verbose('Deferred current time reset performed after metadata ready')
            }

            this.pendingFirstFrameHandler = handler
            this.addTrackedVideoListener('loadedmetadata', handler, { once: true })
            this.verbose('Waiting to reset currentTime until metadata arrives')
        }

        videoElement.removeAttribute('autoplay')
        videoElement.removeAttribute('loop')
        videoElement.loop = false
        this.verbose('Autoplay and loop disabled to enforce pause state')
    }

    private addTrackedVideoListener(type: string, handler: EventListener, options?: any)
    {
        if (!this.videoEventHandlers) {
            this.videoEventHandlers = []
        }

        const target = this.videoElement || (this.refs?.video as HTMLVideoElement | undefined)
        if (!target) {
            console.warn('[VideoBG] Attempted to attach listener before video element exists')
            this.verbose('Listener attachment skipped; no video element yet', { type })
            return
        }

        target.addEventListener(type, handler, options)
        this.videoEventHandlers.push({ type, handler })
        this.videoElement = target
        this.verbose('Listener attached', { type, options, handlerCount: this.videoEventHandlers.length })
    }

    private removeTrackedVideoListener(handler: EventListener)
    {
        if (!this.videoElement || !this.videoEventHandlers || this.videoEventHandlers.length === 0) return

        const index = this.videoEventHandlers.findIndex((listener) => listener.handler === handler)
        if (index === -1) {
            this.verbose('Listener removal skipped; handler not found')
            return
        }

        const { type } = this.videoEventHandlers[index]
        this.videoElement.removeEventListener(type, handler)
        this.videoEventHandlers.splice(index, 1)
        this.verbose('Listener removed', { type, remainingHandlers: this.videoEventHandlers.length })

        if (this.pendingFirstFrameHandler === handler) {
            this.pendingFirstFrameHandler = null
        }
    }

    private clearTrackedVideoListeners()
    {
        if (this.videoElement && this.videoEventHandlers) {
            this.videoEventHandlers.forEach(({ type, handler }) => {
                this.videoElement.removeEventListener(type, handler)
            })
            this.verbose('All tracked listeners removed', { count: this.videoEventHandlers.length })
        }

        this.videoEventHandlers = []
        this.pendingFirstFrameHandler = null
        this.verbose('Listener registry cleared')
    }

    private waitForMetadata(videoElement: HTMLVideoElement): Promise<void>
    {
        if (this.isMetadataReady(videoElement)) {
            this.metadataLoaded = true
            this.verbose('Metadata already ready; skipping wait')
            return Promise.resolve()
        }

        this.metadataLoaded = false
        this.verbose('Metadata not ready; attaching one-time listeners')

        return new Promise((resolve, reject) => {
            const onLoadedMetadata: EventListener = () => {
                this.removeTrackedVideoListener(onLoadedMetadata)
                this.removeTrackedVideoListener(onMetadataError)
                this.metadataLoaded = this.isMetadataReady(videoElement)
                this.verbose('loadedmetadata event received', {
                    readyState: videoElement.readyState,
                    duration: videoElement.duration
                })
                resolve()
            }

            const onMetadataError: EventListener = (event: Event) => {
                this.removeTrackedVideoListener(onLoadedMetadata)
                this.removeTrackedVideoListener(onMetadataError)
                this.metadataLoaded = false

                if (event instanceof Error) {
                    reject(event)
                } else {
                    reject(new Error('[VideoBG] Video metadata failed to load'))
                }
            }

            this.addTrackedVideoListener('loadedmetadata', onLoadedMetadata, { once: true })
            this.addTrackedVideoListener('error', onMetadataError, { once: true })
            this.verbose('Metadata listeners registered')
        })
    }

    private isMetadataReady(videoElement: HTMLVideoElement): boolean
    {
        return videoElement.readyState >= 1
    }

    private hasValidDuration(videoElement: HTMLVideoElement): boolean
    {
        return this.isMetadataReady(videoElement) && Number.isFinite(videoElement.duration) && videoElement.duration > 0
    }

    private resetVideoForScroll(videoElement: HTMLVideoElement)
    {
        this.safelyPause(videoElement, 'ScrollTrigger initialization')
        this.safelySetCurrentTime(videoElement, 0, 'ScrollTrigger initialization')
        this.verbose('Video reset for ScrollTrigger start state')
    }

    private safelyPause(videoElement: HTMLVideoElement, context: string)
    {
        try {
            videoElement.pause()
        } catch (error) {
            console.error(`[VideoBG] Failed to pause video during ${context}:`, error)
        }
    }

    private safelySetCurrentTime(videoElement: HTMLVideoElement, time: number, context: string)
    {
        try {
            videoElement.currentTime = time
        } catch (error) {
            console.error(`[VideoBG] Failed to set currentTime during ${context}:`, error)
        }
    }

    private safelyPlay(videoElement: HTMLVideoElement, context: string)
    {
        try {
            const playPromise = videoElement.play()

            if (playPromise && typeof playPromise.catch === 'function') {
                playPromise.catch((error: any) => {
                    console.error(`[VideoBG] Failed to ${context}:`, error)
                })
            }
        } catch (error) {
            console.error(`[VideoBG] Failed to ${context}:`, error)
        }
    }

    /**
     * Setup GSAP ScrollTrigger to control video playback
     */
    private setupScrollTrigger(videoElement: HTMLVideoElement)
    {
        if (!videoElement) {
            console.error('[VideoBG] Cannot set up ScrollTrigger without a video element')
            return
        }

        if (!this.metadataLoaded) {
            this.metadataLoaded = this.isMetadataReady(videoElement)
        }

        if (!this.metadataLoaded) {
            console.warn('[VideoBG] ScrollTrigger setup aborted: video metadata is not ready')
            this.verbose('ScrollTrigger setup aborted due to metadata not ready')
            return
        }

        this.resetVideoForScroll(videoElement)

        if (this.options.loop) {
            videoElement.loop = true
            this.verbose('Loop enabled for ScrollTrigger-driven playback')
        } else {
            videoElement.removeAttribute('loop')
            videoElement.loop = false
            this.verbose('Loop disabled for ScrollTrigger-driven playback')
        }

        if (this.options.speed !== 1) {
            videoElement.playbackRate = this.options.speed
            this.verbose('Playback rate adjusted', { playbackRate: videoElement.playbackRate })
        }

        const scrollConfig: any = {
            trigger: this.element,
            start: this.options.triggerStart,
            end: this.options.triggerEnd,
            markers: this.options.markers
        }
        this.verbose('Initial ScrollTrigger config created', {
            start: this.options.triggerStart,
            end: this.options.triggerEnd,
            markers: this.options.markers,
            pin: !!this.options.pin
        })

        if (this.options.pin) {
            scrollConfig.pin = true
            this.verbose('ScrollTrigger pin enabled')
        }

        const durationIsValid = this.hasValidDuration(videoElement)

        if (this.options.scrub) {
            if (!durationIsValid) {
                console.warn('[VideoBG] ScrollTrigger scrub setup aborted: invalid video duration')
                this.verbose('Scrub setup aborted; invalid duration', { duration: videoElement.duration })
                return
            }

            const duration = videoElement.duration
            const scrubValue = this.options.scrubSmooth > 0 ? this.options.scrubSmooth : true
            scrollConfig.scrub = scrubValue
            this.verbose('Scrub mode enabled', { scrubValue, duration })

            scrollConfig.onUpdate = (self) => {
                const clampedProgress = Math.min(Math.max(self.progress, 0), 1)
                this.safelySetCurrentTime(videoElement, clampedProgress * duration, 'update video time (ScrollTrigger scrub update)')

                if (!this.hasLoggedScrubUpdate) {
                    this.hasLoggedScrubUpdate = true
                    this.verbose('Received first scrub update', { progress: self.progress })
                }
            }

            this.safelyPause(videoElement, 'ScrollTrigger scrub mode')
            this.verbose('Video paused to allow scrub control')
        } else {
            scrollConfig.toggleActions = this.options.toggleActions

            const actions = this.options.toggleActions.split(' ')
            while (actions.length < 4) {
                actions.push('none')
            }
            this.verbose('Toggle actions parsed', { actions })

            const [onEnter, onLeave, onEnterBack, onLeaveBack] = actions

            scrollConfig.onEnter = () => this.handleVideoAction(videoElement, onEnter)
            scrollConfig.onLeave = () => this.handleVideoAction(videoElement, onLeave)
            scrollConfig.onEnterBack = () => this.handleVideoAction(videoElement, onEnterBack)
            scrollConfig.onLeaveBack = () => this.handleVideoAction(videoElement, onLeaveBack)

            if (this.options.playOnce) {
                let hasPlayed = false
                const originalOnEnter = scrollConfig.onEnter

                scrollConfig.onEnter = () => {
                    if (!hasPlayed) {
                        if (typeof originalOnEnter === 'function') {
                            originalOnEnter()
                        }
                        hasPlayed = true
                        this.verbose('playOnce enabled; onEnter executed first time only')
                    }
                }
            }
        }

        if (this.scrollTriggerInstance) {
            this.scrollTriggerInstance.kill()
            this.scrollTriggerInstance = null
            this.verbose('Existing ScrollTrigger instance killed before recreation')
        }

        try {
            this.scrollTriggerInstance = ScrollTrigger.create(scrollConfig)
            this.verbose('ScrollTrigger created successfully')
        } catch (error) {
            this.scrollTriggerInstance = null
            console.error('[VideoBG] Failed to create ScrollTrigger:', error)
            this.verbose('ScrollTrigger creation failed', { error })
        }
    }
    
    /**
     * Handle video actions based on GSAP toggleActions
     */
    private handleVideoAction(videoElement: HTMLVideoElement, action: string)
    {
        switch (action) {
            case 'play':
                this.safelyPlay(videoElement, 'play video (ScrollTrigger action: play)')
                break
            case 'pause':
                this.safelyPause(videoElement, 'ScrollTrigger action: pause')
                break
            case 'resume':
                this.safelyPlay(videoElement, 'resume video (ScrollTrigger action: resume)')
                break
            case 'reset':
                this.safelyPause(videoElement, 'ScrollTrigger action: reset')
                this.safelySetCurrentTime(videoElement, 0, 'reset video (ScrollTrigger)')
                break
            case 'restart':
                this.safelySetCurrentTime(videoElement, 0, 'restart video (ScrollTrigger)')
                this.safelyPlay(videoElement, 'restart video (ScrollTrigger action: restart)')
                break
            case 'complete':
                if (this.hasValidDuration(videoElement)) {
                    this.safelySetCurrentTime(videoElement, videoElement.duration, 'complete video (ScrollTrigger)')
                } else {
                    console.warn('[VideoBG] Cannot complete video; metadata not yet available')
                }
                this.safelyPause(videoElement, 'ScrollTrigger action: complete')
                break
            case 'reverse':
                this.safelyPause(videoElement, 'ScrollTrigger action: reverse')
                break
            case 'none':
            case '':
            case undefined:
                this.verbose('ScrollTrigger action: none (no operation)')
                break
            default:
                console.warn('[VideoBG] Unknown ScrollTrigger video action:', action)
                this.verbose('Unknown ScrollTrigger action encountered', { action })
        }
    }
    
    /**
     * Cleanup ScrollTrigger instance when module is destroyed
     */
    protected cleanup()
    {
        if (this.scrollTriggerInstance) {
            this.scrollTriggerInstance.kill()
            this.scrollTriggerInstance = null
            this.verbose('ScrollTrigger instance killed during cleanup')
        }

        this.hasLoggedScrubUpdate = false
        this.verbose('Cleanup complete; scrub logging reset')
    }

    public destroy()
    {
        this.verbose('Destroy called')
        this.cleanup()
        this.clearTrackedVideoListeners()
        this.videoElement = null
        this.metadataLoaded = false
        this.hasLoggedScrubUpdate = false
        this.verbose('Module state cleared during destroy')

        super.destroy()
    }

    private verbose(message: string, payload?: any)
    {
        if (payload !== undefined) {
            // console.log('[VideoBG]', message, payload)
        } else {
            // console.log('[VideoBG]', message)
        }
    }
}
