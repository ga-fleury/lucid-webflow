import LucidModule from './LucidModule'
import type { RefRequirement, OptionDefinition } from './LucidModule'
import gsap from 'gsap'

// YouTube API type declarations
declare global
{
    interface Window
    {
        YT: any
        onYouTubeIframeAPIReady?: () => void
        youtubeInstances?: CustomYoutube[]
    }
}

export default class CustomYoutube extends LucidModule
{
    private created: boolean = false
    private playerId: string = ''
    private playerContainer: HTMLElement | null = null
    private player: any = null
    private videoId: string | null = null
    private youtubeTHumb: HTMLElement | null = null
    private playButton: HTMLElement | null = null
    private previewVideo: HTMLVideoElement | null = null
    private playerConfig: {
        width: string
        height: string
        autoplay: boolean
        controls: boolean
        mute: boolean
        loop: boolean
    } = {
        width: '100%',
        height: '100%',
        autoplay: false,
        controls: false,
        mute: false, // Default to unmuted
        loop: true,
    }

    constructor(element: HTMLElement, options: object)
    {
        // Collect options from data-youtube-link and data-mp4-link attributes
        // (in addition to standard data-options-* attributes handled by parent)
        const directOptions: Record<string, any> = { ...options }
        
        // Check for direct data attributes (for backwards compatibility)
        const youtubeLink = element.getAttribute('data-youtube-link')
        const mp4Link = element.getAttribute('data-mp4-link')
        const aspectRatio = element.getAttribute('data-aspect-ratio')
        const maxWidth = element.getAttribute('data-max-width')
        
        if (youtubeLink && !directOptions.youtubeLink) {
            directOptions.youtubeLink = youtubeLink
        }
        if (mp4Link && !directOptions.mp4Link) {
            directOptions.mp4Link = mp4Link
        }
        if (aspectRatio && !directOptions.aspectRatio && !directOptions['aspect-ratio']) {
            directOptions['aspect-ratio'] = aspectRatio
        }
        if (maxWidth && !directOptions.maxWidth && !directOptions['max-width']) {
            directOptions['max-width'] = maxWidth
        }
        
        super(element, directOptions)
        
        // Set position relative for absolutely positioned children (thumbnail, player, play button)
        element.style.position = 'relative'
        
        // Add rounded corners to the main element
        element.style.borderRadius = '0.75rem'
        element.style.overflow = 'hidden'
        
        // Set responsive width and height
        this.setupResponsiveSizing()
    }

    protected get requiredRefs(): RefRequirement[]
    {
        return []
    }

    protected get optionDefinitions(): OptionDefinition[]
    {
        return [
            {
                name: 'mp4-link',
                type: 'string',
                default: '',
                description: 'Mp4 Link (URL to preview video)',
            },
            {
                name: 'youtube-link',
                type: 'string',
                default: 'https://www.youtube.com/watch?v=delGbGTkqZg',
                description: 'YouTube Link',
            },
            {
                name: 'width',
                type: 'string',
                default: '100%',
            },
            {
                name: 'height',
                type: 'string',
                default: '100%',
            },
            {
                name: 'aspect-ratio',
                type: 'string',
                default: '16/9',
                description: 'Aspect ratio for responsive sizing (e.g., "16/9", "4/3", "1/1")',
            },
            {
                name: 'max-width',
                type: 'string',
                default: '100%',
                description: 'Maximum width of the video player',
            },
            {
                name: 'autoplay',
                type: 'string',
                default: 'true',
            },
            {
                name: 'controls',
                type: 'string',
                default: 'true', // Show YouTube player controls by default
            },
            {
                name: 'loop',
                type: 'string',
                default: 'true',
            },
            {
                name: 'mute',
                type: 'string',
                default: 'false', // Default to unmuted
                description: 'Whether to mute the video by default',
            },
            {
                name: 'show-related',
                type: 'string',
                default: 'false', // Default to hide related videos
                description: 'Whether to show related videos at the end (false = only same channel, true = all channels)',
            },
        ]
    }

    /**
     * Sets up responsive sizing for the video player
     */
    private setupResponsiveSizing()
    {
        // Get width option or default to 100%
        const width = String(this.options.width || '100%')
        this.element.style.width = width
        
        // Get max-width option
        const maxWidth = String(this.options.maxWidth || this.options['max-width'] || '100%')
        this.element.style.maxWidth = maxWidth
        
        // Get aspect ratio option (default to 16:9 for video)
        const aspectRatio = String(this.options.aspectRatio || this.options['aspect-ratio'] || '16/9')
        
        // Set height based on aspect ratio for responsive behavior
        // If height is explicitly set and not 100%, use that instead
        const height = String(this.options.height || '100%')
        
        if (height === '100%' || !height) {
            // Use aspect-ratio for responsive height
            this.element.style.aspectRatio = aspectRatio
            this.element.style.height = 'auto'
        } else {
            // Use explicit height
            this.element.style.height = height
        }
        
        // Ensure the element is responsive on mobile
        this.element.style.display = 'block'
    }

    /**
     * Initializes the module by finding elements and binding events.
     */
    protected init()
    {
        // Extract video ID
        const youtubeUrl = this.options.youtubeLink as string
        this.videoId = this.extractVideoId(youtubeUrl)

        if (!this.videoId)
        {
            console.warn('[CustomYoutube] Failed to extract videoId from URL:', youtubeUrl)
            return
        }

        // Set up player configuration from options
        // Convert string options to proper types
        const parseBoolean = (value: any): boolean => {
            if (typeof value === 'boolean') return value
            if (typeof value === 'string') {
                return value === 'true' || value === '1'
            }
            return !!value
        }
        
        // For controls, default to true unless explicitly set to 'false'
        const controlsValue = this.options.controls
        const controlsDefault = controlsValue === undefined || controlsValue === null ? 'true' : controlsValue
        const controlsParsed = parseBoolean(controlsDefault)
        
       
        
        // For mute, default to false unless explicitly set to 'true'
        const muteValue = this.options.mute
        const muteDefault = muteValue === undefined || muteValue === null ? 'false' : muteValue
        const muteParsed = parseBoolean(muteDefault)
        
    
        
        this.playerConfig = {
            width: String(this.options.width || '100%'),
            height: String(this.options.height || '100%'),
            autoplay: parseBoolean(this.options.autoplay),
            controls: controlsParsed, // Default to true for controls
            mute: muteParsed, // Default to false (unmuted)
            loop: parseBoolean(this.options.loop),
        }

        // Create container for the iframe
        this.createPlayerContainer()

        // Add toggle play/pause listener on the entire container (simple like working version)
        this.element.addEventListener('click', () => {
            if (this.player && this.player.getPlayerState) {
                const state = this.player.getPlayerState()
                if (state === window.YT.PlayerState.PLAYING) {
                    this.pause()
                } else {
                    this.play()
                    if (this.youtubeTHumb) {
                        gsap.to(this.youtubeTHumb, { autoAlpha: 0, duration: 0.5 })
                    }
                }
            } else {
            }
        })

        // Load YouTube API if not already loaded
        if (window.YT && window.YT.Player)
        {
            this.createPlayer()
        }
        else
        {
            this.loadYouTubeAPI()
        }

        this.createThumbnailVideo()
    }

    /**
     * Creates thumbnail video overlay
     */
    private createThumbnailVideo()
    {
        this.youtubeTHumb = document.createElement('div')
        this.youtubeTHumb.classList.add('youtube-thumbnail')
        this.youtubeTHumb.style.position = 'absolute'
        this.youtubeTHumb.style.top = '0'
        this.youtubeTHumb.style.left = '0'
        this.youtubeTHumb.style.width = '100%'
        this.youtubeTHumb.style.height = '100%'
        this.youtubeTHumb.style.overflow = 'hidden'
        this.youtubeTHumb.style.zIndex = '2'
        this.youtubeTHumb.style.borderRadius = '0.75rem'
        this.element.appendChild(this.youtubeTHumb)

        // Create play button first
        const playButton = this.createPlayButton()
        this.youtubeTHumb.appendChild(playButton)

        // Create video
        const video = this.createVideo()
        this.previewVideo = video // Store reference to preview video
        this.youtubeTHumb.appendChild(video)
        video.style.width = '100%'
        video.style.height = '100%'
        video.style.objectFit = 'cover'
        
        video.addEventListener('loadeddata', () =>
        {
            video.muted = true
            const playPromise = video.play()
            if (playPromise !== undefined) {
                playPromise.then(() => {
                }).catch(error => {
                    console.error('[CustomYoutube] Preview video play() failed:', error)
                })
            }
        })

        video.addEventListener('play', () => {
        })

        video.addEventListener('error', (e) => {
            console.error('[CustomYoutube] Preview video error:', e, video.error)
        })

        // Play button click handler - simple like the working version
        playButton.addEventListener('click', (e) =>
        {
            e.stopPropagation() // Prevent triggering the element click handler
            
            // Get thumbnail element - use stored reference or query from DOM
            let thumbnailElement = this.youtubeTHumb
            if (!thumbnailElement) {
                console.warn('[CustomYoutube] youtubeTHumb reference is null, querying from DOM')
                thumbnailElement = this.element.querySelector('.youtube-thumbnail') as HTMLElement
                if (thumbnailElement) {
                    this.youtubeTHumb = thumbnailElement // Restore reference
                } else {
                    console.error('[CustomYoutube] Could not find thumbnail element in DOM')
                }
            }
            
            // Fade out thumbnail and play
            if (thumbnailElement) {
                gsap.to(thumbnailElement, { 
                    autoAlpha: 0, 
                    duration: 0.5
                })
            }
            this.play()
        })

        // Show preview when YouTube video is paused
        this.element.addEventListener('youtube:pause', () =>
        {
            // Get thumbnail element - use stored reference or query from DOM
            let thumbnailElement = this.youtubeTHumb
            if (!thumbnailElement) {
                thumbnailElement = this.element.querySelector('.youtube-thumbnail') as HTMLElement
                if (thumbnailElement) {
                    this.youtubeTHumb = thumbnailElement // Restore reference
                }
            }
            if (thumbnailElement) {
                gsap.to(thumbnailElement, { autoAlpha: 1, duration: 0.5 })
            } else {
                console.warn('[CustomYoutube] Cannot show thumbnail - element not found')
            }
        })
    }

    /**
     * Creates play button with play and pause icons
     * Based on Figma design: perfect circle with backdrop blur, padding, and shadow
     */
    private createPlayButton()
    {
        const button = document.createElement('div')
        button.classList.add('play-button')
        
        // Style the play button container - perfect circle matching Figma design
        // Make it bigger and ensure it's a perfect circle
        const buttonSize = '61px' // 5% smaller than 64px (64 * 0.95 = 60.8, rounded to 61)
        const padding = '14px' // Equal padding for perfect circle
        
        button.style.position = 'absolute'
        button.style.top = '50%'
        button.style.left = '50%'
        button.style.transform = 'translate(-50%, -50%)'
        button.style.zIndex = '3'
        button.style.cursor = 'pointer'
        button.style.display = 'flex'
        button.style.alignItems = 'center'
        button.style.justifyContent = 'center'
        button.style.width = buttonSize
        button.style.height = buttonSize
        button.style.padding = padding
        button.style.backgroundColor = 'var(--text-colors--fill-04)' // Orange color
        button.style.borderRadius = '50%' // Perfect circle
        button.style.backdropFilter = 'blur(10px)' // Backdrop blur effect
        button.style.setProperty('-webkit-backdrop-filter', 'blur(10px)') // Safari support
        button.style.boxShadow = '2px 2px 10px 0px rgba(0, 0, 0, 0.16)' // Shadow from Figma
        button.style.transition = 'transform 0.2s ease, background-color 0.2s ease'
        button.style.boxSizing = 'border-box'
        
        // Hover effect
        button.addEventListener('mouseenter', () => {
            button.style.backgroundColor = 'var(--text-colors--fill-03)'
        })
        button.addEventListener('mouseleave', () => {
            button.style.backgroundColor = 'var(--text-colors--fill-04)'
        })

        // Define SVG namespace at the beginning
        const svgNS = "http://www.w3.org/2000/svg"

        // Play button part - icon container
        const play = document.createElement('div')
        play.classList.add('play-button_play')
        play.style.display = 'flex'
        play.style.alignItems = 'center'
        play.style.justifyContent = 'center'
        play.style.height = '100%'
        play.style.width = '100%'
        play.style.flexShrink = '0'
        play.style.color = 'var(--text-colors--fill-01)' // Set icon color

        // Create inline SVG play icon
        const playSvg = document.createElementNS(svgNS, 'svg')
        playSvg.setAttributeNS(null, 'viewBox', '0 0 14 14')
        playSvg.setAttributeNS(null, 'width', '14')
        playSvg.setAttributeNS(null, 'height', '14')
        playSvg.style.display = 'block'
        playSvg.style.width = '100%' // 75% of container size
        playSvg.style.height = '95%' // 75% of container size
        
        // Play icon path (triangle pointing right)
        const playPath = document.createElementNS(svgNS, 'path')
        playPath.setAttributeNS(null, 'd', 'M5 3L11 7L5 11V3Z')
        playPath.setAttributeNS(null, 'fill', 'var(--text-colors--fill-01)') // Use CSS variable
        
        playSvg.appendChild(playPath)
        play.appendChild(playSvg)
        button.appendChild(play)

        // Pause button part (initially hidden)
        const pause = document.createElement('div')
        pause.classList.add('play-button_pause')
        pause.style.display = 'none'
        pause.style.alignItems = 'center'
        pause.style.justifyContent = 'center'
        pause.style.height = '14px'
        pause.style.width = '14px'
        pause.style.flexShrink = '0'

        const pauseSvg = document.createElementNS(svgNS, 'svg')
        pauseSvg.setAttributeNS(null, 'viewBox', '0 0 47.607 47.607')
        pauseSvg.setAttributeNS(null, 'width', '14')
        pauseSvg.setAttributeNS(null, 'height', '14')
        pauseSvg.style.display = 'block'
        pauseSvg.style.maxWidth = 'none'
        pauseSvg.style.width = '100%'
        pauseSvg.style.height = '100%'

        const pausePath = document.createElementNS(svgNS, 'path')
        pausePath.setAttributeNS(null, 'd', 'M17.991 40.976a6.631 6.631 0 0 1-13.262 0V6.631a6.631 6.631 0 0 1 13.262 0v34.345zM42.877 40.976a6.631 6.631 0 0 1-13.262 0V6.631a6.631 6.631 0 0 1 13.262 0v34.345z')
        pausePath.setAttributeNS(null, 'fill', 'currentColor') // Use currentColor so it can be styled via CSS

        pauseSvg.appendChild(pausePath)
        pause.appendChild(pauseSvg)
        button.appendChild(pause)

        return button
    }

    /**
     * Creates HTML5 video element for thumbnail preview
     */
    private createVideo()
    {
        const video = document.createElement('video')
        video.setAttribute('autoplay', 'true')
        video.setAttribute('loop', 'true')
        video.setAttribute('muted', 'true')
        video.setAttribute('playsinline', 'true')
        video.setAttribute('width', '100%')
        video.setAttribute('height', '100%')
        video.style.width = '100%'
        video.style.height = '100%'
        video.style.objectFit = 'cover'

        const source = document.createElement('source')
        source.setAttribute('src', this.options.mp4Link as string)
        source.setAttribute('type', 'video/mp4')

        video.appendChild(source)

        return video
    }


    extractVideoId(url: string)
    {
        if (!url) return null

        // Regular expressions for different YouTube URL formats
        const regExp = /^.*(youtu.be\/|v\/|u\/\w\/|embed\/|watch\?v=|&v=)([^#&?]*).*/
        const match = url.match(regExp)

        // If URL format matches, return the captured video ID
        if (match && match[2].length === 11)
        {
            return match[2]
        }

        // Check if the input is already a video ID (exactly 11 characters)
        if (url.length === 11)
        {
            return url
        }

        return null
    }

    /**
     * Create a container for the YouTube iframe
     */
    private createPlayerContainer()
    {
        // Create a unique ID for the player container
        this.playerId = 'youtube-player-' + Math.floor(Math.random() * 1000000)

        // Create container element
        this.playerContainer = document.createElement('div')
        this.playerContainer.id = this.playerId
        this.playerContainer.classList.add('youtube-player-container')
        this.playerContainer.style.position = 'absolute'
        this.playerContainer.style.top = '0'
        this.playerContainer.style.left = '0'
        this.playerContainer.style.width = '100%'
        this.playerContainer.style.height = '100%'
        this.playerContainer.style.zIndex = '0'
        this.playerContainer.style.borderRadius = '0.75rem'
        this.playerContainer.style.overflow = 'hidden'

        // Add container to the instance element
        this.element.appendChild(this.playerContainer)
    }

    /**
     * Load the YouTube iframe API
     */
    private loadYouTubeAPI()
    {
        // Only queue instances that have a valid videoId
        if (!this.videoId)
        {
            console.error('[CustomYoutube] Cannot queue for YouTube API - videoId is null')
            return
        }

        // Store this instance waiting for API to load
        window.youtubeInstances = window.youtubeInstances || []
        window.youtubeInstances.push(this)

        // Set up global callback function if not already set
        if (!window.onYouTubeIframeAPIReady)
        {
            // Create global callback
            window.onYouTubeIframeAPIReady = function ()
            {
                // Initialize all waiting instances
                window.youtubeInstances?.forEach((instance) =>
                {
                    instance.createPlayer()
                })
            }

            // Create script element
            const tag = document.createElement('script')
            tag.src = 'https://www.youtube.com/iframe_api'

            // Get the first script tag on the page
            const firstScriptTag = document.getElementsByTagName('script')[0]
            firstScriptTag.parentNode?.insertBefore(tag, firstScriptTag)
        }
        // If callback already exists, the script is already loading/loaded
        // The instance is already added to the queue above
    }

    /**
     * Create the YouTube player
     */
    private createPlayer()
    {
        // Re-parse controls and mute to ensure we have the correct values
        // This is a safety check in case the config was reset
        const parseBoolean = (value: any): boolean => {
            if (typeof value === 'boolean') return value
            if (typeof value === 'string') {
                return value === 'true' || value === '1'
            }
            return !!value
        }
        
        // Re-parse controls
        const controlsValue = this.options.controls
        const controlsDefault = controlsValue === undefined || controlsValue === null ? 'true' : controlsValue
        const controlsParsed = parseBoolean(controlsDefault)
        
        // Re-parse mute
        const muteValue = this.options.mute
        const muteDefault = muteValue === undefined || muteValue === null ? 'false' : muteValue
        const muteParsed = parseBoolean(muteDefault)
        
        // Update playerConfig if values are wrong
        if (this.playerConfig.controls !== controlsParsed) {
            console.warn('[CustomYoutube] Player config controls mismatch! Config:', this.playerConfig.controls, 'Expected:', controlsParsed)
            this.playerConfig.controls = controlsParsed
        }
        if (this.playerConfig.mute !== muteParsed) {
            console.warn('[CustomYoutube] Player config mute mismatch! Config:', this.playerConfig.mute, 'Expected:', muteParsed)
            this.playerConfig.mute = muteParsed
        }
        
        // Ensure videoId is set - extract if not already set
        if (!this.videoId) {
            const youtubeUrl = this.options.youtubeLink as string
            this.videoId = this.extractVideoId(youtubeUrl)
        }
        
        if (!this.videoId) {
            console.error('[CustomYoutube] Cannot create player - videoId is null')
            return
        }
        
        // Use the parsed values directly (this ensures we use the correct values)
        const finalControls = controlsParsed ? 1 : 0
        const finalMute = muteParsed ? 1 : 0
        
        // Parse show-related option (defaults to false to minimize recommendations)
        const showRelatedValue = this.options['show-related'] ?? this.options.showRelated
        const showRelatedDefault = showRelatedValue === undefined || showRelatedValue === null ? 'false' : showRelatedValue
        const showRelatedParsed = parseBoolean(showRelatedDefault)
        
        // Set up player options
        const playerVars: any = {
            autoplay: 0, // Never autoplay - wait for user to click play button
            controls: finalControls, // 1 = show controls, 0 = hide controls
            mute: finalMute, // 1 = muted, 0 = unmuted
            loop: this.playerConfig.loop ? 1 : 0,
            rel: showRelatedParsed ? 1 : 0, // 0 = only same channel videos, 1 = all related videos
            modestbranding: 1, // Minimal YouTube branding
            playsinline: 1, // Play inline on mobile devices
            iv_load_policy: 3, // Hide video annotations
            origin: window.location.origin, // Helps prevent showing recommendations
        }

        // If loop is enabled, set up playlist with the same video
        if (this.playerConfig.loop && this.videoId)
        {
            playerVars.playlist = this.videoId
        }

        // Create player - use this.videoId (already extracted and validated above)
        const playerId = this.element.querySelector('.youtube-player-container')?.getAttribute('id')
        
        try {
            this.player = new window.YT.Player(playerId, {
                height: this.playerConfig.height,
                width: this.playerConfig.width,
                videoId: this.videoId, // Use this.videoId instead of local variable
                playerVars: playerVars,
                events: {
                    onReady: this.onPlayerReady.bind(this),
                    onStateChange: this.onPlayerStateChange.bind(this),
                    onError: this.onPlayerError.bind(this),
                },
            })
            this.created = true
        } catch (error) {
            console.error('[CustomYoutube] Error creating player:', error)
        }
    }

    /**
     * Handler for when the player is ready
     */
    private onPlayerReady()
    {
        // Ensure playerContainer reference is set - query from DOM if needed
        if (!this.playerContainer) {
            console.warn('[CustomYoutube] Player container reference is null, querying from DOM')
            this.playerContainer = this.element.querySelector('.youtube-player-container') as HTMLElement
        }
        
        // Style the YouTube iframe to have rounded corners
        if (this.playerContainer) {
            const iframe = this.playerContainer.querySelector('iframe')
            if (iframe) {
                iframe.style.borderRadius = '0.75rem'
                iframe.style.width = '100%'
                // Make height 1px more to cover any rounding/rendering gaps
                iframe.style.height = 'calc(100% + 1px)'
                iframe.style.position = 'absolute'
                iframe.style.top = '0'
                iframe.style.left = '0'
            } else {
                console.warn('[CustomYoutube] Iframe not found in player container')
            }
        } else {
            console.warn('[CustomYoutube] Player container not found in DOM')
        }
        
        // Dispatch custom event
        const readyEvent = new CustomEvent('youtube:ready', {
            detail: { player: this.player, videoId: this.videoId },
        })

        this.element.dispatchEvent(readyEvent)
    }

    /**
     * Handler for player state changes
     */
    private onPlayerStateChange(event: any)
    {
        // YT.PlayerState values: UNSTARTED (-1), ENDED (0), PLAYING (1), PAUSED (2), BUFFERING (3), CUED (5)
        const state = event.data

        // Dispatch appropriate events based on player state
        let eventName = ''
        switch (state)
        {
            case window.YT.PlayerState.PLAYING:
                eventName = 'youtube:play'
                break
            case window.YT.PlayerState.PAUSED:
                eventName = 'youtube:pause'
                break
            case window.YT.PlayerState.ENDED:
                eventName = 'youtube:end'
                break
            case window.YT.PlayerState.BUFFERING:
                eventName = 'youtube:buffer'
                break
            case window.YT.PlayerState.UNSTARTED:
                break
            case window.YT.PlayerState.CUED:
                break
        }

        // Dispatch custom event if we have a name for this state
        if (eventName)
        {
            const stateEvent = new CustomEvent(eventName, {
                detail: { player: this.player, videoId: this.videoId },
            })

            this.element.dispatchEvent(stateEvent)
        }
    }

    /**
     * Handler for player errors
     */
    private onPlayerError(event: any)
    {
        console.error('[CustomYoutube] YouTube player error:', event.data)

        // Dispatch custom error event
        const errorEvent = new CustomEvent('youtube:error', {
            detail: {
                player: this.player,
                videoId: this.videoId,
                errorCode: event.data,
            },
        })

        this.element.dispatchEvent(errorEvent)
    }

    /**
     * Public API methods
     */

    // Play the video
    play()
    {
        if (this.player)
        {
            try {
                this.player.playVideo()
            } catch (error) {
                console.error('[CustomYoutube] Error calling playVideo():', error)
            }
        } else {
            console.warn('[CustomYoutube] Cannot play - player not ready')
        }
    }

    // Pause the video
    pause()
    {
        if (this.player)
        {
            this.player.pauseVideo()
        }
    }

    // Stop the video
    stop()
    {
        if (this.player)
        {
            this.player.stopVideo()
        }
    }

    // Mute the video
    mute()
    {
        if (this.player)
        {
            this.player.mute()
        }
    }

    // Unmute the video
    unmute()
    {
        if (this.player)
        {
            this.player.unMute()
        }
    }

    // Set volume (0-100)
    setVolume(volume: number)
    {
        if (this.player)
        {
            this.player.setVolume(volume)
        }
    }

    // Seek to a specific time (in seconds)
    seekTo(seconds: number)
    {
        if (this.player)
        {
            this.player.seekTo(seconds, true)
        }
    }

    // Get current time in seconds
    getCurrentTime()
    {
        return this.player ? this.player.getCurrentTime() : 0
    }

    // Get duration in seconds
    getDuration()
    {
        return this.player ? this.player.getDuration() : 0
    }

    destroy()
    {
        // Destroy YouTube player
        if (this.player)
        {
            this.player.destroy()
            this.player = null
        }

        // Call parent destroy to clean up subscriptions
        super.destroy()
    }
}
