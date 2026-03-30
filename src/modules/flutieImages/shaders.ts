type GLContext = WebGLRenderingContext | WebGL2RenderingContext;

export const vertexShaderSource = `
    #ifdef GL_FRAGMENT_PRECISION_HIGH
        precision highp float;
    #else
        precision mediump float;
    #endif

    attribute vec2 a_position;
    attribute vec2 a_texCoord;

    varying vec2 v_texCoord;

    void main() {
        gl_Position = vec4(a_position, 0.0, 1.0);
        v_texCoord = a_texCoord;
    }
`;

export const fragmentShaderSource = `
    #ifdef GL_FRAGMENT_PRECISION_HIGH
        precision highp float;
    #else
        precision mediump float;
    #endif

    uniform sampler2D u_image;
    uniform vec2 u_resolution;
    uniform vec2 u_imageResolution;
    uniform float u_time;
    uniform float u_amp;
    uniform float u_freq;
    uniform float u_driftSpeed;
    uniform float u_chromaticAberration;
    uniform float u_highlight;
    uniform float u_shadow;
    uniform float u_highlightFocus;
    uniform float u_bevelIntensity;
    uniform float u_bevelWidth;
    uniform float u_stainScale;
    uniform float u_stainIntensity;
    uniform float u_noiseInfluence;
    uniform float u_colorBleed;
    uniform float u_fluteAngle;
    uniform float u_diagonalDirection;
    uniform float u_maskProgress;
    uniform float u_maskFeather;
    uniform float u_zoomAmount;
    uniform float u_zoomProgress;

    varying vec2 v_texCoord;

    vec3 mod289(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
    vec2 mod289(vec2 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
    vec3 permute(vec3 x) { return mod289(((x*34.0)+1.0)*x); }

    float snoise(vec2 v) {
        const vec4 C = vec4(0.211324865405187, 0.366025403784439,
                            -0.577350269189626, 0.024390243902439);
        vec2 i  = floor(v + dot(v, C.yy));
        vec2 x0 = v - i + dot(i, C.xx);
        vec2 i1 = (x0.x > x0.y) ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
        vec4 x12 = x0.xyxy + C.xxzz;
        x12.xy -= i1;
        i = mod289(i);
        vec3 p = permute(permute(i.y + vec3(0.0, i1.y, 1.0)) + i.x + vec3(0.0, i1.x, 1.0));
        vec3 m = max(0.5 - vec3(dot(x0,x0), dot(x12.xy,x12.xy), dot(x12.zw,x12.zw)), 0.0);
        m = m*m;
        m = m*m;
        vec3 x = 2.0 * fract(p * C.www) - 1.0;
        vec3 h = abs(x) - 0.5;
        vec3 ox = floor(x + 0.5);
        vec3 a0 = x - ox;
        m *= 1.79284291400159 - 0.85373472095314 * (a0*a0 + h*h);
        vec3 g;
        g.x  = a0.x  * x0.x  + h.x  * x0.y;
        g.yz = a0.yz * x12.xz + h.yz * x12.yw;
        return 130.0 * dot(m, g);
    }

    vec2 correctUV(vec2 uv, vec2 canvasRes, vec2 imageRes) {
        float canvasRatio = canvasRes.x / max(canvasRes.y, 0.0001);
        float imageRatio = imageRes.x / max(imageRes.y, 0.0001);
        vec2 corrected = uv;
        if (imageRatio > canvasRatio) {
            float scale = canvasRatio / imageRatio;
            corrected.x = (uv.x - 0.5) * scale + 0.5;
        } else {
            float scale = imageRatio / canvasRatio;
            corrected.y = (uv.y - 0.5) * scale + 0.5;
        }
        return clamp(corrected, 0.0, 1.0);
    }

    float calculateDiagonalCoord(vec2 uv, float angle, float direction, vec2 resolution) {
        float cosAngle = cos(angle);
        float sinAngle = sin(angle);
        vec2 baseDir = (direction > 0.0) ? normalize(vec2(-1.0, 1.0)) : normalize(vec2(1.0, 1.0));
        vec2 rotatedDir = vec2(
            baseDir.x * cosAngle - baseDir.y * sinAngle,
            baseDir.x * sinAngle + baseDir.y * cosAngle
        );
        float minDim = min(resolution.x, resolution.y);
        vec2 aspectScale = vec2(resolution.x / max(minDim, 0.0001), resolution.y / max(minDim, 0.0001));
        vec2 centered = (uv - 0.5) * 2.0 * aspectScale;
        float diagonal = dot(centered, rotatedDir);
        float maxDistance = length(aspectScale);
        return clamp((diagonal + maxDistance) / (2.0 * maxDistance) * 2.0, 0.0, 2.0);
    }

    float computeZoomFactor() {
        float progress = clamp(u_zoomProgress, 0.0, 1.0);
        return max(0.01, 1.0 + u_zoomAmount * progress);
    }

    vec2 applyZoom(vec2 uv, float factor) {
        vec2 center = vec2(0.5);
        vec2 adjusted = (uv - center) / factor + center;
        return clamp(adjusted, 0.0, 1.0);
    }

    vec3 sampleFlutedColor(vec2 uv, vec2 canvasRes, vec2 imageRes) {
        vec2 corrected = correctUV(uv, canvasRes, imageRes);
        float zoomFactor = computeZoomFactor();
        vec2 zoomed = applyZoom(corrected, zoomFactor);
        float diagCoord = calculateDiagonalCoord(uv, u_fluteAngle, u_diagonalDirection, canvasRes);

        float drift = u_time * u_driftSpeed;
        float wavePattern = fract(diagCoord * u_freq * 0.1 + drift);
        float wave = (wavePattern - 0.5) * 2.0;

        float baseDistortion = wave * u_amp;
        float staticNoise = snoise(zoomed * u_stainScale) * u_amp * u_stainIntensity * u_noiseInfluence;
        float bevelMask = exp(-pow(wave - 0.75, 2.0) / (2.0 * pow(max(u_bevelWidth, 0.0001), 2.0)));
        float bevelDistortion = bevelMask * u_bevelIntensity;
        float distortionAmount = baseDistortion + staticNoise + bevelDistortion;

        vec2 distortionDir = normalize(vec2(u_diagonalDirection > 0.0 ? -1.0 : 1.0, 1.0));
        vec2 distortionVec = distortionDir * distortionAmount;
        float caOffset = u_amp * u_chromaticAberration;

        vec2 uvR = clamp(zoomed + distortionVec - distortionDir * caOffset, 0.0, 1.0);
        vec2 uvG = clamp(zoomed + distortionVec, 0.0, 1.0);
        vec2 uvB = clamp(zoomed + distortionVec + distortionDir * caOffset, 0.0, 1.0);

        vec3 color;
        color.r = texture2D(u_image, uvR).r;
        color.g = texture2D(u_image, uvG).g;
        color.b = texture2D(u_image, uvB).b;

        float highlight = pow(max(0.0, wave), u_highlightFocus) * u_highlight;
        float shadow = pow(max(0.0, -wave), 4.0) * u_shadow * 0.5;
        color += highlight;
        color -= shadow;

        return clamp(color, 0.0, 1.0);
    }

    vec3 sampleOriginal(vec2 uv, vec2 canvasRes, vec2 imageRes) {
        vec2 corrected = correctUV(uv, canvasRes, imageRes);
        float zoomFactor = computeZoomFactor();
        vec2 zoomed = applyZoom(corrected, zoomFactor);
        return texture2D(u_image, zoomed).rgb;
    }

    float computeMask(vec2 uv) {
        float diag = calculateDiagonalCoord(uv, u_fluteAngle, u_diagonalDirection, u_resolution) * 0.5;
        float front = clamp(u_maskProgress, 0.0, 1.0);

        if (front <= 0.001) {
            return 1.0;
        }

        if (front >= 0.999) {
            return 0.0;
        }

        float feather = max(u_maskFeather, 0.0001);
        float start = clamp(front - feather, -0.5, 1.5);
        float end = clamp(front + feather, 0.0, 2.0);
        float mask = smoothstep(start, end, diag);
        return clamp(mask, 0.0, 1.0);
    }

    void main() {
        vec2 uv = v_texCoord;

        vec3 fluted = sampleFlutedColor(uv, u_resolution, u_imageResolution);
        vec3 original = sampleOriginal(uv, u_resolution, u_imageResolution);

        float flutedAverage = (fluted.r + fluted.g + fluted.b) / 3.0;
        vec3 flutedAdjusted = mix(fluted, vec3(flutedAverage), clamp(u_colorBleed, 0.0, 1.0));

        float mask = computeMask(uv);
        vec3 color = mix(flutedAdjusted, original, mask);

        gl_FragColor = vec4(clamp(color, 0.0, 1.0), 1.0);
    }
`;

export function createShader(gl: GLContext, type: number, source: string): WebGLShader | null {
    const shader = gl.createShader(type);
    if (!shader) {
        console.error('Failed to create shader');
        return null;
    }

    gl.shaderSource(shader, source);
    gl.compileShader(shader);

    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        console.error('Shader compilation error:', gl.getShaderInfoLog(shader));
        gl.deleteShader(shader);
        return null;
    }

    return shader;
}

export function createProgram(
    gl: GLContext,
    vertexShader: WebGLShader | null,
    fragmentShader: WebGLShader | null
): WebGLProgram | null {
    if (!vertexShader || !fragmentShader) {
        console.error('Cannot create program without both shaders');
        return null;
    }

    const program = gl.createProgram();
    if (!program) {
        console.error('Failed to create program');
        return null;
    }

    gl.attachShader(program, vertexShader);
    gl.attachShader(program, fragmentShader);
    gl.linkProgram(program);

    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
        console.error('Program link error:', gl.getProgramInfoLog(program));
        gl.deleteProgram(program);
        return null;
    }

    return program;
}

declare global {
    interface Window {
        flutedImageVertexShader?: string;
        flutedImageFragmentShader?: string;
        flutedImageCreateShader?: typeof createShader;
        flutedImageCreateProgram?: typeof createProgram;
    }
}

if (typeof window !== 'undefined') {
    window.flutedImageVertexShader = vertexShaderSource;
    window.flutedImageFragmentShader = fragmentShaderSource;
    window.flutedImageCreateShader = createShader;
    window.flutedImageCreateProgram = createProgram;
}