export type FlutedMediaParams = {
    amp: number
    freq: number
    driftSpeed: number
    chromaticAberration: number
    highlight: number
    shadow: number
    highlightFocus: number
    bevelIntensity: number
    bevelWidth: number
    stainScale: number
    stainIntensity: number
    noiseInfluence: number
    colorBleed: number
    maskFeather: number
    fluteAngle: number
    diagonalDirection: number
    zoomAmount: number
}

export const DEFAULT_PARAMS: FlutedMediaParams = {
    amp: 0.055,
    freq: 45,
    driftSpeed: 0.335,
    chromaticAberration: 0.1,
    highlight: 0.01,
    shadow: 0,
    highlightFocus: 6,
    bevelIntensity: 0.01,
    bevelWidth: 0.05,
    stainScale: 0.5,
    stainIntensity: 0,
    noiseInfluence: 0,
    colorBleed: 0,
    maskFeather: 0.11,
    fluteAngle: (1 * Math.PI) / 180,
    diagonalDirection: -1,
    zoomAmount: 0,
}

export type MediaSources = {
    desktopVideo: string
    mobileVideo: string
    desktopImage: string
    mobileImage: string
}

export type FlutedMediaConfig = FlutedMediaParams & {
    frequencyDesktop: number
    frequencyMobile: number
    disableDrift: boolean
}

export const DEFAULT_CONFIG: FlutedMediaConfig = {
    ...DEFAULT_PARAMS,
    frequencyDesktop: 45,
    frequencyMobile: 45,
    disableDrift: false,
}

// Using generic type to avoid circular import
export type FlutedMediaInstanceHooks<T = unknown> = {
    onReady?: (instance: T) => void
    onError?: (instance: T, error: unknown) => void
    onMediaSwitch?: (instance: T, variant: 'desktop' | 'mobile') => void
}

export type UniformLocations = {
    image: WebGLUniformLocation | null
    resolution: WebGLUniformLocation | null
    imageResolution: WebGLUniformLocation | null
    time: WebGLUniformLocation | null
    amp: WebGLUniformLocation | null
    freq: WebGLUniformLocation | null
    driftSpeed: WebGLUniformLocation | null
    chromaticAberration: WebGLUniformLocation | null
    highlight: WebGLUniformLocation | null
    shadow: WebGLUniformLocation | null
    highlightFocus: WebGLUniformLocation | null
    bevelIntensity: WebGLUniformLocation | null
    bevelWidth: WebGLUniformLocation | null
    stainScale: WebGLUniformLocation | null
    stainIntensity: WebGLUniformLocation | null
    noiseInfluence: WebGLUniformLocation | null
    colorBleed: WebGLUniformLocation | null
    fluteAngle: WebGLUniformLocation | null
    diagonalDirection: WebGLUniformLocation | null
    maskProgress: WebGLUniformLocation | null
    maskFeather: WebGLUniformLocation | null
    zoomAmount: WebGLUniformLocation | null
    zoomProgress: WebGLUniformLocation | null
}
