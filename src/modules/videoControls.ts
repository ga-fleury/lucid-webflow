// @ts-nocheck
import LucidModule from './LucidModule'
import gsap from 'gsap'
import type { RefRequirement } from './LucidModule'
import { LoadPlainVideo } from '@/utils/LoadPlainVideo'
import { videoControlsManager } from './videoControls/videoControlsManager'

export default class VideoControls extends LucidModule
{
    private static readonly stickyStylesId = 'lucid-video-controls-sticky-styles'
    private static stickyStylesInjected = false

    private active: boolean = false
    private played: boolean = false
    private loaded: boolean = false
    private paused: boolean = false
    private loadingPromise: Promise<void> | null = null
    private videoSrc: string | null = null
    private previewHover: boolean = false
    private previewTween: gsap.core.Tween | null = null
    private previewWasPlaying: boolean = false
    private previewInfoElement: HTMLElement | null = null
    private previewOverlayElement: HTMLElement | null = null
    private videoControlsElement: HTMLElement | null = null
    private previewInfoOriginalZIndex: string | null = null
    private previewInfoOriginalPosition: string | null = null
    private videoControlsOriginalOpacity: string | null = null
    private videoControlsOriginalPointerEvents: string | null = null
    private videoControlsOriginalZIndex: string | null = null
    private videoControlsVisibleOpacity: number | null = null
    private previewHoverStylesApplied: boolean = false
    private previewFadeTargets: HTMLElement[] = []
    private previewMetaTween: gsap.core.Tween | null = null
    private videoControlsTween: gsap.core.Tween | null = null
    private elementClickListenerAttached: boolean = false
    private currentBreakpoint: string | null = null
    private unregisterFromManager: (() => void) | null = null
    private initialTouchValue: number = 0
    private isDragging: boolean = false
    private stickyObserver: IntersectionObserver | null = null
    private stickyPlaceholder: HTMLElement | null = null
    private stickyEnabled: boolean = false
    private stickyPinned: boolean = false
    private lastIntersectionEntry: IntersectionObserverEntry | null = null
    private stickyLayoutRect: { width: number; height: number } | null = null
    private scrollSubscription: (() => void) | null = null
    private resizeSubscription: ((data: any) => void) | null = null
    private stickyState: 'inactive' | 'activating' | 'pinned' = 'inactive'
    private stickyPausedLock: boolean = false
    private stickyCloseButton: HTMLButtonElement | null = null
    private stickyCloseButtonListener: ((event: MouseEvent) => void) | null = null
    private trackedMilestones: Set<string> = new Set()

    constructor(element: HTMLElement, options: object)
    {
        super(element, options)
    }

    // standardizing the access to references using data-ref custom attribute instead of class query selectors
    protected get requiredRefs(): RefRequirement[]
    {
        return [
            { name: 'video', type: 'video', multiple: false, required: true },
            { name: 'source', type: 'source', multiple: false, required: true },
            { name: 'play', type: 'div', multiple: false, required: true },
            { name: 'pause', type: 'div', multiple: false, required: true },
            { name: 'mute', type: 'div', multiple: false, required: true },
            { name: 'input', type: 'input', multiple: false, required: true },
            { name: 'preview', type: 'div', multiple: false, required: true },
        ]
    }

    protected init()
    {
        const sourceElement = this.refs.source as HTMLElement | null
        const videoElement = this.refs.video as HTMLVideoElement | null

        let link: string | null = null

        if (sourceElement)
        {
            link = sourceElement.getAttribute('data-src') || sourceElement.getAttribute('src')
        }

        if (!link && videoElement)
        {
            link = videoElement.getAttribute('data-src') || videoElement.getAttribute('src')
        }

        this.videoSrc = link

        // Don't preload on mobile - wait for breakpoint detection
        // Preload will be triggered in framework:initialSize subscription for desktop only

        this.refs.play.addEventListener('mouseenter', () =>
        {
            if (link && !this.loaded)
            {
                void this.load(link)
            }
        })

        this.refs.preview.addEventListener('mouseenter', () =>
        {
            if (link && !this.loaded)
            {
                void this.load(link)
            }
        })

        this.previewInfoElement = this.element.querySelector('.video_preview-info') as HTMLElement | null
        this.previewOverlayElement = this.element.querySelector('.video_preview-overlay') as HTMLElement | null
        this.videoControlsElement = this.element.querySelector('.video_controls') as HTMLElement | null

        if (this.refs.video.loop)
        {
            this.refs.video.loop = false
        }

        if (this.refs.video.hasAttribute('loop'))
        {
            this.refs.video.removeAttribute('loop')
        }

        this.subscribe('framework:initialSize', (data) =>
        {
            const breakpoint = data?.breakpoint ?? null
            this.currentBreakpoint = breakpoint
            this.handleBreakpointChange(breakpoint)

            // Only preload on desktop (not mobile or tablet)
            if (link && breakpoint !== 'mobile' && breakpoint !== 'tablet')
            {
                this.preloadWhenPageReady(link)
            }

            if (breakpoint === 'mobile')
            {
                //desktop use this.refs.play element to handle click
                this.refs.play.addEventListener('click', this.handleElementClick)
                this.refs.pause.addEventListener('click', this.handleElementClick)
            }
            else
            {
                setTimeout(() =>
                {
                    this.element.addEventListener('click', this.handleElementClick)
                    this.element.addEventListener('mouseenter', this.handlePreviewEnter)
                    this.element.addEventListener('mouseleave', this.handlePreviewLeave)
                    this.element.style.cursor = 'pointer'
                }, 1000)
            }
        })

        this.refs.mute.addEventListener('click', () =>
        {
            this.refs.video.muted = !this.refs.video.muted
            this.refs.mute.classList.toggle('muted', this.refs.video.muted)
        })

        if (!this.scrollSubscription)
        {
            this.scrollSubscription = () => this.handleFrameworkScroll()
        }

        if (!this.resizeSubscription)
        {
            this.resizeSubscription = (data: any) => this.handleFrameworkResize(data)
        }

        this.subscribe('framework:scroll', this.scrollSubscription)
        this.subscribe('framework:resize', this.resizeSubscription)

        setTimeout(() =>
        {
            this.refs.video.addEventListener('ended', this.handleVideoEnded)

        }, 400)

        this.unregisterFromManager = videoControlsManager.register(this)
    }

    async load(link: string)
    {
        this.videoSrc = link

        if (this.loaded)
        {
            return
        }

        if (this.loadingPromise)
        {
            await this.loadingPromise
            return
        }

        this.loadingPromise = (async () =>
        {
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

            await this.refs.video.pause()

            await this.updateInput()
        })()

        try
        {
            await this.loadingPromise
        }
        finally
        {
            this.loadingPromise = null
        }
    }

    async updateInput()
    {
        this.refs.input.value = '0'
        this.refs.input.max = this.refs.video.duration.toString()
        
        // Re-enable the input if it was disabled
        this.refs.input.disabled = false

        // Remove any existing event listeners first to avoid duplicates
        this.refs.input.removeEventListener('input', this.handleInputChange)
        this.refs.input.removeEventListener('mousedown', this.handleInputMousedown)
        this.refs.input.removeEventListener('mouseup', this.handleInputMouseup)
        this.refs.input.removeEventListener('touchstart', this.handleInputTouchstart)
        this.refs.input.removeEventListener('touchend', this.handleInputTouchend)

        // Add event listeners
        this.refs.input.addEventListener('input', this.handleInputChange)
        this.refs.input.addEventListener('mousedown', this.handleInputMousedown)
        this.refs.input.addEventListener('mouseup', this.handleInputMouseup)
        this.refs.input.addEventListener('touchstart', this.handleInputTouchstart)
        this.refs.input.addEventListener('touchend', this.handleInputTouchend)

        this.refs.input.style.cursor = 'grab'

        this.refs.video.addEventListener('timeupdate', () => this.updateOnVideo())
    }

    updateOnVideo()
    {
        const progress = (this.refs.video.currentTime / this.refs.video.duration) * 100
        this.refs.input.value = this.refs.video.currentTime.toString()

        this.refs.input.parentElement.style.setProperty('--progress', progress)

        // Track playback milestones (25%, 50%, 75%, 100%)
        if (this.active && this.refs.video.duration > 0)
        {
            const milestones = ['25%', '50%', '75%', '100%']
            const milestoneThresholds = [25, 50, 75, 100]

            milestoneThresholds.forEach((threshold, index) =>
            {
                const milestone = milestones[index]
                if (progress >= threshold && !this.trackedMilestones.has(milestone))
                {
                    this.trackedMilestones.add(milestone)
                    const videoTitle = this.getVideoTitle()
                    const playerType = this.stickyPinned ? 'mini' : 'normal'
                    console.log('[VideoControls Mixpanel] Tracking Mixpanel event:', {
                        'video-title': videoTitle,
                        player_type: playerType,
                        milestone: milestone,
                    })
                    this.trackMixpanelEvent('Marketing Testimonial Video Playback', {
                        'video-title': videoTitle,
                        player_type: playerType,
                        milestone: milestone,
                    })
                }
            })
        }
    }

    private handleInputChange = (e: Event) =>
    {
        const target = e.target as HTMLInputElement
        
        // Don't process if input is disabled
        if (target.disabled) {
            return
        }
        
        this.refs.video.currentTime = Number.parseFloat(target.value)
        
        // Only show grabbing cursor if we're actually dragging and the value has changed
        if (this.isDragging && Math.abs(Number.parseFloat(target.value) - this.initialTouchValue) > 0.1) {
            this.refs.input.style.cursor = 'grabbing'
        }
    }

    private handleInputMousedown = (e: Event) =>
    {
        
        // Don't process if input is disabled
        const target = e.target as HTMLInputElement
        if (target.disabled) {
            return
        }
        
        // For desktop, always show grabbing cursor on mousedown
        this.refs.input.style.cursor = 'grabbing'
    }

    private handleInputMouseup = (e: Event) =>
    {
        
        // Don't process if input is disabled
        const target = e.target as HTMLInputElement
        if (target.disabled) {
            return
        }
        
        // Always reset cursor on mouseup
        this.refs.input.style.cursor = 'grab'
        this.isDragging = false
        this.initialTouchValue = 0
    }

    private handleInputTouchstart = (e: TouchEvent) =>
    {
        
        // Don't process if input is disabled
        const target = e.target as HTMLInputElement
        if (target.disabled) {
            return
        }
        
        // For iOS Safari, we'll be more conservative about cursor changes
        // Only change cursor when we're actually dragging/interacting with the slider
        // We'll let the input event handle the actual value changes
        if (target && target.type === 'range') {
            // Store the initial value to detect if user is actually scrubbing
            this.initialTouchValue = Number.parseFloat(target.value)
            this.isDragging = true
        }
    }

    private handleInputTouchend = (e: TouchEvent) =>
    {

        // Don't process if input is disabled
        const target = e.target as HTMLInputElement
        if (target.disabled) {
            return
        }

        // Reset cursor and dragging state on touchend
        this.refs.input.style.cursor = 'grab'
        this.isDragging = false
        this.initialTouchValue = 0
    }

    private handleFrameworkScroll(): void
    {
        if (!this.stickyEnabled)
        {
            return
        }

        if (!this.isStickyBreakpoint())
        {
            return
        }

        if (!this.active && !this.paused && !this.stickyPinned)
        {
            return
        }

        this.evaluateStickyState()
    }

    private handleFrameworkResize(data: any): void
    {
        const breakpoint = data?.breakpoint ?? null

        if (breakpoint !== this.currentBreakpoint)
        {
            this.currentBreakpoint = breakpoint
            this.handleBreakpointChange(breakpoint)
            return
        }

        if (!this.isStickyBreakpoint())
        {
            this.disableStickyMiniPlayer()
            return
        }

        this.enableStickyMiniPlayer()

        if (this.stickyPinned)
        {
            this.refreshStickyPlaceholderSize()
        }

        this.evaluateStickyState()
    }

    private toggle()
    {
        this.previewHover = false
        if (this.previewTween)
        {
            this.previewTween.kill()
            this.previewTween = null
        }
        this.resetPreviewHoverStyles()

        if (this.active)
        {
            this.paused = true
            // Pause behavior - keep video controls visible, maintain position
            if (!this.stickyPinned)
            {
                this.setMiniPlayerActive(false)
            }
            this.refs.video.pause()
            this.element.classList.remove('playing')
        }
        else
        {
            this.paused = false
            this.stickyPausedLock = false
            this.element.classList.add('playing')
            videoControlsManager.requestActivation(this)
            this.setPreviewMetaVisibility(false)
            this.setVideoControlsVisibility(true)
            
            // Re-enable the input when starting to play
            this.refs.input.disabled = false
            
            // Only reset progress bar when starting fresh, not when resuming from paused
            if (this.previewWasPlaying || !this.played)
            {
                this.refs.input.value = '0'
                this.refs.input.parentElement.style.setProperty('--progress', '0')
                // Reset milestone tracking when starting fresh playback
                this.trackedMilestones.clear()
            }
            
            // Re-add event listeners for the input
            this.refs.input.removeEventListener('input', this.handleInputChange)
            this.refs.input.removeEventListener('mousedown', this.handleInputMousedown)
            this.refs.input.removeEventListener('mouseup', this.handleInputMouseup)
            this.refs.input.removeEventListener('touchstart', this.handleInputTouchstart)
            this.refs.input.removeEventListener('touchend', this.handleInputTouchend)
            
            this.refs.input.addEventListener('input', this.handleInputChange)
            this.refs.input.addEventListener('mousedown', this.handleInputMousedown)
            this.refs.input.addEventListener('mouseup', this.handleInputMouseup)
            this.refs.input.addEventListener('touchstart', this.handleInputTouchstart)
            this.refs.input.addEventListener('touchend', this.handleInputTouchend)
            
            // Fade out preview and play button, play video from beginning
            const previewFadeTargets: HTMLElement[] = []
            if (this.refs.preview instanceof HTMLElement)
            {
                previewFadeTargets.push(this.refs.preview)
            }

            if (this.refs.play instanceof HTMLElement)
            {
                previewFadeTargets.push(this.refs.play)
            }

            if (previewFadeTargets.length)
            {
                gsap.to(previewFadeTargets, {
                    opacity: 0,
                    duration: 0.3,
                    pointerEvents: 'none',
                })
            }
            if (this.previewWasPlaying || !this.played)
            {
                this.refs.video.currentTime = 0
            }
            this.previewWasPlaying = false
            this.refs.video.muted = false
            this.refs.mute.classList.toggle('muted', this.refs.video.muted)
            this.refs.video.play()
        }

        this.active = !this.active

        this.played = true

        // Track video playback start
        if (this.active)
        {
            const videoTitle = this.getVideoTitle()
            const playerType = this.stickyPinned ? 'mini' : 'normal'

            console.log('[VideoControls Mixpanel] Tracking Mixpanel event:', {
                'video-title': videoTitle,
                player_type: playerType,
                milestone: 'start',
            })

            this.trackMixpanelEvent('Marketing Testimonial Video Playback', {
                'video-title': videoTitle,
                player_type: playerType,
                milestone: 'start',
            })
        }

        if (this.active)
        {
            if (this.isStickyBreakpoint())
            {
                this.enableStickyMiniPlayer()
                this.evaluateStickyState()
            }
        }
        else if (!this.stickyPinned || !this.paused)
        {
            this.setMiniPlayerActive(false)
        }
    }

    private resetToPreview()
    {
        this.previewHover = false
        if (this.previewTween)
        {
            this.previewTween.kill()
            this.previewTween = null
        }
        this.resetPreviewHoverStyles()

        this.setMiniPlayerActive(false)
        this.setPreviewMetaVisibility(true)
        this.setVideoControlsVisibility(false)
        this.refs.video.pause()
        this.refs.video.currentTime = 0
        // Fade in preview and play button, pause video
        this.element.classList.remove('playing')
        this.restoreInitialPreviewState()
        
        // Reset milestone tracking when resetting to preview
        this.trackedMilestones.clear()
        
        this.active = false
        this.played = true
        this.paused = false
        this.stickyPausedLock = false
    }

    public pauseFromManager(): void
    {
        if (!this.active)
        {
            return
        }

        this.toggle()
    }

    public playFromManager(): void
    {
        if (this.active || this.currentBreakpoint === 'mobile')
        {
            return
        }

        if (!this.loaded && this.videoSrc)
        {
            void this.load(this.videoSrc)
                .then(() =>
                {
                    if (!this.active && this.currentBreakpoint !== 'mobile')
                    {
                        this.toggle()
                    }
                })
                .catch(() =>
                {})

            return
        }

        this.toggle()
    }

    public isActive(): boolean
    {
        return this.active
    }

    private trackMixpanelEvent(eventName: string, properties?: Record<string, any>): void
    {
        if (typeof window === 'undefined')
        {
            return
        }

        // Check if Mixpanel is available (common patterns)
        const mixpanel = (window as any).mixpanel
        if (typeof mixpanel?.track === 'function')
        {
            mixpanel.track(eventName, properties)
        }
    }

    private getVideoTitle(): string
    {
        // Try to find .video-title within the element first
        const titleElement = this.element.querySelector('.video-title') as HTMLElement | null
        if (titleElement)
        {
            return titleElement.textContent?.trim() || ''
        }

        // Fallback: try to find it in the document
        const documentTitleElement = document.querySelector('.video-title') as HTMLElement | null
        if (documentTitleElement)
        {
            return documentTitleElement.textContent?.trim() || ''
        }

        return ''
    }

    public destroy(): void
    {
        if (this.refs?.video)
        {
            this.refs.video.removeEventListener('ended', this.handleVideoEnded)
        }

        this.removeStickyCloseButton()

        if (this.unregisterFromManager)
        {
            this.unregisterFromManager()
            this.unregisterFromManager = null
        }

        this.disableStickyMiniPlayer()
        this.removeStickyPlaceholder()
        this.scrollSubscription = null
        this.resizeSubscription = null

        super.destroy()
    }

    private handlePreviewEnter = () =>
    {
        if (this.active || this.previewHover || !this.videoSrc || this.paused)
        {
            return
        }

        this.previewHover = true
        this.applyPreviewHoverStyles()
        this.previewFadeTargets = []

        const startPreview = async () =>
        {
            await this.load(this.videoSrc)

            if (!this.previewHover || this.active)
            {
                return
            }

            this.refs.video.muted = true
            this.refs.video.currentTime = 0

            if (this.previewTween)
            {
                this.previewTween.kill()
                this.previewTween = null
            }

            const fadeTargets = this.getPreviewFadeTargets()

            if (fadeTargets.length)
            {
                this.previewFadeTargets = fadeTargets
                this.previewTween = gsap.to(fadeTargets, {
                    opacity: 0,
                    duration: 0.3,
                })
            }
            else
            {
                this.previewFadeTargets = []
            }

            try
            {
                await this.refs.video.play()
                this.previewWasPlaying = true
            }
            catch (error)
            {
                // Autoplay policies may block playback; ignore silently
            }
        }

        void startPreview()
    }

    private handlePreviewLeave = () =>
    {
        if (!this.previewHover)
        {
            return
        }

        this.previewHover = false
        this.resetPreviewHoverStyles()
        this.restoreInitialPreviewState()

        if (this.active)
        {
            return
        }

        if (this.previewTween)
        {
            this.previewTween.kill()
            this.previewTween = null
        }

        const fadeTargets = this.previewFadeTargets.length ? this.previewFadeTargets : this.getPreviewFadeTargets()

        if (fadeTargets.length)
        {
            this.previewTween = gsap.to(fadeTargets, {
                opacity: 1,
                duration: 0.3,
                onComplete: () =>
                {
                    if (this.active || this.previewHover)
                    {
                        return
                    }

                    this.refs.video.pause()
                    this.refs.video.currentTime = 0
                    this.previewTween = null
                    this.previewFadeTargets = []
                    this.previewWasPlaying = false
                },
            })
        }
        else
        {
            this.refs.video.pause()
            this.refs.video.currentTime = 0
            this.previewWasPlaying = false
            this.previewTween = null
            this.previewFadeTargets = []
        }
    }

    private ensurePreviewElements = () =>
    {
        if (!this.previewInfoElement)
        {
            this.previewInfoElement = this.element.querySelector('.video_preview-info') as HTMLElement | null
        }

        if (!this.videoControlsElement)
        {
            this.videoControlsElement = this.element.querySelector('.video_controls') as HTMLElement | null
        }

        if (!this.previewOverlayElement)
        {
            this.previewOverlayElement = this.element.querySelector('.video_preview-overlay') as HTMLElement | null
        }
    }

    private applyPreviewHoverStyles()
    {
        this.ensurePreviewElements()

        if (this.previewHoverStylesApplied)
        {
            return
        }

        if (this.previewInfoElement)
        {
            if (this.previewInfoOriginalZIndex === null)
            {
                this.previewInfoOriginalZIndex = this.previewInfoElement.style.zIndex || ''
            }

            if (this.previewInfoOriginalPosition === null)
            {
                this.previewInfoOriginalPosition = this.previewInfoElement.style.position || ''
            }

            let computedPosition = this.previewInfoElement.style.position
            if (typeof window !== 'undefined')
            {
                computedPosition = window.getComputedStyle(this.previewInfoElement).position
            }

            if (computedPosition === 'static')
            {
                this.previewInfoElement.style.position = 'relative'
            }

            this.previewInfoElement.style.zIndex = '10'
        }

        if (this.videoControlsElement)
        {
            if (this.videoControlsOriginalOpacity === null)
            {
                this.videoControlsOriginalOpacity = this.videoControlsElement.style.opacity || ''
            }

            if (this.videoControlsOriginalPointerEvents === null)
            {
                this.videoControlsOriginalPointerEvents = this.videoControlsElement.style.pointerEvents || ''
            }

            if (this.videoControlsOriginalZIndex === null)
            {
                this.videoControlsOriginalZIndex = this.videoControlsElement.style.zIndex || ''
            }

            if (this.videoControlsVisibleOpacity === null)
            {
                let computedOpacity = '1'
                if (typeof window !== 'undefined')
                {
                    computedOpacity = window.getComputedStyle(this.videoControlsElement).opacity
                }
                this.videoControlsVisibleOpacity = Number.parseFloat(computedOpacity) || 1
            }

            this.videoControlsElement.style.opacity = '0'
            this.videoControlsElement.style.pointerEvents = 'none'
        }

        this.previewHoverStylesApplied = true
    }

    private resetPreviewHoverStyles()
    {
        if (!this.previewHoverStylesApplied)
        {
            return
        }

        this.ensurePreviewElements()

        if (this.previewInfoElement)
        {
            if (this.previewInfoOriginalZIndex !== null)
            {
                if (this.previewInfoOriginalZIndex === '')
                {
                    this.previewInfoElement.style.removeProperty('z-index')
                }
                else
                {
                    this.previewInfoElement.style.zIndex = this.previewInfoOriginalZIndex
                }
            }

            if (this.previewInfoOriginalPosition !== null)
            {
                if (this.previewInfoOriginalPosition === '')
                {
                    this.previewInfoElement.style.removeProperty('position')
                }
                else
                {
                    this.previewInfoElement.style.position = this.previewInfoOriginalPosition
                }
            }
        }

        if (this.videoControlsElement)
        {
            if (this.videoControlsTween)
            {
                this.videoControlsTween.kill()
                this.videoControlsTween = null
            }

            if (this.active)
            {
                if (this.videoControlsOriginalOpacity !== null)
                {
                    if (this.videoControlsOriginalOpacity === '')
                    {
                        this.videoControlsElement.style.removeProperty('opacity')
                    }
                    else
                    {
                        this.videoControlsElement.style.opacity = this.videoControlsOriginalOpacity
                    }
                }
                else
                {
                    this.videoControlsElement.style.removeProperty('opacity')
                }

                if (this.videoControlsOriginalPointerEvents !== null)
                {
                    if (this.videoControlsOriginalPointerEvents === '')
                    {
                        this.videoControlsElement.style.removeProperty('pointer-events')
                    }
                    else
                    {
                        this.videoControlsElement.style.pointerEvents = this.videoControlsOriginalPointerEvents
                    }
                }
                else
                {
                    this.videoControlsElement.style.removeProperty('pointer-events')
                }

                if (this.videoControlsOriginalZIndex !== null)
                {
                    if (this.videoControlsOriginalZIndex === '')
                    {
                        this.videoControlsElement.style.removeProperty('z-index')
                    }
                    else
                    {
                        this.videoControlsElement.style.zIndex = this.videoControlsOriginalZIndex
                    }
                }
                else
                {
                    this.videoControlsElement.style.removeProperty('z-index')
                }
            }
            else
            {
                this.videoControlsElement.style.opacity = '0'
                this.videoControlsElement.style.pointerEvents = 'none'
            }
        }

        this.previewHoverStylesApplied = false
    }

    private getPreviewFadeTargets(): HTMLElement[]
    {
        const previewElement = this.refs.preview as HTMLElement | null

        if (!previewElement)
        {
            return []
        }

        const infoElement = previewElement.querySelector('.video_preview-info') as HTMLElement | null
        const overlayElement = previewElement.querySelector('.video_preview-overlay') as HTMLElement | null
        const targets: HTMLElement[] = []
        const shouldSkip = (reference: HTMLElement | null, node: HTMLElement) =>
        {
            if (!reference)
            {
                return false
            }

            return node === reference || node.contains(reference) || reference.contains(node)
        }

        previewElement.childNodes.forEach((child) =>
        {
            if (!(child instanceof HTMLElement))
            {
                return
            }

            if (shouldSkip(infoElement, child) || shouldSkip(overlayElement, child))
            {
                return
            }

            targets.push(child)
        })

        if (!targets.length && !infoElement)
        {
            targets.push(previewElement)
        }

        return targets
    }

    private restoreInitialPreviewState()
    {
        const previewElement = this.refs.preview as HTMLElement | null

        const combinedTargets = new Set<HTMLElement>()

        if (this.previewTween)
        {
            this.previewTween.kill()
            this.previewTween = null
        }

        this.previewFadeTargets.forEach((element) =>
        {
            combinedTargets.add(element)
        })

        const fallbackTargets = this.getPreviewFadeTargets()
        fallbackTargets.forEach((element) =>
        {
            combinedTargets.add(element)
        })

        if (previewElement)
        {
            combinedTargets.add(previewElement)
        }

        if (this.refs.play instanceof HTMLElement)
        {
            combinedTargets.add(this.refs.play)
        }

        const targets = Array.from(combinedTargets)

        if (!targets.length)
        {
            if (previewElement)
            {
                previewElement.style.opacity = '1'
                previewElement.style.pointerEvents = 'auto'
            }

            if (this.refs.play instanceof HTMLElement)
            {
                this.refs.play.style.opacity = '1'
                this.refs.play.style.pointerEvents = 'auto'
            }

            this.previewFadeTargets = []
            this.previewTween = null
        }
        else
        {
            this.previewTween = gsap.to(targets, {
                opacity: 1,
                duration: 0.3,
                onStart: () =>
                {
                    targets.forEach((element) =>
                    {
                        element.style.pointerEvents = 'auto'
                    })
                },
                onComplete: () =>
                {
                    this.previewTween = null
                    this.previewFadeTargets = []
                },
            })
        }

        // Ensure the preview overlay and info are visible
        this.setPreviewMetaVisibility(true)

        this.previewWasPlaying = false
    }

    private handleVideoEnded = (): void =>
    {

        // Reset input to beginning and disable it
        this.refs.input.value = '0'
        this.refs.input.parentElement.style.setProperty('--progress', '0')
        this.refs.input.disabled = true
        
        // Remove event listeners to prevent further interaction
        this.refs.input.removeEventListener('input', this.handleInputChange)
        this.refs.input.removeEventListener('mousedown', this.handleInputMousedown)
        this.refs.input.removeEventListener('mouseup', this.handleInputMouseup)
        this.refs.input.removeEventListener('touchstart', this.handleInputTouchstart)
        this.refs.input.removeEventListener('touchend', this.handleInputTouchend)
        if (!this.active)
        {
            return
        }

        // Reset milestone tracking when video ends
        this.trackedMilestones.clear()

        const shouldAutoAdvance = this.currentBreakpoint !== 'mobile'

        // Always reset the ended video back to its initial preview state
        this.resetToPreview()

        if (!shouldAutoAdvance)
        {
            return
        }

        videoControlsManager.playNext(this)
    }

    private handleElementClick = (event: MouseEvent) =>
    {
        if (event.defaultPrevented)
        {
            return
        }
        const target = event.target as HTMLElement | null

        if (!target || this.shouldIgnoreElementToggle(target))
        {
            return
        }
        this.handleToggleClick(event)
    }

    private shouldIgnoreElementToggle(target: HTMLElement): boolean
    {
        const playElement = this.refs.play as HTMLElement | null
        const pauseElement = this.refs.pause as HTMLElement | null
        const muteElement = this.refs.mute as HTMLElement | null
        const inputElement = this.refs.input as HTMLElement | null
        const isWithin = (element: HTMLElement | null) => (element ? element.contains(target) : false)
        const isPlayOrPause = isWithin(playElement) || isWithin(pauseElement)

        if (isWithin(muteElement) || isWithin(inputElement))
        {
            return true
        }

        if (!isPlayOrPause && target.closest('.video_controls'))
        {
            return true
        }

        if (target.closest('button, a, label, textarea, select, input, [data-prevent-video-toggle]'))
        {
            return true
        }

        return false
    }

    private handleToggleClick = (event?: MouseEvent) =>
    {
        if (event)
        {
            event.preventDefault()
            event.stopPropagation()
        }

        // On mobile, ensure video is loaded before toggling
        if (this.currentBreakpoint === 'mobile' && !this.active && !this.loaded && this.videoSrc)
        {
            // Load the video first, then toggle
            // We need to maintain user gesture context, so we can't await here
            // Instead, we'll load and then play when ready
            void this.load(this.videoSrc).then(() =>
            {
                // After load completes, check if video is ready to play
                if (this.refs.video.readyState >= 2) // HAVE_CURRENT_DATA
                {
                    this.toggle()
                }
                else
                {
                    // Wait for video to be ready, then toggle
                    const playWhenReady = () =>
                    {
                        if (this.refs.video.readyState >= 2)
                        {
                            this.toggle()
                        }
                        else
                        {
                            this.refs.video.addEventListener('canplay', playWhenReady, { once: true })
                        }
                    }
                    playWhenReady()
                }
            })
            return
        }

        this.toggle()
    }

    private setVideoControlsVisibility(visible: boolean)
    {
        this.ensurePreviewElements()

        if (!this.videoControlsElement)
        {
            return
        }

        if (this.videoControlsTween)
        {
            this.videoControlsTween.kill()
            this.videoControlsTween = null
        }

        const targetOpacity = visible ? (this.videoControlsVisibleOpacity ?? 1) : 0

        const shouldDisablePointerEvents = !visible && this.currentBreakpoint !== 'mobile'

        const restorePointerEvents = () =>
        {
            if (this.videoControlsOriginalPointerEvents !== null)
            {
                if (this.videoControlsOriginalPointerEvents === '')
                {
                    this.videoControlsElement.style.removeProperty('pointer-events')
                }
                else
                {
                    this.videoControlsElement.style.pointerEvents = this.videoControlsOriginalPointerEvents
                }
            }
            else
            {
                this.videoControlsElement.style.removeProperty('pointer-events')
            }
        }

        if (visible)
        {
            restorePointerEvents()
            this.videoControlsElement.style.zIndex = '20'
        }
        else
        {
            if (shouldDisablePointerEvents)
            {
                this.videoControlsElement.style.pointerEvents = 'none'
            }
            else
            {
                restorePointerEvents()
            }

            if (this.videoControlsOriginalZIndex !== null)
            {
                if (this.videoControlsOriginalZIndex === '')
                {
                    this.videoControlsElement.style.removeProperty('z-index')
                }
                else
                {
                    this.videoControlsElement.style.zIndex = this.videoControlsOriginalZIndex
                }
            }
            else
            {
                this.videoControlsElement.style.removeProperty('z-index')
            }
        }

        this.videoControlsTween = gsap.to(this.videoControlsElement, {
            opacity: targetOpacity,
            duration: 0.3,
            onComplete: () =>
            {
                if (visible)
                {
                    if (this.videoControlsOriginalOpacity !== null)
                    {
                        if (this.videoControlsOriginalOpacity === '')
                        {
                            this.videoControlsElement.style.removeProperty('opacity')
                        }
                        else
                        {
                            this.videoControlsElement.style.opacity = this.videoControlsOriginalOpacity
                        }
                    }
                    else
                    {
                        this.videoControlsElement.style.removeProperty('opacity')
                    }
                }

                this.videoControlsTween = null
            },
        })
    }

    private setPreviewMetaVisibility(visible: boolean)
    {
        this.ensurePreviewElements()

        const elements = [this.previewInfoElement, this.previewOverlayElement].filter(
            (element): element is HTMLElement => Boolean(element)
        )

        if (!elements.length)
        {
            return
        }

        if (this.previewMetaTween)
        {
            this.previewMetaTween.kill()
            this.previewMetaTween = null
        }

        if (visible)
        {
            gsap.set(elements, { clearProps: 'pointer-events' })
        }
        else
        {
            gsap.set(elements, { pointerEvents: 'none' })
        }

        this.previewMetaTween = gsap.to(elements, {
            opacity: visible ? 1 : 0,
            duration: 0.3,
            onComplete: () =>
            {
                if (visible)
                {
                    gsap.set(elements, { clearProps: 'pointer-events' })
                }

                this.previewMetaTween = null
            },
        })
    }

    private handleBreakpointChange(breakpoint: string | null)
    {
        if (!this.isStickyBreakpoint(breakpoint))
        {
            this.disableStickyMiniPlayer()
            return
        }

        this.enableStickyMiniPlayer()
        this.evaluateStickyState()
    }

    private static ensureStickyStyles()
    {
        if (typeof document === 'undefined')
        {
            return
        }

        if (VideoControls.stickyStylesInjected)
        {
            return
        }

        if (document.getElementById(VideoControls.stickyStylesId))
        {
            VideoControls.stickyStylesInjected = true
            return
        }

        const css = `
.video-controls__placeholder {
    display: block;
    width: 100%;
    height: 0;
    margin: 0;
    padding: 0;
    pointer-events: none;
}

.video-controls--floating {
    position: fixed;
    left: 32px !important;
    width: 150px;
    z-index: 1200;
    margin: 0 !important;
    pointer-events: auto;
    box-shadow: 0 16px 48px rgba(16, 24, 40, 0.24);
    border-radius: 16px;
    overflow: hidden;
    background: var(--background-colors--background-01, #000);
    aspect-ratio: 9 / 16;
    bottom: 32px !important;
    top: auto !important;
}

.video-controls--floating .video_preview,
.video-controls--floating .video_controls,
.video-controls--floating video {
    border-radius: 0;
}

.video-controls--floating video {
    width: 100%;
    height: auto;
}

.video-controls__close {
    position: absolute;
    top: 12px;
    right: 12px;
    width: 26px;
    height: 26px;
    border: none;
    border-radius: 9999px;
    background: rgba(15, 23, 42, 0.55);
    color: #fff;
    display: flex;
    align-items: center;
    justify-content: center;
    cursor: pointer;
    transition: opacity 0.2s ease;
    opacity: 0;
    pointer-events: none;
    padding: 0;
    z-index: 2;
}

.video-controls__close svg {
    width: 14px;
    height: 14px;
}

.video-controls__close:hover {
    background: rgba(15, 23, 42, 0.84);
}

.video-controls--floating .video-controls__close {
    opacity: 1;
    pointer-events: auto;
}
`

        const styleElement = document.createElement('style')
        styleElement.id = VideoControls.stickyStylesId
        styleElement.textContent = css
        document.head.appendChild(styleElement)
        VideoControls.stickyStylesInjected = true
    }

    private isStickyBreakpoint(breakpoint: string | null = this.currentBreakpoint): boolean
    {
        if (!breakpoint)
        {
            return false
        }

        return breakpoint !== 'mobile' && breakpoint !== 'tablet'
    }

    private enableStickyMiniPlayer()
    {
        VideoControls.ensureStickyStyles()

        if (this.stickyEnabled)
        {
            return
        }

        if (typeof window === 'undefined' || !('IntersectionObserver' in window))
        {
            return
        }

        this.ensureStickyCloseButton()

        const observer = new IntersectionObserver(this.handleStickyIntersection, {
            threshold: [0, 0.25, 0.5, 0.75, 1],
        })

        observer.observe(this.element)
        this.stickyObserver = observer
        this.stickyEnabled = true
    }

    private disableStickyMiniPlayer()
    {
        if (this.stickyObserver)
        {
            this.stickyObserver.disconnect()
            this.stickyObserver = null
        }

        if (this.stickyEnabled)
        {
            this.setMiniPlayerActive(false)
        }

        this.stickyEnabled = false
        this.lastIntersectionEntry = null
        this.removeStickyPlaceholder()
        this.stickyPausedLock = false
        this.updateStickyCloseButtonVisibility(false)
    }

    private handleStickyIntersection = (entries: IntersectionObserverEntry[]) =>
    {
        if (!entries.length)
        {
            return
        }

        const entry = entries[entries.length - 1]

        if (!this.stickyEnabled)
        {
            return
        }

        if (this.stickyPinned)
        {
            this.lastIntersectionEntry = null
            return
        }

        this.lastIntersectionEntry = entry

        if (this.stickyPausedLock && !this.active)
        {
            this.stickyState = 'inactive'
            return
        }

        const shouldActivate = this.shouldActivateSticky(entry)

        if (shouldActivate)
        {
            this.stickyState = 'activating'
            this.setMiniPlayerActive(true)
            return
        }

        if (this.stickyState === 'activating')
        {
            return
        }

        this.setMiniPlayerActive(false)
    }

    private shouldActivateSticky(entry: IntersectionObserverEntry): boolean
    {
        if (!this.active && !this.paused)
        {
            return false
        }

        if (this.stickyPausedLock && !this.active)
        {
            return false
        }

        if (!entry)
        {
            return false
        }

        if (typeof window === 'undefined')
        {
            return false
        }

        const rect = entry.boundingClientRect
        const viewportHeight = window.innerHeight || document.documentElement.clientHeight || 0

        const aboveViewport = rect.bottom <= 0
        const belowViewport = rect.top >= viewportHeight
        const partiallyOutside = rect.top < 0 || rect.bottom > viewportHeight
        const mostlyHidden = entry.intersectionRatio <= 0.6

        if (aboveViewport || belowViewport)
        {
            return true
        }

        return partiallyOutside && mostlyHidden
    }

    private shouldReleaseSticky(): boolean
    {
        if (!this.stickyPinned)
        {
            return false
        }

        if (!this.stickyPlaceholder || typeof window === 'undefined')
        {
            return false
        }

        const rect = this.stickyPlaceholder.getBoundingClientRect()
        const viewportHeight = window.innerHeight || document.documentElement.clientHeight || 0

        const intersectsViewport = rect.top < viewportHeight && rect.bottom > 0

        if (!intersectsViewport)
        {
            return false
        }

        const visibleHeight = Math.min(rect.bottom, viewportHeight) - Math.max(rect.top, 0)
        const positiveHeight = Math.max(rect.height, 1)

        const coverageNeeded = Math.min(positiveHeight * 0.6, viewportHeight * 0.5)
        const topWithinBounds = rect.top >= -32
        const bottomWithinBounds = rect.bottom <= viewportHeight + 32

        return (visibleHeight >= coverageNeeded) || (topWithinBounds && bottomWithinBounds)
    }

    private setMiniPlayerActive(active: boolean)
    {
        if (!this.stickyEnabled)
        {
            active = false
        }

        const wasPinned = this.stickyPinned

        if (this.stickyPinned === active)
        {
            if (!active)
            {
                this.stickyState = 'inactive'
                if (!this.paused)
                {
                    this.stickyPausedLock = false
                }
            }
            return
        }

        if (active)
        {
            const rect = this.element.getBoundingClientRect()
            this.stickyLayoutRect = {
                width: rect.width,
                height: rect.height,
            }

            this.ensureStickyPlaceholder()
            this.refreshStickyPlaceholderSize()
            this.element.classList.add('video-controls--floating')
            this.stickyPinned = true
            this.lastIntersectionEntry = null
            this.stickyState = 'pinned'
            this.stickyPausedLock = false
            this.updateStickyCloseButtonVisibility(true)
        }
        else
        {
            this.element.classList.remove('video-controls--floating')
            this.resetStickyPlaceholder()
            this.stickyPinned = false
            this.stickyLayoutRect = null
            this.lastIntersectionEntry = null
            this.stickyState = 'inactive'
            if (wasPinned && this.paused)
            {
                this.stickyPausedLock = true
            }
            else if (!this.paused)
            {
                this.stickyPausedLock = false
            }
            this.updateStickyCloseButtonVisibility(false)
        }
    }

    private ensureStickyPlaceholder()
    {
        if (!this.element.parentElement)
        {
            return
        }

        if (!this.stickyPlaceholder)
        {
            const placeholder = document.createElement('div')
            placeholder.className = 'video-controls__placeholder'
            placeholder.setAttribute('aria-hidden', 'true')
            placeholder.style.display = 'block'
            placeholder.style.width = '100%'
            placeholder.style.height = '0'
            placeholder.style.margin = '0'
            placeholder.style.padding = '0'
            placeholder.style.pointerEvents = 'none'

            this.element.parentElement.insertBefore(placeholder, this.element)
            this.stickyPlaceholder = placeholder
            return
        }

        if (!this.stickyPlaceholder.parentElement)
        {
            this.element.parentElement.insertBefore(this.stickyPlaceholder, this.element)
        }
    }

    private refreshStickyPlaceholderSize()
    {
        this.ensureStickyPlaceholder()

        if (!this.stickyPlaceholder)
        {
            return
        }

        if (typeof window === 'undefined')
        {
            return
        }

        const sourceRect = this.lastIntersectionEntry?.boundingClientRect || this.element.getBoundingClientRect()
        const layoutRect = this.stickyLayoutRect || {
            width: sourceRect.width,
            height: sourceRect.height,
        }
        const computedStyles = window.getComputedStyle(this.element)

        if (layoutRect.width)
        {
            this.stickyPlaceholder.style.width = `${layoutRect.width}px`
        }
        else
        {
            this.stickyPlaceholder.style.removeProperty('width')
        }

        this.stickyPlaceholder.style.height = `${layoutRect.height}px`
        this.stickyPlaceholder.style.marginTop = computedStyles.marginTop
        this.stickyPlaceholder.style.marginBottom = computedStyles.marginBottom
        this.stickyPlaceholder.style.marginLeft = computedStyles.marginLeft
        this.stickyPlaceholder.style.marginRight = computedStyles.marginRight
        this.stickyPlaceholder.style.display = 'block'
        this.stickyPlaceholder.style.pointerEvents = 'none'
    }

    private resetStickyPlaceholder()
    {
        if (!this.stickyPlaceholder)
        {
            return
        }

        this.stickyPlaceholder.style.height = '0'
        this.stickyPlaceholder.style.marginTop = '0'
        this.stickyPlaceholder.style.marginBottom = '0'
        this.stickyPlaceholder.style.marginLeft = '0'
        this.stickyPlaceholder.style.marginRight = '0'
        this.stickyPlaceholder.style.width = '100%'
        this.stickyPlaceholder.style.display = 'block'
        this.stickyPlaceholder.style.pointerEvents = 'none'
    }

    private removeStickyPlaceholder()
    {
        if (!this.stickyPlaceholder)
        {
            return
        }

        if (this.stickyPlaceholder.parentElement)
        {
            this.stickyPlaceholder.parentElement.removeChild(this.stickyPlaceholder)
        }

        this.stickyPlaceholder = null
        this.stickyState = 'inactive'
    }

    private evaluateStickyState()
    {
        if (!this.stickyEnabled)
        {
            return
        }

        if (!this.active && !this.paused)
        {
            if (this.stickyPinned)
            {
                this.setMiniPlayerActive(false)
            }
            this.stickyPausedLock = false
            return
        }

        if (this.stickyPinned)
        {
            if (this.shouldReleaseSticky())
            {
                this.setMiniPlayerActive(false)
            }
            return
        }

        if (this.stickyPausedLock && !this.active)
        {
            if (this.stickyState === 'activating')
            {
                this.stickyState = 'inactive'
            }
            return
        }

        if (this.stickyState === 'activating')
        {
            if (this.shouldReleaseSticky())
            {
                this.stickyState = 'inactive'
                this.setMiniPlayerActive(false)
            }
            return
        }

        if (this.lastIntersectionEntry)
        {
            const shouldActivate = this.shouldActivateSticky(this.lastIntersectionEntry)
            if (shouldActivate)
            {
                this.stickyState = 'activating'
                this.setMiniPlayerActive(true)
            }
            else
            {
                this.setMiniPlayerActive(false)
            }
            return
        }

        if (typeof window === 'undefined')
        {
            this.setMiniPlayerActive(false)
            return
        }

        const rect = this.element.getBoundingClientRect()
        const viewportHeight = window.innerHeight || document.documentElement.clientHeight || 0
        const threshold = Math.min(120, Math.max(rect.height * 0.25, 48))
        const aboveViewport = rect.bottom <= 0
        const belowViewport = rect.top >= viewportHeight
        const outsideByThreshold = rect.top < -threshold || rect.bottom > viewportHeight + threshold

        const shouldActivate = aboveViewport || belowViewport || outsideByThreshold

        if (shouldActivate)
        {
            this.stickyState = 'activating'
            this.setMiniPlayerActive(true)
        }
        else
        {
            this.setMiniPlayerActive(false)
        }
    }

    private preloadWhenPageReady(link: string)
    {
        if (this.loaded)
        {
            return
        }

        // Don't preload on mobile or tablet
        if (this.currentBreakpoint === 'mobile' || this.currentBreakpoint === 'tablet')
        {
            return
        }

        const startPreload = () =>
        {
            if (!this.loaded)
            {
                void this.load(link)
            }
        }

        if (document.readyState === 'complete')
        {
            startPreload()
        }
        else
        {
            window.addEventListener('load', startPreload, { once: true })
        }
    }

    private ensureStickyCloseButton()
    {
        if (!this.stickyCloseButton)
        {
            const button = document.createElement('button')
            button.type = 'button'
            button.className = 'video-controls__close'
            button.setAttribute('aria-label', 'Close video')
            button.setAttribute('data-prevent-video-toggle', 'true')
            button.innerHTML = `
<svg viewBox="0 0 14 14" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M3 3L11 11M11 3L3 11" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>
</svg>`
            this.stickyCloseButtonListener = (event: MouseEvent) => this.handleStickyCloseClick(event)
            button.addEventListener('click', this.stickyCloseButtonListener)
            button.addEventListener('mousedown', (event) => event.stopPropagation())
            button.addEventListener('mouseup', (event) => event.stopPropagation())
            button.addEventListener('touchstart', (event) => event.stopPropagation(), { passive: true })
            button.addEventListener('touchend', (event) => event.stopPropagation(), { passive: true })
            this.element.appendChild(button)
            this.stickyCloseButton = button
        }
    }

    private updateStickyCloseButtonVisibility(visible: boolean)
    {
        if (!this.stickyCloseButton)
        {
            return
        }

        this.stickyCloseButton.hidden = !visible
    }

    private removeStickyCloseButton()
    {
        if (!this.stickyCloseButton)
        {
            return
        }

        if (this.stickyCloseButtonListener)
        {
            this.stickyCloseButton.removeEventListener('click', this.stickyCloseButtonListener)
            this.stickyCloseButtonListener = null
        }

        this.stickyCloseButton.remove()
        this.stickyCloseButton = null
    }

    private handleStickyCloseClick(event: MouseEvent)
    {
        event.preventDefault()
        event.stopPropagation()

        this.resetToPreview()
        this.stickyPausedLock = true
        this.stickyState = 'inactive'
        this.updateStickyCloseButtonVisibility(false)
    }
}
