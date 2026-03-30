import LucidModule from './LucidModule'
import type { OptionDefinition } from './LucidModule'
import { FlutedMediaInstance } from './flutieMedia/FlutedMediaInstance'
import type { MediaSources, FlutedMediaParams } from './flutieMedia/types'
import { DEFAULT_PARAMS } from './flutieMedia/types'

export default class flutieMedia extends LucidModule
{
    element: HTMLElement
    private instance: FlutedMediaInstance | null = null

    protected get optionDefinitions(): OptionDefinition[]
    {
        return [
            {
                name: 'video',
                type: 'boolean',
                default: false,
                description: 'When true, uses video instead of image.',
            },
            {
                name: 'desktopVideo',
                type: 'string',
                default: '',
                description: 'URL for the desktop video source.',
            },
            {
                name: 'mobileVideo',
                type: 'string',
                default: '',
                description: 'URL for the mobile video source.',
            },
            {
                name: 'desktopImage',
                type: 'string',
                default: '',
                description: 'URL for the desktop image source.',
            },
            {
                name: 'mobileImage',
                type: 'string',
                default: '',
                description: 'URL for the mobile image source.',
            },
            {
                name: 'fluteOn',
                type: 'boolean',
                default: false,
                description: 'When true, enables the fluted glass effect.',
            },
            {
                name: 'frequencyDesktop',
                type: 'number',
                default: DEFAULT_PARAMS.freq,
                description: 'Controls the number of flutes for desktop view.',
            },
            {
                name: 'frequencyMobile',
                type: 'number',
                default: DEFAULT_PARAMS.freq,
                description: 'Controls the number of flutes for mobile view.',
            },
            {
                name: 'disableDrift',
                type: 'boolean',
                default: false,
                description: 'When true, disables the drifting animation.',
            },
            {
                name: 'amplitude',
                type: 'number',
                default: DEFAULT_PARAMS.amp,
                description: 'Controls the distortion amplitude.',
            },
            {
                name: 'driftSpeed',
                type: 'number',
                default: DEFAULT_PARAMS.driftSpeed,
                description: 'Controls the speed of the drift animation.',
            },
            {
                name: 'chromaticAberration',
                type: 'number',
                default: DEFAULT_PARAMS.chromaticAberration,
                description: 'Controls chromatic aberration intensity.',
            },
        ]
    }

    constructor(element: HTMLElement, options: object)
    {
        super(element, options)
        this.element = element
    }

    protected async init(): Promise<void>
    {
        const isVideo = this.options.video === true
        const fluteOn = this.options.fluteOn === true

        const sources: MediaSources = {
            desktopVideo: this.options.desktopVideo || '',
            mobileVideo: this.options.mobileVideo || '',
            desktopImage: this.options.desktopImage || '',
            mobileImage: this.options.mobileImage || '',
        }

        // Validate that we have at least one source
        if (isVideo)
        {
            if (!sources.desktopVideo && !sources.mobileVideo)
            {
                console.warn('[flutieMedia] No video sources provided')
                return
            }
        }
        else
        {
            if (!sources.desktopImage && !sources.mobileImage)
            {
                console.warn('[flutieMedia] No image sources provided')
                return
            }
        }

        // Determine frequency based on viewport
        const isMobile = typeof window !== 'undefined' && window.innerWidth <= 768
        const frequency = isMobile
            ? (this.options.frequencyMobile ?? DEFAULT_PARAMS.freq)
            : (this.options.frequencyDesktop ?? DEFAULT_PARAMS.freq)

        // Build params
        const params: Partial<FlutedMediaParams> = {
            freq: frequency,
            amp: this.options.amplitude ?? DEFAULT_PARAMS.amp,
            driftSpeed: this.options.disableDrift ? 0 : (this.options.driftSpeed ?? DEFAULT_PARAMS.driftSpeed),
            chromaticAberration: this.options.chromaticAberration ?? DEFAULT_PARAMS.chromaticAberration,
        }

        this.instance = new FlutedMediaInstance(this.element, {
            isVideo,
            sources,
            flutingEnabled: fluteOn,
            params,
            hooks: {
                onReady: () =>
                {
                    // Module is ready
                },
                onError: (_, error) =>
                {
                    console.error('[flutieMedia] Error:', error)
                },
                onMediaSwitch: (_, variant) =>
                {
                    // Update frequency when viewport changes
                    const newFreq =
                        variant === 'mobile'
                            ? (this.options.frequencyMobile ?? DEFAULT_PARAMS.freq)
                            : (this.options.frequencyDesktop ?? DEFAULT_PARAMS.freq)
                    this.instance?.setParams({ freq: newFreq })
                },
            },
        })

        try
        {
            await this.instance.init()
        }
        catch (error)
        {
            console.error('[flutieMedia] Failed to initialize:', error)
            this.instance = null
        }
    }

    /**
     * Enable or disable the fluting effect at runtime.
     */
    public setFluteOn(enabled: boolean): void
    {
        this.instance?.setFlutingEnabled(enabled)
    }

    /**
     * Update fluting parameters at runtime.
     */
    public setParams(params: Partial<FlutedMediaParams>): void
    {
        this.instance?.setParams(params)
    }

    /**
     * Pause or resume the drift animation.
     */
    public setAnimationActive(active: boolean): void
    {
        this.instance?.setAnimationActive(active)
    }

    public destroy(): void
    {
        if (this.instance)
        {
            this.instance.destroy()
            this.instance = null
        }
        super.destroy()
    }
}
