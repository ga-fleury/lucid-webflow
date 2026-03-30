import LucidModule from './LucidModule'
import type { OptionDefinition } from './LucidModule'
import FlutedGlassSlideshow from './flutieHero/main'

// Get asset domain from config or use empty default (must be configured)
const getAssetDomain = (): string => {
    if (typeof window !== 'undefined' && window.LucidConfig?.assetDomain) {
        return window.LucidConfig.assetDomain;
    }
    console.warn('[flutieHero] No assetDomain configured in LucidConfig');
    return '';
};

type ManifestSlide = {
    type: 'video' | 'image'
    id: string
    alt: string
    sources?: {
        desktopVideo: string
        mobileVideo: string
    }
    poster?: {
        desktop: string
        mobile: string
    }
    images?: {
        desktop: string
        mobile: string
    }
}

type Manifest = {
    slides: ManifestSlide[]
}

export default class flutieHero extends LucidModule
{
    private slideshow: FlutedGlassSlideshow | null = null
    private prefersReducedMotion: boolean = false

    protected get optionDefinitions(): OptionDefinition[] {
        return [
            {
                name: 'manifestUrl',
                type: 'string',
                default: '',
                description: 'URL to load manifest.json from. If not provided, uses inline manifest.',
            },
            {
                name: 'singlePlay',
                type: 'boolean',
                default: true,
                description: 'When enabled, plays only the first item in the manifest and pauses after completion',
            },
            {
                name: 'randomize',
                type: 'boolean',
                default: false,
                description: 'When enabled, randomizes the order of slides in the manifest',
            },
            {
                name: 'noFluting',
                type: 'boolean',
                default: false,
                description: 'Allows for the removal of the fluting effect, only works with singlePlay enabled',
            }
        ]
    }

    constructor(element: HTMLElement, options: object)
    {
        super(element, options)
    }

    /**
     * Initializes the module by finding elements and binding events.
     */
    protected async init()
    {   
        
        this.subscribeToAccessibility()
        this.prefersReducedMotion = this.checkShouldReduceMotion()

        const optionsRecord = (this.options ?? {}) as { manifestUrl?: string; singlePlay?: boolean; randomize?: boolean; noFluting?: boolean }
        let singlePlay = optionsRecord.singlePlay ?? false
        const noFluting = optionsRecord.noFluting ?? false

        if (noFluting && !singlePlay) {
            console.warn('[FlutieHero] noFluting requires singlePlay; enabling singlePlay automatically.')
            singlePlay = true
        }
        
        // Check for URL parameter first (highest priority)
        let manifestUrl = this.getManifestUrlFromQueryParam()
        
        // Fall back to data-options-manifest-url if no URL parameter
        if (!manifestUrl) {
            manifestUrl = optionsRecord.manifestUrl || null
        }

        let manifest: Manifest

        // Try to load from remote URL if provided
        if (manifestUrl && typeof manifestUrl === 'string' && manifestUrl.trim()) {
            try {
                const response = await fetch(manifestUrl)
                if (!response.ok) {
                    throw new Error(`Failed to fetch manifest: ${response.status} ${response.statusText}`)
                }
                manifest = await response.json()
               
            } catch (error) {
                console.error('[FlutieHero] Failed to load remote manifest, falling back to inline:', error)
                manifest = this.getInlineManifest()
            }
        } else {
            
            manifest = this.getInlineManifest()
        }

        // Randomize manifest slides if requested
        if (optionsRecord.randomize && manifest.slides && manifest.slides.length > 0) {
         
            manifest.slides = this.shuffleArray([...manifest.slides])
        }

        this.slideshow = new FlutedGlassSlideshow(manifest, '#canvasContainer', {
            singlePlay,
            noFluting
        })

        this.slideshow.setReducedMotionEnabled(this.prefersReducedMotion)
    }

    private getManifestUrlFromQueryParam(): string | null {
        if (typeof window === 'undefined' || !window.location?.search) {
            return null
        }

        try {
            const params = new URLSearchParams(window.location.search)
            const murl = params.get('murl')
            
            if (murl) {
                
                return murl
            }
        } catch (error) {
            console.warn('[FlutieHero] Failed to parse URL parameters:', error)
        }

        return null
    }

    /**
     * Shuffles an array using the Fisher-Yates algorithm
     */
    private shuffleArray<T>(array: T[]): T[] {
        const shuffled = [...array]
        for (let i = shuffled.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]]
        }
        return shuffled
    }

    private getInlineManifest(): Manifest {
        return {
            slides: [
                {
                    type: 'image' as const,
                    id: 'vid5',
                    alt: 'Still frame of translucent fluted glass',
                    images: {
                        desktop: getAssetDomain() + 'desktop/images/vid5_1920x1080.webp',
                        mobile: getAssetDomain() + 'mobile/images/vid5_1080x1920.webp'
                    }
                },
                {
                    type: 'image' as const,
                    id: 'vid7',
                    alt: 'Still frame of translucent fluted glass',
                    images: {
                        desktop: getAssetDomain() + 'desktop/images/vid7_1920x1080.webp',
                        mobile: getAssetDomain() + 'mobile/images/vid7_1080x1920.webp'
                    }
                },
                {
                    type: 'video' as const,
                    id: 'vid10',
                    alt: 'Abstract glass helix in motion',
                    sources: {
                        desktopVideo: getAssetDomain() + 'desktop/videos/vid10_1920x1080.mp4',
                        mobileVideo: getAssetDomain() + 'mobile/videos/vid10_1080x1920.mp4'
                    },
                    poster: {
                        desktop: getAssetDomain() + 'desktop/images/vid10_1920x1080.webp',
                        mobile: getAssetDomain() + 'mobile/images/vid10_1080x1920.webp'
                    }
                },
                {
                    type: 'video' as const,
                    id: 'vid11',
                    alt: 'Abstract glass helix in motion',
                    sources: {
                        desktopVideo: getAssetDomain() + 'desktop/videos/vid11_1920x1080.mp4',
                        mobileVideo: getAssetDomain() + 'mobile/videos/vid11_1080x1920.mp4'
                    },
                    poster: {
                        desktop: getAssetDomain() + 'desktop/images/vid11_1920x1080.webp',
                        mobile: getAssetDomain() + 'mobile/images/vid11_1080x1920.webp'
                    }
                },
                {
                    type: 'video' as const,
                    id: 'vid12',
                    alt: 'Abstract glass helix in motion',
                    sources: {
                        desktopVideo: getAssetDomain() + 'desktop/videos/vid12_1920x1080.mp4',
                        mobileVideo: getAssetDomain() + 'mobile/videos/vid12_1080x1920.mp4'
                    },
                    poster: {
                        desktop: getAssetDomain() + 'desktop/images/vid12_1920x1080.webp',
                        mobile: getAssetDomain() + 'mobile/images/vid12_1080x1920.webp'
                    }
                },
                {
                    type: 'video' as const,
                    id: 'vid13',
                    alt: 'Abstract glass helix in motion',
                    sources: {
                        desktopVideo: getAssetDomain() + 'desktop/videos/vid13_1920x1080.mp4',
                        mobileVideo: getAssetDomain() + 'mobile/videos/vid13_1080x1920.mp4'
                    },
                    poster: {
                        desktop: getAssetDomain() + 'desktop/images/vid13_1920x1080.webp',
                        mobile: getAssetDomain() + 'mobile/images/vid13_1080x1920.webp'
                    }
                },
                {
                    type: 'video' as const,
                    id: 'vid2',
                    alt: 'Abstract glass helix in motion',
                    sources: {
                        desktopVideo: getAssetDomain() + 'desktop/videos/vid2_1920x1080.mp4',
                        mobileVideo: getAssetDomain() + 'mobile/videos/vid2_1080x1920.mp4'
                    },
                    poster: {
                        desktop: getAssetDomain() + 'desktop/images/vid2_1920x1080.webp',
                        mobile: getAssetDomain() + 'mobile/images/vid2_1080x1920.webp'
                    }
                },
                {
                    type: 'video' as const,
                    id: 'vid3',
                    alt: 'Abstract glass helix in motion',
                    sources: {
                        desktopVideo: getAssetDomain() + 'desktop/videos/vid3_1920x1080.mp4',
                        mobileVideo: getAssetDomain() + 'mobile/videos/vid3_1080x1920.mp4'
                    },
                    poster: {
                        desktop: getAssetDomain() + 'desktop/images/vid3_1920x1080.webp',
                        mobile: getAssetDomain() + 'mobile/images/vid3_1080x1920.webp'
                    }
                },
                {
                    type: 'video' as const,
                    id: 'vid4',
                    alt: 'Abstract glass helix in motion',
                    sources: {
                        desktopVideo: getAssetDomain() + 'desktop/videos/vid4_1920x1080.mp4',
                        mobileVideo: getAssetDomain() + 'mobile/videos/vid4_1080x1920.mp4'
                    },
                    poster: {
                        desktop: getAssetDomain() + 'desktop/images/vid4_1920x1080.webp',
                        mobile: getAssetDomain() + 'mobile/images/vid4_1080x1920.webp'
                    }
                },
                {
                    type: 'video' as const,
                    id: 'vid6',
                    alt: 'Abstract glass helix in motion',
                    sources: {
                        desktopVideo: getAssetDomain() + 'desktop/videos/vid6_1920x1080.mp4',
                        mobileVideo: getAssetDomain() + 'mobile/videos/vid6_1080x1920.mp4'
                    },
                    poster: {
                        desktop: getAssetDomain() + 'desktop/images/vid6_1920x1080.webp',
                        mobile: getAssetDomain() + 'mobile/images/vid6_1080x1920.webp'
                    }
                },
                {
                    type: 'video' as const,
                    id: 'vid8',
                    alt: 'Abstract glass helix in motion',
                    sources: {
                        desktopVideo: getAssetDomain() + 'desktop/videos/vid8_1920x1080.mp4',
                        mobileVideo: getAssetDomain() + 'mobile/videos/vid8_1080x1920.mp4'
                    },
                    poster: {
                        desktop: getAssetDomain() + 'desktop/images/vid8_1920x1080.webp',
                        mobile: getAssetDomain() + 'mobile/images/vid8_1080x1920.webp'
                    }
                },
                {
                    type: 'video' as const,
                    id: 'vid9',
                    alt: 'Abstract glass helix in motion',
                    sources: {
                        desktopVideo: getAssetDomain() + 'desktop/videos/vid9_1920x1080.mp4',
                        mobileVideo: getAssetDomain() + 'mobile/videos/vid9_1080x1920.mp4'
                    },
                    poster: {
                        desktop: getAssetDomain() + 'desktop/images/vid9_1920x1080.webp',
                        mobile: getAssetDomain() + 'mobile/images/vid9_1080x1920.webp'
                    }
                },
                {
                    type: 'video' as const,
                    id: 'video1',
                    alt: 'Abstract glass helix in motion',
                    sources: {
                        desktopVideo: getAssetDomain() + 'desktop/videos/video1_1920x1080.mp4',
                        mobileVideo: getAssetDomain() + 'mobile/videos/video1_1080x1920.mp4'
                    },
                    poster: {
                        desktop: getAssetDomain() + 'desktop/images/video1_1920x1080.webp',
                        mobile: getAssetDomain() + 'mobile/images/video1_1080x1920.webp'
                    }
                }
            ]
        }
    }

    protected subscribeToAccessibility()
    {
        this.subscribe('framework:accessibilityState', () => {
            this.handleAccessibilityChange()
        })

        this.subscribe('framework:prefersReducedMotionChanged', () => {
            this.handleAccessibilityChange()
        })

        this.subscribe('framework:lowBatteryChanged', () => {
            this.handleAccessibilityChange()
        })
    }

    protected handleAccessibilityChange()
    {
        const shouldReduceMotion = this.checkShouldReduceMotion()

        if (shouldReduceMotion === this.prefersReducedMotion) {
            return
        }

        this.prefersReducedMotion = shouldReduceMotion

        if (this.slideshow) {
            this.slideshow.setReducedMotionEnabled(shouldReduceMotion)
        }
    }

    protected checkShouldReduceMotion(): boolean
    {
        if (typeof window === 'undefined') {
            return false
        }

        if (window.Lucid && window.Lucid.accessibility) {
            return window.Lucid.accessibility.shouldReduceMotion()
        }

        const mediaQuery = typeof window.matchMedia === 'function'
            ? window.matchMedia('(prefers-reduced-motion: reduce)')
            : null
        return Boolean(mediaQuery && mediaQuery.matches)
    }

    /**
     * Cleans up event listeners to prevent memory leaks.
     * This is crucial for performance, especially in single-page applications.
     */
    destroy()
    {
        if (this.slideshow) {
            // Clean up slideshow if it has a destroy method
            if (typeof (this.slideshow as any).destroy === 'function') {
                (this.slideshow as any).destroy()
            }
            this.slideshow = null
        }
    
        // Call parent destroy to clean up subscriptions
        super.destroy()
    }
}
