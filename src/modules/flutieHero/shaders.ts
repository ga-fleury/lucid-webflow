type GLContext = WebGLRenderingContext | WebGL2RenderingContext;

// Vertex shader
export const vertexShaderSource = `
    #ifdef GL_FRAGMENT_PRECISION_HIGH
        precision highp float;
    #else
        precision mediump float;
    #endif
    
    attribute vec2 a_position;
    attribute vec2 a_texCoord;
    
    uniform float u_time;
    uniform float u_driftSpeed;
    
    varying vec2 v_texCoord;
    varying vec2 v_position;
    varying float v_time;
    
    void main() {
        gl_Position = vec4(a_position, 0, 1);
        v_texCoord = a_texCoord;
        v_position = a_position;
        v_time = u_time;
    }
`;

// Fragment shader
export const fragmentShaderSource = `
    #ifdef GL_FRAGMENT_PRECISION_HIGH
        precision highp float;
    #else
        precision mediump float;
    #endif
    
    uniform sampler2D u_image;
    uniform sampler2D u_nextImage;
    uniform vec2 u_resolution;
    uniform vec2 u_imageResolution;
    uniform vec2 u_nextImageResolution;
    uniform float u_time;
    uniform float u_amp;
    uniform float u_freq;
    uniform float u_driftSpeed;
    uniform float u_feather;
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
    uniform float u_crossfade;
    uniform float u_flutingEnabled;
    uniform float u_reveal;
    uniform float u_diagonalDirection;
    uniform float u_fluteAngle;
    uniform vec2 u_zoomCenter;
    uniform float u_zoomFactor;
    uniform vec2 u_nextZoomCenter;
    uniform float u_nextZoomFactor;
    uniform float u_gradientRadius;
    uniform float u_gradientOpacity;
    uniform vec3 u_gradientColor;
    uniform vec2 u_gradientScale;
    uniform float u_gradientEnabled;
    uniform vec3 u_overlayColor;
    uniform float u_overlayOpacity;
    uniform float u_overlayMode;
    
    varying vec2 v_texCoord;
    
    vec3 mod289(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
    vec2 mod289(vec2 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
    vec3 permute(vec3 x) { return mod289(((x*34.0)+1.0)*x); }

    vec3 applyOverlay(vec3 baseColor) {
        float overlayAlpha = clamp(u_overlayOpacity, 0.0, 1.0);
        if (overlayAlpha <= 0.0) {
            return baseColor;
        }

        vec3 overlayColor = clamp(u_overlayColor, 0.0, 1.0);
        float mode = u_overlayMode;
        vec3 blended = mix(baseColor, overlayColor, overlayAlpha);

        if (mode < 0.5) {
            return blended;
        }

        vec3 influence = mix(vec3(1.0), overlayColor, overlayAlpha);

        if (mode < 1.5) {
            vec3 darkened = min(baseColor, influence);
            return darkened;
        }

        vec3 multiplied = baseColor * influence;
        return multiplied;
    }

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
        float canvasRatio = canvasRes.x / canvasRes.y;
        float imageRatio = imageRes.x / imageRes.y;
        vec2 corrected = uv;
        if (imageRatio > canvasRatio) {
            float scale = canvasRatio / imageRatio;
            corrected.x = (uv.x - 0.5) * scale + 0.5;
        } else {
            float scale = imageRatio / canvasRatio;
            corrected.y = (uv.y - 0.5) * scale + 0.5;
        }
        return corrected;
    }

    vec2 applyKenBurns(vec2 uv, vec2 center, float zoom) {
        zoom = max(zoom, 0.0001);
        return (uv - center) / zoom + center;
    }

    vec3 applyColorBleed(vec3 color) {
        vec3 avg = vec3((color.r + color.g + color.b) / 3.0);
        return mix(color, avg, u_colorBleed);
    }

    float calculateDiagonalCoord(vec2 uv, float angle) {
        float cosAngle = cos(angle);
        float sinAngle = sin(angle);
        vec2 baseDir = (u_diagonalDirection > 0.0) ? normalize(vec2(-1.0, 1.0)) : normalize(vec2(1.0, 1.0));
        vec2 rotatedDir = vec2(
            baseDir.x * cosAngle - baseDir.y * sinAngle,
            baseDir.x * sinAngle + baseDir.y * cosAngle
        );
        vec2 centeredUV = (uv - 0.5) * 2.0;
        float diagonal = dot(centeredUV, rotatedDir);
        float sqrt2 = 1.41421356237;
        return clamp((diagonal + sqrt2) / (2.0 * sqrt2) * 2.0, 0.0, 2.0);
    }

    vec3 sampleFluted(sampler2D tex, vec2 uv, vec2 canvasRes, vec2 imageRes, vec2 center, float zoom) {
        vec2 corrected = correctUV(uv, canvasRes, imageRes);
        vec2 kbUv = applyKenBurns(corrected, center, zoom);
        kbUv = clamp(kbUv, 0.0, 1.0);

        float drift = u_time * u_driftSpeed;
        float diagonalCoord = calculateDiagonalCoord(kbUv, u_fluteAngle);
        float wavePattern = fract(diagonalCoord * u_freq * 0.1 + drift);
        float wave = (wavePattern - 0.5) * 2.0;

        float baseDistortion = wave * u_amp;
        float staticNoise = snoise(kbUv * u_stainScale) * u_amp * u_stainIntensity * u_noiseInfluence;
        float bevelPos = 0.75;
        float bevelMask = exp(-pow(wave - bevelPos, 2.0) / (2.0 * pow(max(u_bevelWidth, 0.0001), 2.0)));
        float bevelDistortion = bevelMask * u_bevelIntensity;

        float distortionAmount = baseDistortion + staticNoise + bevelDistortion;
        float highlight = pow(max(0.0, wave), u_highlightFocus) * u_highlight;
        float shadow = pow(max(0.0, -wave), 4.0) * u_shadow * 0.5;

        float caOffset = u_amp * u_chromaticAberration;
        vec2 distortionDir = normalize(vec2(u_diagonalDirection > 0.0 ? -1.0 : 1.0, 1.0));
       vec2 distortionVec = distortionDir * distortionAmount;

        vec3 color;
        color.r = texture2D(tex, clamp(kbUv + distortionVec - distortionDir * caOffset, 0.0, 1.0)).r;
        color.g = texture2D(tex, clamp(kbUv + distortionVec, 0.0, 1.0)).g;
        color.b = texture2D(tex, clamp(kbUv + distortionVec + distortionDir * caOffset, 0.0, 1.0)).b;

        color = applyOverlay(color);
        color += highlight;
        color -= shadow;
        return clamp(color, 0.0, 1.0);
    }

    vec3 sampleClear(sampler2D tex, vec2 uv, vec2 canvasRes, vec2 imageRes, vec2 center, float zoom) {
        vec2 corrected = correctUV(uv, canvasRes, imageRes);
        vec2 kbUv = applyKenBurns(corrected, center, zoom);
        kbUv = clamp(kbUv, 0.0, 1.0);
        vec3 baseColor = texture2D(tex, kbUv).rgb;
        return applyOverlay(baseColor);
    }


    vec3 applyFluting(vec3 color, vec2 uv, float time) {
        float drift = time * u_driftSpeed;
        float diagonalCoord = calculateDiagonalCoord(uv, u_fluteAngle);
        float wavePattern = fract(diagonalCoord * u_freq * 0.1 + drift);
        float wave = (wavePattern - 0.5) * 2.0;

        float baseDistortion = wave * u_amp;
        float staticNoise = snoise(uv * u_stainScale) * u_amp * u_stainIntensity * u_noiseInfluence;
        float bevelPos = 0.75;
        float bevelMask = exp(-pow(wave - bevelPos, 2.0) / (2.0 * pow(max(u_bevelWidth, 0.0001), 2.0)));
        float bevelDistortion = bevelMask * u_bevelIntensity;

        float distortionAmount = baseDistortion + staticNoise + bevelDistortion;
        float highlight = pow(max(0.0, wave), u_highlightFocus) * u_highlight;
        float shadow = pow(max(0.0, -wave), 4.0) * u_shadow * 0.5;

        float caOffset = u_amp * u_chromaticAberration;
        vec2 caOffsetR = vec2(caOffset, 0.0);
        vec2 caOffsetB = vec2(-caOffset, 0.0);

        vec3 result = applyOverlay(color);
        result.r += highlight - shadow;
        result.g += highlight - shadow;
        result.b += highlight - shadow;

        return clamp(result, 0.0, 1.0);
    }

    float computeOverlayMask(vec2 uv, float progress) {
        float diagCoord = calculateDiagonalCoord(uv, u_fluteAngle) * 0.5;

        float sweep = clamp(progress, 0.0, 1.0);
        float featherWidth = max(u_feather, 0.001);
        float halfFeather = featherWidth * 0.5;
        float front = sweep * (1.0 + featherWidth);
        float edge0 = front - halfFeather;
        float edge1 = front + halfFeather;
        float mask = 1.0 - smoothstep(edge0, edge1, diagCoord);
        return clamp(mask, 0.0, 1.0);
    }

    float sampleCornerGradient(vec2 uv) {
        if (u_gradientRadius <= 0.0 || u_gradientOpacity <= 0.0) {
            return 0.0;
        }

        vec2 anchoredUv = vec2(uv.x, 1.0 - uv.y);
        vec2 pixelPos = vec2(anchoredUv.x * u_resolution.x, anchoredUv.y * u_resolution.y);
        vec2 scale = max(u_gradientScale, vec2(0.0001));
        vec2 scaledPos = pixelPos / scale;
        float minDimension = min(u_resolution.x, u_resolution.y);
        float radiusPx = max(u_gradientRadius * minDimension, 0.0001);
        float distanceFromCorner = length(scaledPos);
        float falloff = 1.0 - smoothstep(0.0, radiusPx, distanceFromCorner);
        return clamp(falloff, 0.0, 1.0);
    }

    void main() {
        vec2 uv = v_texCoord;

        float flutingEnabled = clamp(u_flutingEnabled, 0.0, 1.0);

        vec3 colAFluted = sampleFluted(u_image, uv, u_resolution, u_imageResolution, u_zoomCenter, u_zoomFactor);
        vec3 colAClear = sampleClear(u_image, uv, u_resolution, u_imageResolution, u_zoomCenter, u_zoomFactor);

        float revealLine = calculateDiagonalCoord(uv, u_fluteAngle);
        float revealMask = smoothstep(u_reveal - u_feather, u_reveal, revealLine);

        vec3 colARevealed = mix(colAFluted, colAClear, revealMask);
        vec3 colA = mix(colAClear, colARevealed, flutingEnabled);
        colA = applyColorBleed(colA);

        vec3 blended = colA;
        float crossfadeProgress = clamp(u_crossfade, 0.0, 1.0);
        if (crossfadeProgress > 0.0) {
            // Sample the incoming slide with and without fluted treatment
            vec3 colBClear = sampleClear(u_nextImage, uv, u_resolution, u_nextImageResolution, u_nextZoomCenter, u_nextZoomFactor);
            vec3 colBFluted = sampleFluted(u_nextImage, uv, u_resolution, u_nextImageResolution, u_nextZoomCenter, u_nextZoomFactor);

            float flutedVisibility = mix(0.1, 1.0, min(crossfadeProgress * 2.0, 1.0));
            vec3 colBRevealed = mix(colBClear, colBFluted, flutedVisibility);
            vec3 colB = mix(colBClear, colBRevealed, flutingEnabled);
            
            // Crossfade: reveal the next slide by masking it in along the diagonal front
            float crossfadeLine = calculateDiagonalCoord(uv, u_fluteAngle) * 0.5;
            float featherWidth = max(u_feather, 0.001);
            float halfFeather = featherWidth * 0.5;
            float front = clamp(crossfadeProgress, 0.0, 1.0) * (1.0 + featherWidth);
            float edge0 = front - halfFeather;
            float edge1 = front + halfFeather;
            float diagonalMask = clamp(1.0 - smoothstep(edge0, edge1, crossfadeLine), 0.0, 1.0);
            float crossfadeMask = mix(crossfadeProgress, diagonalMask, flutingEnabled);

            blended = mix(colA, colB, crossfadeMask);
            blended = applyColorBleed(blended);
        }

        float gradientStrength = sampleCornerGradient(uv);
        if (u_gradientEnabled > 0.5 && gradientStrength > 0.0) {
            float gradientAmount = gradientStrength * clamp(u_gradientOpacity, 0.0, 1.0);
            vec3 gradientOverlay = mix(vec3(1.0), clamp(u_gradientColor, 0.0, 1.0), gradientAmount);
            blended = clamp(blended * gradientOverlay, 0.0, 1.0);
        }

        gl_FragColor = vec4(clamp(blended, 0.0, 1.0), 1.0);
    }
`;

// Utility function to create shader
export function createShader(gl: GLContext, type: number, source: string): WebGLShader | null {
    const shader = gl.createShader(type);

    if (!shader) {
        console.error('Unable to create shader.');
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
        console.error('Cannot create program without both vertex and fragment shaders.');
        return null;
    }

    const program = gl.createProgram();

    if (!program) {
        console.error('Unable to create shader program.');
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
        vertexShaderSource: string;
        fragmentShaderSource: string;
        createShader: typeof createShader;
        createProgram: typeof createProgram;
    }
}

// Expose shader sources and helpers on the global scope for legacy consumers
if (typeof window !== 'undefined')
{
    window.vertexShaderSource = vertexShaderSource;
    window.fragmentShaderSource = fragmentShaderSource;
    window.createShader = createShader;
    window.createProgram = createProgram;
}
