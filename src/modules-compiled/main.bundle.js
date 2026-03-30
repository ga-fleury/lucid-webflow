/* DEV MODE - main - Not minified */
"use strict";
var __main_temp = (() => {
  var __defProp = Object.defineProperty;
  var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __hasOwnProp = Object.prototype.hasOwnProperty;
  var __defNormalProp = (obj, key, value) => key in obj ? __defProp(obj, key, { enumerable: true, configurable: true, writable: true, value }) : obj[key] = value;
  var __export = (target, all) => {
    for (var name in all)
      __defProp(target, name, { get: all[name], enumerable: true });
  };
  var __copyProps = (to, from, except, desc) => {
    if (from && typeof from === "object" || typeof from === "function") {
      for (let key of __getOwnPropNames(from))
        if (!__hasOwnProp.call(to, key) && key !== except)
          __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
    }
    return to;
  };
  var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);
  var __publicField = (obj, key, value) => __defNormalProp(obj, typeof key !== "symbol" ? key + "" : key, value);

  // src/modules/flutieHero/main.ts
  var main_exports = {};
  __export(main_exports, {
    default: () => main_default
  });

  // src/modules/flutieHero/shaders.ts
  var vertexShaderSource = `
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
  var fragmentShaderSource = `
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
  function createShader(gl, type, source) {
    const shader = gl.createShader(type);
    if (!shader) {
      console.error("Unable to create shader.");
      return null;
    }
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      console.error("Shader compilation error:", gl.getShaderInfoLog(shader));
      gl.deleteShader(shader);
      return null;
    }
    return shader;
  }
  function createProgram(gl, vertexShader, fragmentShader) {
    if (!vertexShader || !fragmentShader) {
      console.error("Cannot create program without both vertex and fragment shaders.");
      return null;
    }
    const program = gl.createProgram();
    if (!program) {
      console.error("Unable to create shader program.");
      return null;
    }
    gl.attachShader(program, vertexShader);
    gl.attachShader(program, fragmentShader);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      console.error("Program link error:", gl.getProgramInfoLog(program));
      gl.deleteProgram(program);
      return null;
    }
    return program;
  }
  if (typeof window !== "undefined") {
    window.vertexShaderSource = vertexShaderSource;
    window.fragmentShaderSource = fragmentShaderSource;
    window.createShader = createShader;
    window.createProgram = createProgram;
  }

  // node_modules/lil-gui/dist/lil-gui.esm.js
  var Controller = class _Controller {
    constructor(parent, object, property, className, elementType = "div") {
      this.parent = parent;
      this.object = object;
      this.property = property;
      this._disabled = false;
      this._hidden = false;
      this.initialValue = this.getValue();
      this.domElement = document.createElement(elementType);
      this.domElement.classList.add("controller");
      this.domElement.classList.add(className);
      this.$name = document.createElement("div");
      this.$name.classList.add("name");
      _Controller.nextNameID = _Controller.nextNameID || 0;
      this.$name.id = `lil-gui-name-${++_Controller.nextNameID}`;
      this.$widget = document.createElement("div");
      this.$widget.classList.add("widget");
      this.$disable = this.$widget;
      this.domElement.appendChild(this.$name);
      this.domElement.appendChild(this.$widget);
      this.domElement.addEventListener("keydown", (e) => e.stopPropagation());
      this.domElement.addEventListener("keyup", (e) => e.stopPropagation());
      this.parent.children.push(this);
      this.parent.controllers.push(this);
      this.parent.$children.appendChild(this.domElement);
      this._listenCallback = this._listenCallback.bind(this);
      this.name(property);
    }
    /**
     * Sets the name of the controller and its label in the GUI.
     * @param {string} name
     * @returns {this}
     */
    name(name) {
      this._name = name;
      this.$name.textContent = name;
      return this;
    }
    /**
     * Pass a function to be called whenever the value is modified by this controller.
     * The function receives the new value as its first parameter. The value of `this` will be the
     * controller.
     *
     * For function controllers, the `onChange` callback will be fired on click, after the function
     * executes.
     * @param {Function} callback
     * @returns {this}
     * @example
     * const controller = gui.add( object, 'property' );
     *
     * controller.onChange( function( v ) {
     * 	console.log( 'The value is now ' + v );
     * 	console.assert( this === controller );
     * } );
     */
    onChange(callback) {
      this._onChange = callback;
      return this;
    }
    /**
     * Calls the onChange methods of this controller and its parent GUI.
     * @protected
     */
    _callOnChange() {
      this.parent._callOnChange(this);
      if (this._onChange !== void 0) {
        this._onChange.call(this, this.getValue());
      }
      this._changed = true;
    }
    /**
     * Pass a function to be called after this controller has been modified and loses focus.
     * @param {Function} callback
     * @returns {this}
     * @example
     * const controller = gui.add( object, 'property' );
     *
     * controller.onFinishChange( function( v ) {
     * 	console.log( 'Changes complete: ' + v );
     * 	console.assert( this === controller );
     * } );
     */
    onFinishChange(callback) {
      this._onFinishChange = callback;
      return this;
    }
    /**
     * Should be called by Controller when its widgets lose focus.
     * @protected
     */
    _callOnFinishChange() {
      if (this._changed) {
        this.parent._callOnFinishChange(this);
        if (this._onFinishChange !== void 0) {
          this._onFinishChange.call(this, this.getValue());
        }
      }
      this._changed = false;
    }
    /**
     * Sets the controller back to its initial value.
     * @returns {this}
     */
    reset() {
      this.setValue(this.initialValue);
      this._callOnFinishChange();
      return this;
    }
    /**
     * Enables this controller.
     * @param {boolean} enabled
     * @returns {this}
     * @example
     * controller.enable();
     * controller.enable( false ); // disable
     * controller.enable( controller._disabled ); // toggle
     */
    enable(enabled = true) {
      return this.disable(!enabled);
    }
    /**
     * Disables this controller.
     * @param {boolean} disabled
     * @returns {this}
     * @example
     * controller.disable();
     * controller.disable( false ); // enable
     * controller.disable( !controller._disabled ); // toggle
     */
    disable(disabled = true) {
      if (disabled === this._disabled) return this;
      this._disabled = disabled;
      this.domElement.classList.toggle("disabled", disabled);
      this.$disable.toggleAttribute("disabled", disabled);
      return this;
    }
    /**
     * Shows the Controller after it's been hidden.
     * @param {boolean} show
     * @returns {this}
     * @example
     * controller.show();
     * controller.show( false ); // hide
     * controller.show( controller._hidden ); // toggle
     */
    show(show = true) {
      this._hidden = !show;
      this.domElement.style.display = this._hidden ? "none" : "";
      return this;
    }
    /**
     * Hides the Controller.
     * @returns {this}
     */
    hide() {
      return this.show(false);
    }
    /**
     * Changes this controller into a dropdown of options.
     *
     * Calling this method on an option controller will simply update the options. However, if this
     * controller was not already an option controller, old references to this controller are
     * destroyed, and a new controller is added to the end of the GUI.
     * @example
     * // safe usage
     *
     * gui.add( obj, 'prop1' ).options( [ 'a', 'b', 'c' ] );
     * gui.add( obj, 'prop2' ).options( { Big: 10, Small: 1 } );
     * gui.add( obj, 'prop3' );
     *
     * // danger
     *
     * const ctrl1 = gui.add( obj, 'prop1' );
     * gui.add( obj, 'prop2' );
     *
     * // calling options out of order adds a new controller to the end...
     * const ctrl2 = ctrl1.options( [ 'a', 'b', 'c' ] );
     *
     * // ...and ctrl1 now references a controller that doesn't exist
     * assert( ctrl2 !== ctrl1 )
     * @param {object|Array} options
     * @returns {Controller}
     */
    options(options) {
      const controller = this.parent.add(this.object, this.property, options);
      controller.name(this._name);
      this.destroy();
      return controller;
    }
    /**
     * Sets the minimum value. Only works on number controllers.
     * @param {number} min
     * @returns {this}
     */
    min(min) {
      return this;
    }
    /**
     * Sets the maximum value. Only works on number controllers.
     * @param {number} max
     * @returns {this}
     */
    max(max) {
      return this;
    }
    /**
     * Values set by this controller will be rounded to multiples of `step`. Only works on number
     * controllers.
     * @param {number} step
     * @returns {this}
     */
    step(step) {
      return this;
    }
    /**
     * Rounds the displayed value to a fixed number of decimals, without affecting the actual value
     * like `step()`. Only works on number controllers.
     * @example
     * gui.add( object, 'property' ).listen().decimals( 4 );
     * @param {number} decimals
     * @returns {this}
     */
    decimals(decimals) {
      return this;
    }
    /**
     * Calls `updateDisplay()` every animation frame. Pass `false` to stop listening.
     * @param {boolean} listen
     * @returns {this}
     */
    listen(listen = true) {
      this._listening = listen;
      if (this._listenCallbackID !== void 0) {
        cancelAnimationFrame(this._listenCallbackID);
        this._listenCallbackID = void 0;
      }
      if (this._listening) {
        this._listenCallback();
      }
      return this;
    }
    _listenCallback() {
      this._listenCallbackID = requestAnimationFrame(this._listenCallback);
      const curValue = this.save();
      if (curValue !== this._listenPrevValue) {
        this.updateDisplay();
      }
      this._listenPrevValue = curValue;
    }
    /**
     * Returns `object[ property ]`.
     * @returns {any}
     */
    getValue() {
      return this.object[this.property];
    }
    /**
     * Sets the value of `object[ property ]`, invokes any `onChange` handlers and updates the display.
     * @param {any} value
     * @returns {this}
     */
    setValue(value) {
      if (this.getValue() !== value) {
        this.object[this.property] = value;
        this._callOnChange();
        this.updateDisplay();
      }
      return this;
    }
    /**
     * Updates the display to keep it in sync with the current value. Useful for updating your
     * controllers when their values have been modified outside of the GUI.
     * @returns {this}
     */
    updateDisplay() {
      return this;
    }
    load(value) {
      this.setValue(value);
      this._callOnFinishChange();
      return this;
    }
    save() {
      return this.getValue();
    }
    /**
     * Destroys this controller and removes it from the parent GUI.
     */
    destroy() {
      this.listen(false);
      this.parent.children.splice(this.parent.children.indexOf(this), 1);
      this.parent.controllers.splice(this.parent.controllers.indexOf(this), 1);
      this.parent.$children.removeChild(this.domElement);
    }
  };
  var BooleanController = class extends Controller {
    constructor(parent, object, property) {
      super(parent, object, property, "boolean", "label");
      this.$input = document.createElement("input");
      this.$input.setAttribute("type", "checkbox");
      this.$input.setAttribute("aria-labelledby", this.$name.id);
      this.$widget.appendChild(this.$input);
      this.$input.addEventListener("change", () => {
        this.setValue(this.$input.checked);
        this._callOnFinishChange();
      });
      this.$disable = this.$input;
      this.updateDisplay();
    }
    updateDisplay() {
      this.$input.checked = this.getValue();
      return this;
    }
  };
  function normalizeColorString(string) {
    let match, result;
    if (match = string.match(/(#|0x)?([a-f0-9]{6})/i)) {
      result = match[2];
    } else if (match = string.match(/rgb\(\s*(\d*)\s*,\s*(\d*)\s*,\s*(\d*)\s*\)/)) {
      result = parseInt(match[1]).toString(16).padStart(2, 0) + parseInt(match[2]).toString(16).padStart(2, 0) + parseInt(match[3]).toString(16).padStart(2, 0);
    } else if (match = string.match(/^#?([a-f0-9])([a-f0-9])([a-f0-9])$/i)) {
      result = match[1] + match[1] + match[2] + match[2] + match[3] + match[3];
    }
    if (result) {
      return "#" + result;
    }
    return false;
  }
  var STRING = {
    isPrimitive: true,
    match: (v) => typeof v === "string",
    fromHexString: normalizeColorString,
    toHexString: normalizeColorString
  };
  var INT = {
    isPrimitive: true,
    match: (v) => typeof v === "number",
    fromHexString: (string) => parseInt(string.substring(1), 16),
    toHexString: (value) => "#" + value.toString(16).padStart(6, 0)
  };
  var ARRAY = {
    isPrimitive: false,
    // The arrow function is here to appease tree shakers like esbuild or webpack.
    // See https://esbuild.github.io/api/#tree-shaking
    match: (v) => Array.isArray(v),
    fromHexString(string, target, rgbScale = 1) {
      const int = INT.fromHexString(string);
      target[0] = (int >> 16 & 255) / 255 * rgbScale;
      target[1] = (int >> 8 & 255) / 255 * rgbScale;
      target[2] = (int & 255) / 255 * rgbScale;
    },
    toHexString([r, g, b], rgbScale = 1) {
      rgbScale = 255 / rgbScale;
      const int = r * rgbScale << 16 ^ g * rgbScale << 8 ^ b * rgbScale << 0;
      return INT.toHexString(int);
    }
  };
  var OBJECT = {
    isPrimitive: false,
    match: (v) => Object(v) === v,
    fromHexString(string, target, rgbScale = 1) {
      const int = INT.fromHexString(string);
      target.r = (int >> 16 & 255) / 255 * rgbScale;
      target.g = (int >> 8 & 255) / 255 * rgbScale;
      target.b = (int & 255) / 255 * rgbScale;
    },
    toHexString({ r, g, b }, rgbScale = 1) {
      rgbScale = 255 / rgbScale;
      const int = r * rgbScale << 16 ^ g * rgbScale << 8 ^ b * rgbScale << 0;
      return INT.toHexString(int);
    }
  };
  var FORMATS = [STRING, INT, ARRAY, OBJECT];
  function getColorFormat(value) {
    return FORMATS.find((format) => format.match(value));
  }
  var ColorController = class extends Controller {
    constructor(parent, object, property, rgbScale) {
      super(parent, object, property, "color");
      this.$input = document.createElement("input");
      this.$input.setAttribute("type", "color");
      this.$input.setAttribute("tabindex", -1);
      this.$input.setAttribute("aria-labelledby", this.$name.id);
      this.$text = document.createElement("input");
      this.$text.setAttribute("type", "text");
      this.$text.setAttribute("spellcheck", "false");
      this.$text.setAttribute("aria-labelledby", this.$name.id);
      this.$display = document.createElement("div");
      this.$display.classList.add("display");
      this.$display.appendChild(this.$input);
      this.$widget.appendChild(this.$display);
      this.$widget.appendChild(this.$text);
      this._format = getColorFormat(this.initialValue);
      this._rgbScale = rgbScale;
      this._initialValueHexString = this.save();
      this._textFocused = false;
      this.$input.addEventListener("input", () => {
        this._setValueFromHexString(this.$input.value);
      });
      this.$input.addEventListener("blur", () => {
        this._callOnFinishChange();
      });
      this.$text.addEventListener("input", () => {
        const tryParse = normalizeColorString(this.$text.value);
        if (tryParse) {
          this._setValueFromHexString(tryParse);
        }
      });
      this.$text.addEventListener("focus", () => {
        this._textFocused = true;
        this.$text.select();
      });
      this.$text.addEventListener("blur", () => {
        this._textFocused = false;
        this.updateDisplay();
        this._callOnFinishChange();
      });
      this.$disable = this.$text;
      this.updateDisplay();
    }
    reset() {
      this._setValueFromHexString(this._initialValueHexString);
      return this;
    }
    _setValueFromHexString(value) {
      if (this._format.isPrimitive) {
        const newValue = this._format.fromHexString(value);
        this.setValue(newValue);
      } else {
        this._format.fromHexString(value, this.getValue(), this._rgbScale);
        this._callOnChange();
        this.updateDisplay();
      }
    }
    save() {
      return this._format.toHexString(this.getValue(), this._rgbScale);
    }
    load(value) {
      this._setValueFromHexString(value);
      this._callOnFinishChange();
      return this;
    }
    updateDisplay() {
      this.$input.value = this._format.toHexString(this.getValue(), this._rgbScale);
      if (!this._textFocused) {
        this.$text.value = this.$input.value.substring(1);
      }
      this.$display.style.backgroundColor = this.$input.value;
      return this;
    }
  };
  var FunctionController = class extends Controller {
    constructor(parent, object, property) {
      super(parent, object, property, "function");
      this.$button = document.createElement("button");
      this.$button.appendChild(this.$name);
      this.$widget.appendChild(this.$button);
      this.$button.addEventListener("click", (e) => {
        e.preventDefault();
        this.getValue().call(this.object);
        this._callOnChange();
      });
      this.$button.addEventListener("touchstart", () => {
      }, { passive: true });
      this.$disable = this.$button;
    }
  };
  var NumberController = class extends Controller {
    constructor(parent, object, property, min, max, step) {
      super(parent, object, property, "number");
      this._initInput();
      this.min(min);
      this.max(max);
      const stepExplicit = step !== void 0;
      this.step(stepExplicit ? step : this._getImplicitStep(), stepExplicit);
      this.updateDisplay();
    }
    decimals(decimals) {
      this._decimals = decimals;
      this.updateDisplay();
      return this;
    }
    min(min) {
      this._min = min;
      this._onUpdateMinMax();
      return this;
    }
    max(max) {
      this._max = max;
      this._onUpdateMinMax();
      return this;
    }
    step(step, explicit = true) {
      this._step = step;
      this._stepExplicit = explicit;
      return this;
    }
    updateDisplay() {
      const value = this.getValue();
      if (this._hasSlider) {
        let percent = (value - this._min) / (this._max - this._min);
        percent = Math.max(0, Math.min(percent, 1));
        this.$fill.style.width = percent * 100 + "%";
      }
      if (!this._inputFocused) {
        this.$input.value = this._decimals === void 0 ? value : value.toFixed(this._decimals);
      }
      return this;
    }
    _initInput() {
      this.$input = document.createElement("input");
      this.$input.setAttribute("type", "text");
      this.$input.setAttribute("aria-labelledby", this.$name.id);
      const isTouch = window.matchMedia("(pointer: coarse)").matches;
      if (isTouch) {
        this.$input.setAttribute("type", "number");
        this.$input.setAttribute("step", "any");
      }
      this.$widget.appendChild(this.$input);
      this.$disable = this.$input;
      const onInput = () => {
        let value = parseFloat(this.$input.value);
        if (isNaN(value)) return;
        if (this._stepExplicit) {
          value = this._snap(value);
        }
        this.setValue(this._clamp(value));
      };
      const increment = (delta) => {
        const value = parseFloat(this.$input.value);
        if (isNaN(value)) return;
        this._snapClampSetValue(value + delta);
        this.$input.value = this.getValue();
      };
      const onKeyDown = (e) => {
        if (e.key === "Enter") {
          this.$input.blur();
        }
        if (e.code === "ArrowUp") {
          e.preventDefault();
          increment(this._step * this._arrowKeyMultiplier(e));
        }
        if (e.code === "ArrowDown") {
          e.preventDefault();
          increment(this._step * this._arrowKeyMultiplier(e) * -1);
        }
      };
      const onWheel = (e) => {
        if (this._inputFocused) {
          e.preventDefault();
          increment(this._step * this._normalizeMouseWheel(e));
        }
      };
      let testingForVerticalDrag = false, initClientX, initClientY, prevClientY, initValue, dragDelta;
      const DRAG_THRESH = 5;
      const onMouseDown = (e) => {
        initClientX = e.clientX;
        initClientY = prevClientY = e.clientY;
        testingForVerticalDrag = true;
        initValue = this.getValue();
        dragDelta = 0;
        window.addEventListener("mousemove", onMouseMove);
        window.addEventListener("mouseup", onMouseUp);
      };
      const onMouseMove = (e) => {
        if (testingForVerticalDrag) {
          const dx = e.clientX - initClientX;
          const dy = e.clientY - initClientY;
          if (Math.abs(dy) > DRAG_THRESH) {
            e.preventDefault();
            this.$input.blur();
            testingForVerticalDrag = false;
            this._setDraggingStyle(true, "vertical");
          } else if (Math.abs(dx) > DRAG_THRESH) {
            onMouseUp();
          }
        }
        if (!testingForVerticalDrag) {
          const dy = e.clientY - prevClientY;
          dragDelta -= dy * this._step * this._arrowKeyMultiplier(e);
          if (initValue + dragDelta > this._max) {
            dragDelta = this._max - initValue;
          } else if (initValue + dragDelta < this._min) {
            dragDelta = this._min - initValue;
          }
          this._snapClampSetValue(initValue + dragDelta);
        }
        prevClientY = e.clientY;
      };
      const onMouseUp = () => {
        this._setDraggingStyle(false, "vertical");
        this._callOnFinishChange();
        window.removeEventListener("mousemove", onMouseMove);
        window.removeEventListener("mouseup", onMouseUp);
      };
      const onFocus = () => {
        this._inputFocused = true;
      };
      const onBlur = () => {
        this._inputFocused = false;
        this.updateDisplay();
        this._callOnFinishChange();
      };
      this.$input.addEventListener("input", onInput);
      this.$input.addEventListener("keydown", onKeyDown);
      this.$input.addEventListener("wheel", onWheel, { passive: false });
      this.$input.addEventListener("mousedown", onMouseDown);
      this.$input.addEventListener("focus", onFocus);
      this.$input.addEventListener("blur", onBlur);
    }
    _initSlider() {
      this._hasSlider = true;
      this.$slider = document.createElement("div");
      this.$slider.classList.add("slider");
      this.$fill = document.createElement("div");
      this.$fill.classList.add("fill");
      this.$slider.appendChild(this.$fill);
      this.$widget.insertBefore(this.$slider, this.$input);
      this.domElement.classList.add("hasSlider");
      const map = (v, a, b, c, d) => {
        return (v - a) / (b - a) * (d - c) + c;
      };
      const setValueFromX = (clientX) => {
        const rect = this.$slider.getBoundingClientRect();
        let value = map(clientX, rect.left, rect.right, this._min, this._max);
        this._snapClampSetValue(value);
      };
      const mouseDown = (e) => {
        this._setDraggingStyle(true);
        setValueFromX(e.clientX);
        window.addEventListener("mousemove", mouseMove);
        window.addEventListener("mouseup", mouseUp);
      };
      const mouseMove = (e) => {
        setValueFromX(e.clientX);
      };
      const mouseUp = () => {
        this._callOnFinishChange();
        this._setDraggingStyle(false);
        window.removeEventListener("mousemove", mouseMove);
        window.removeEventListener("mouseup", mouseUp);
      };
      let testingForScroll = false, prevClientX, prevClientY;
      const beginTouchDrag = (e) => {
        e.preventDefault();
        this._setDraggingStyle(true);
        setValueFromX(e.touches[0].clientX);
        testingForScroll = false;
      };
      const onTouchStart = (e) => {
        if (e.touches.length > 1) return;
        if (this._hasScrollBar) {
          prevClientX = e.touches[0].clientX;
          prevClientY = e.touches[0].clientY;
          testingForScroll = true;
        } else {
          beginTouchDrag(e);
        }
        window.addEventListener("touchmove", onTouchMove, { passive: false });
        window.addEventListener("touchend", onTouchEnd);
      };
      const onTouchMove = (e) => {
        if (testingForScroll) {
          const dx = e.touches[0].clientX - prevClientX;
          const dy = e.touches[0].clientY - prevClientY;
          if (Math.abs(dx) > Math.abs(dy)) {
            beginTouchDrag(e);
          } else {
            window.removeEventListener("touchmove", onTouchMove);
            window.removeEventListener("touchend", onTouchEnd);
          }
        } else {
          e.preventDefault();
          setValueFromX(e.touches[0].clientX);
        }
      };
      const onTouchEnd = () => {
        this._callOnFinishChange();
        this._setDraggingStyle(false);
        window.removeEventListener("touchmove", onTouchMove);
        window.removeEventListener("touchend", onTouchEnd);
      };
      const callOnFinishChange = this._callOnFinishChange.bind(this);
      const WHEEL_DEBOUNCE_TIME = 400;
      let wheelFinishChangeTimeout;
      const onWheel = (e) => {
        const isVertical = Math.abs(e.deltaX) < Math.abs(e.deltaY);
        if (isVertical && this._hasScrollBar) return;
        e.preventDefault();
        const delta = this._normalizeMouseWheel(e) * this._step;
        this._snapClampSetValue(this.getValue() + delta);
        this.$input.value = this.getValue();
        clearTimeout(wheelFinishChangeTimeout);
        wheelFinishChangeTimeout = setTimeout(callOnFinishChange, WHEEL_DEBOUNCE_TIME);
      };
      this.$slider.addEventListener("mousedown", mouseDown);
      this.$slider.addEventListener("touchstart", onTouchStart, { passive: false });
      this.$slider.addEventListener("wheel", onWheel, { passive: false });
    }
    _setDraggingStyle(active, axis = "horizontal") {
      if (this.$slider) {
        this.$slider.classList.toggle("active", active);
      }
      document.body.classList.toggle("lil-gui-dragging", active);
      document.body.classList.toggle(`lil-gui-${axis}`, active);
    }
    _getImplicitStep() {
      if (this._hasMin && this._hasMax) {
        return (this._max - this._min) / 1e3;
      }
      return 0.1;
    }
    _onUpdateMinMax() {
      if (!this._hasSlider && this._hasMin && this._hasMax) {
        if (!this._stepExplicit) {
          this.step(this._getImplicitStep(), false);
        }
        this._initSlider();
        this.updateDisplay();
      }
    }
    _normalizeMouseWheel(e) {
      let { deltaX, deltaY } = e;
      if (Math.floor(e.deltaY) !== e.deltaY && e.wheelDelta) {
        deltaX = 0;
        deltaY = -e.wheelDelta / 120;
        deltaY *= this._stepExplicit ? 1 : 10;
      }
      const wheel = deltaX + -deltaY;
      return wheel;
    }
    _arrowKeyMultiplier(e) {
      let mult = this._stepExplicit ? 1 : 10;
      if (e.shiftKey) {
        mult *= 10;
      } else if (e.altKey) {
        mult /= 10;
      }
      return mult;
    }
    _snap(value) {
      let offset = 0;
      if (this._hasMin) {
        offset = this._min;
      } else if (this._hasMax) {
        offset = this._max;
      }
      value -= offset;
      value = Math.round(value / this._step) * this._step;
      value += offset;
      value = parseFloat(value.toPrecision(15));
      return value;
    }
    _clamp(value) {
      if (value < this._min) value = this._min;
      if (value > this._max) value = this._max;
      return value;
    }
    _snapClampSetValue(value) {
      this.setValue(this._clamp(this._snap(value)));
    }
    get _hasScrollBar() {
      const root = this.parent.root.$children;
      return root.scrollHeight > root.clientHeight;
    }
    get _hasMin() {
      return this._min !== void 0;
    }
    get _hasMax() {
      return this._max !== void 0;
    }
  };
  var OptionController = class extends Controller {
    constructor(parent, object, property, options) {
      super(parent, object, property, "option");
      this.$select = document.createElement("select");
      this.$select.setAttribute("aria-labelledby", this.$name.id);
      this.$display = document.createElement("div");
      this.$display.classList.add("display");
      this.$select.addEventListener("change", () => {
        this.setValue(this._values[this.$select.selectedIndex]);
        this._callOnFinishChange();
      });
      this.$select.addEventListener("focus", () => {
        this.$display.classList.add("focus");
      });
      this.$select.addEventListener("blur", () => {
        this.$display.classList.remove("focus");
      });
      this.$widget.appendChild(this.$select);
      this.$widget.appendChild(this.$display);
      this.$disable = this.$select;
      this.options(options);
    }
    options(options) {
      this._values = Array.isArray(options) ? options : Object.values(options);
      this._names = Array.isArray(options) ? options : Object.keys(options);
      this.$select.replaceChildren();
      this._names.forEach((name) => {
        const $option = document.createElement("option");
        $option.textContent = name;
        this.$select.appendChild($option);
      });
      this.updateDisplay();
      return this;
    }
    updateDisplay() {
      const value = this.getValue();
      const index = this._values.indexOf(value);
      this.$select.selectedIndex = index;
      this.$display.textContent = index === -1 ? value : this._names[index];
      return this;
    }
  };
  var StringController = class extends Controller {
    constructor(parent, object, property) {
      super(parent, object, property, "string");
      this.$input = document.createElement("input");
      this.$input.setAttribute("type", "text");
      this.$input.setAttribute("spellcheck", "false");
      this.$input.setAttribute("aria-labelledby", this.$name.id);
      this.$input.addEventListener("input", () => {
        this.setValue(this.$input.value);
      });
      this.$input.addEventListener("keydown", (e) => {
        if (e.code === "Enter") {
          this.$input.blur();
        }
      });
      this.$input.addEventListener("blur", () => {
        this._callOnFinishChange();
      });
      this.$widget.appendChild(this.$input);
      this.$disable = this.$input;
      this.updateDisplay();
    }
    updateDisplay() {
      this.$input.value = this.getValue();
      return this;
    }
  };
  var stylesheet = `.lil-gui {
  font-family: var(--font-family);
  font-size: var(--font-size);
  line-height: 1;
  font-weight: normal;
  font-style: normal;
  text-align: left;
  color: var(--text-color);
  user-select: none;
  -webkit-user-select: none;
  touch-action: manipulation;
  --background-color: #1f1f1f;
  --text-color: #ebebeb;
  --title-background-color: #111111;
  --title-text-color: #ebebeb;
  --widget-color: #424242;
  --hover-color: #4f4f4f;
  --focus-color: #595959;
  --number-color: #2cc9ff;
  --string-color: #a2db3c;
  --font-size: 11px;
  --input-font-size: 11px;
  --font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif;
  --font-family-mono: Menlo, Monaco, Consolas, "Droid Sans Mono", monospace;
  --padding: 4px;
  --spacing: 4px;
  --widget-height: 20px;
  --title-height: calc(var(--widget-height) + var(--spacing) * 1.25);
  --name-width: 45%;
  --slider-knob-width: 2px;
  --slider-input-width: 27%;
  --color-input-width: 27%;
  --slider-input-min-width: 45px;
  --color-input-min-width: 45px;
  --folder-indent: 7px;
  --widget-padding: 0 0 0 3px;
  --widget-border-radius: 2px;
  --checkbox-size: calc(0.75 * var(--widget-height));
  --scrollbar-width: 5px;
}
.lil-gui, .lil-gui * {
  box-sizing: border-box;
  margin: 0;
  padding: 0;
}
.lil-gui.root {
  width: var(--width, 245px);
  display: flex;
  flex-direction: column;
  background: var(--background-color);
}
.lil-gui.root > .title {
  background: var(--title-background-color);
  color: var(--title-text-color);
}
.lil-gui.root > .children {
  overflow-x: hidden;
  overflow-y: auto;
}
.lil-gui.root > .children::-webkit-scrollbar {
  width: var(--scrollbar-width);
  height: var(--scrollbar-width);
  background: var(--background-color);
}
.lil-gui.root > .children::-webkit-scrollbar-thumb {
  border-radius: var(--scrollbar-width);
  background: var(--focus-color);
}
@media (pointer: coarse) {
  .lil-gui.allow-touch-styles, .lil-gui.allow-touch-styles .lil-gui {
    --widget-height: 28px;
    --padding: 6px;
    --spacing: 6px;
    --font-size: 13px;
    --input-font-size: 16px;
    --folder-indent: 10px;
    --scrollbar-width: 7px;
    --slider-input-min-width: 50px;
    --color-input-min-width: 65px;
  }
}
.lil-gui.force-touch-styles, .lil-gui.force-touch-styles .lil-gui {
  --widget-height: 28px;
  --padding: 6px;
  --spacing: 6px;
  --font-size: 13px;
  --input-font-size: 16px;
  --folder-indent: 10px;
  --scrollbar-width: 7px;
  --slider-input-min-width: 50px;
  --color-input-min-width: 65px;
}
.lil-gui.autoPlace {
  max-height: 100%;
  position: fixed;
  top: 0;
  right: 15px;
  z-index: 1001;
}

.lil-gui .controller {
  display: flex;
  align-items: center;
  padding: 0 var(--padding);
  margin: var(--spacing) 0;
}
.lil-gui .controller.disabled {
  opacity: 0.5;
}
.lil-gui .controller.disabled, .lil-gui .controller.disabled * {
  pointer-events: none !important;
}
.lil-gui .controller > .name {
  min-width: var(--name-width);
  flex-shrink: 0;
  white-space: pre;
  padding-right: var(--spacing);
  line-height: var(--widget-height);
}
.lil-gui .controller .widget {
  position: relative;
  display: flex;
  align-items: center;
  width: 100%;
  min-height: var(--widget-height);
}
.lil-gui .controller.string input {
  color: var(--string-color);
}
.lil-gui .controller.boolean {
  cursor: pointer;
}
.lil-gui .controller.color .display {
  width: 100%;
  height: var(--widget-height);
  border-radius: var(--widget-border-radius);
  position: relative;
}
@media (hover: hover) {
  .lil-gui .controller.color .display:hover:before {
    content: " ";
    display: block;
    position: absolute;
    border-radius: var(--widget-border-radius);
    border: 1px solid #fff9;
    top: 0;
    right: 0;
    bottom: 0;
    left: 0;
  }
}
.lil-gui .controller.color input[type=color] {
  opacity: 0;
  width: 100%;
  height: 100%;
  cursor: pointer;
}
.lil-gui .controller.color input[type=text] {
  margin-left: var(--spacing);
  font-family: var(--font-family-mono);
  min-width: var(--color-input-min-width);
  width: var(--color-input-width);
  flex-shrink: 0;
}
.lil-gui .controller.option select {
  opacity: 0;
  position: absolute;
  width: 100%;
  max-width: 100%;
}
.lil-gui .controller.option .display {
  position: relative;
  pointer-events: none;
  border-radius: var(--widget-border-radius);
  height: var(--widget-height);
  line-height: var(--widget-height);
  max-width: 100%;
  overflow: hidden;
  word-break: break-all;
  padding-left: 0.55em;
  padding-right: 1.75em;
  background: var(--widget-color);
}
@media (hover: hover) {
  .lil-gui .controller.option .display.focus {
    background: var(--focus-color);
  }
}
.lil-gui .controller.option .display.active {
  background: var(--focus-color);
}
.lil-gui .controller.option .display:after {
  font-family: "lil-gui";
  content: "\u2195";
  position: absolute;
  top: 0;
  right: 0;
  bottom: 0;
  padding-right: 0.375em;
}
.lil-gui .controller.option .widget,
.lil-gui .controller.option select {
  cursor: pointer;
}
@media (hover: hover) {
  .lil-gui .controller.option .widget:hover .display {
    background: var(--hover-color);
  }
}
.lil-gui .controller.number input {
  color: var(--number-color);
}
.lil-gui .controller.number.hasSlider input {
  margin-left: var(--spacing);
  width: var(--slider-input-width);
  min-width: var(--slider-input-min-width);
  flex-shrink: 0;
}
.lil-gui .controller.number .slider {
  width: 100%;
  height: var(--widget-height);
  background: var(--widget-color);
  border-radius: var(--widget-border-radius);
  padding-right: var(--slider-knob-width);
  overflow: hidden;
  cursor: ew-resize;
  touch-action: pan-y;
}
@media (hover: hover) {
  .lil-gui .controller.number .slider:hover {
    background: var(--hover-color);
  }
}
.lil-gui .controller.number .slider.active {
  background: var(--focus-color);
}
.lil-gui .controller.number .slider.active .fill {
  opacity: 0.95;
}
.lil-gui .controller.number .fill {
  height: 100%;
  border-right: var(--slider-knob-width) solid var(--number-color);
  box-sizing: content-box;
}

.lil-gui-dragging .lil-gui {
  --hover-color: var(--widget-color);
}
.lil-gui-dragging * {
  cursor: ew-resize !important;
}

.lil-gui-dragging.lil-gui-vertical * {
  cursor: ns-resize !important;
}

.lil-gui .title {
  height: var(--title-height);
  font-weight: 600;
  padding: 0 var(--padding);
  width: 100%;
  text-align: left;
  background: none;
  text-decoration-skip: objects;
}
.lil-gui .title:before {
  font-family: "lil-gui";
  content: "\u25BE";
  padding-right: 2px;
  display: inline-block;
}
.lil-gui .title:active {
  background: var(--title-background-color);
  opacity: 0.75;
}
@media (hover: hover) {
  body:not(.lil-gui-dragging) .lil-gui .title:hover {
    background: var(--title-background-color);
    opacity: 0.85;
  }
  .lil-gui .title:focus {
    text-decoration: underline var(--focus-color);
  }
}
.lil-gui.root > .title:focus {
  text-decoration: none !important;
}
.lil-gui.closed > .title:before {
  content: "\u25B8";
}
.lil-gui.closed > .children {
  transform: translateY(-7px);
  opacity: 0;
}
.lil-gui.closed:not(.transition) > .children {
  display: none;
}
.lil-gui.transition > .children {
  transition-duration: 300ms;
  transition-property: height, opacity, transform;
  transition-timing-function: cubic-bezier(0.2, 0.6, 0.35, 1);
  overflow: hidden;
  pointer-events: none;
}
.lil-gui .children:empty:before {
  content: "Empty";
  padding: 0 var(--padding);
  margin: var(--spacing) 0;
  display: block;
  height: var(--widget-height);
  font-style: italic;
  line-height: var(--widget-height);
  opacity: 0.5;
}
.lil-gui.root > .children > .lil-gui > .title {
  border: 0 solid var(--widget-color);
  border-width: 1px 0;
  transition: border-color 300ms;
}
.lil-gui.root > .children > .lil-gui.closed > .title {
  border-bottom-color: transparent;
}
.lil-gui + .controller {
  border-top: 1px solid var(--widget-color);
  margin-top: 0;
  padding-top: var(--spacing);
}
.lil-gui .lil-gui .lil-gui > .title {
  border: none;
}
.lil-gui .lil-gui .lil-gui > .children {
  border: none;
  margin-left: var(--folder-indent);
  border-left: 2px solid var(--widget-color);
}
.lil-gui .lil-gui .controller {
  border: none;
}

.lil-gui label, .lil-gui input, .lil-gui button {
  -webkit-tap-highlight-color: transparent;
}
.lil-gui input {
  border: 0;
  outline: none;
  font-family: var(--font-family);
  font-size: var(--input-font-size);
  border-radius: var(--widget-border-radius);
  height: var(--widget-height);
  background: var(--widget-color);
  color: var(--text-color);
  width: 100%;
}
@media (hover: hover) {
  .lil-gui input:hover {
    background: var(--hover-color);
  }
  .lil-gui input:active {
    background: var(--focus-color);
  }
}
.lil-gui input:disabled {
  opacity: 1;
}
.lil-gui input[type=text],
.lil-gui input[type=number] {
  padding: var(--widget-padding);
  -moz-appearance: textfield;
}
.lil-gui input[type=text]:focus,
.lil-gui input[type=number]:focus {
  background: var(--focus-color);
}
.lil-gui input[type=checkbox] {
  appearance: none;
  width: var(--checkbox-size);
  height: var(--checkbox-size);
  border-radius: var(--widget-border-radius);
  text-align: center;
  cursor: pointer;
}
.lil-gui input[type=checkbox]:checked:before {
  font-family: "lil-gui";
  content: "\u2713";
  font-size: var(--checkbox-size);
  line-height: var(--checkbox-size);
}
@media (hover: hover) {
  .lil-gui input[type=checkbox]:focus {
    box-shadow: inset 0 0 0 1px var(--focus-color);
  }
}
.lil-gui button {
  outline: none;
  cursor: pointer;
  font-family: var(--font-family);
  font-size: var(--font-size);
  color: var(--text-color);
  width: 100%;
  border: none;
}
.lil-gui .controller button {
  height: var(--widget-height);
  text-transform: none;
  background: var(--widget-color);
  border-radius: var(--widget-border-radius);
}
@media (hover: hover) {
  .lil-gui .controller button:hover {
    background: var(--hover-color);
  }
  .lil-gui .controller button:focus {
    box-shadow: inset 0 0 0 1px var(--focus-color);
  }
}
.lil-gui .controller button:active {
  background: var(--focus-color);
}

@font-face {
  font-family: "lil-gui";
  src: url("data:application/font-woff;charset=utf-8;base64,d09GRgABAAAAAAUsAAsAAAAACJwAAQAAAAAAAAAAAAAAAAAAAAAAAAAAAABHU1VCAAABCAAAAH4AAADAImwmYE9TLzIAAAGIAAAAPwAAAGBKqH5SY21hcAAAAcgAAAD0AAACrukyyJBnbHlmAAACvAAAAF8AAACEIZpWH2hlYWQAAAMcAAAAJwAAADZfcj2zaGhlYQAAA0QAAAAYAAAAJAC5AHhobXR4AAADXAAAABAAAABMAZAAAGxvY2EAAANsAAAAFAAAACgCEgIybWF4cAAAA4AAAAAeAAAAIAEfABJuYW1lAAADoAAAASIAAAIK9SUU/XBvc3QAAATEAAAAZgAAAJCTcMc2eJxVjbEOgjAURU+hFRBK1dGRL+ALnAiToyMLEzFpnPz/eAshwSa97517c/MwwJmeB9kwPl+0cf5+uGPZXsqPu4nvZabcSZldZ6kfyWnomFY/eScKqZNWupKJO6kXN3K9uCVoL7iInPr1X5baXs3tjuMqCtzEuagm/AAlzQgPAAB4nGNgYRBlnMDAysDAYM/gBiT5oLQBAwuDJAMDEwMrMwNWEJDmmsJwgCFeXZghBcjlZMgFCzOiKOIFAB71Bb8AeJy1kjFuwkAQRZ+DwRAwBtNQRUGKQ8OdKCAWUhAgKLhIuAsVSpWz5Bbkj3dEgYiUIszqWdpZe+Z7/wB1oCYmIoboiwiLT2WjKl/jscrHfGg/pKdMkyklC5Zs2LEfHYpjcRoPzme9MWWmk3dWbK9ObkWkikOetJ554fWyoEsmdSlt+uR0pCJR34b6t/TVg1SY3sYvdf8vuiKrpyaDXDISiegp17p7579Gp3p++y7HPAiY9pmTibljrr85qSidtlg4+l25GLCaS8e6rRxNBmsnERunKbaOObRz7N72ju5vdAjYpBXHgJylOAVsMseDAPEP8LYoUHicY2BiAAEfhiAGJgZWBgZ7RnFRdnVJELCQlBSRlATJMoLV2DK4glSYs6ubq5vbKrJLSbGrgEmovDuDJVhe3VzcXFwNLCOILB/C4IuQ1xTn5FPilBTj5FPmBAB4WwoqAHicY2BkYGAA4sk1sR/j+W2+MnAzpDBgAyEMQUCSg4EJxAEAwUgFHgB4nGNgZGBgSGFggJMhDIwMqEAYAByHATJ4nGNgAIIUNEwmAABl3AGReJxjYAACIQYlBiMGJ3wQAEcQBEV4nGNgZGBgEGZgY2BiAAEQyQWEDAz/wXwGAAsPATIAAHicXdBNSsNAHAXwl35iA0UQXYnMShfS9GPZA7T7LgIu03SSpkwzYTIt1BN4Ak/gKTyAeCxfw39jZkjymzcvAwmAW/wgwHUEGDb36+jQQ3GXGot79L24jxCP4gHzF/EIr4jEIe7wxhOC3g2TMYy4Q7+Lu/SHuEd/ivt4wJd4wPxbPEKMX3GI5+DJFGaSn4qNzk8mcbKSR6xdXdhSzaOZJGtdapd4vVPbi6rP+cL7TGXOHtXKll4bY1Xl7EGnPtp7Xy2n00zyKLVHfkHBa4IcJ2oD3cgggWvt/V/FbDrUlEUJhTn/0azVWbNTNr0Ens8de1tceK9xZmfB1CPjOmPH4kitmvOubcNpmVTN3oFJyjzCvnmrwhJTzqzVj9jiSX911FjeAAB4nG3HMRKCMBBA0f0giiKi4DU8k0V2GWbIZDOh4PoWWvq6J5V8If9NVNQcaDhyouXMhY4rPTcG7jwYmXhKq8Wz+p762aNaeYXom2n3m2dLTVgsrCgFJ7OTmIkYbwIbC6vIB7WmFfAAAA==") format("woff");
}`;
  function _injectStyles(cssContent) {
    const injected = document.createElement("style");
    injected.innerHTML = cssContent;
    const before = document.querySelector("head link[rel=stylesheet], head style");
    if (before) {
      document.head.insertBefore(injected, before);
    } else {
      document.head.appendChild(injected);
    }
  }
  var stylesInjected = false;
  var GUI = class _GUI {
    /**
     * Creates a panel that holds controllers.
     * @example
     * new GUI();
     * new GUI( { container: document.getElementById( 'custom' ) } );
     *
     * @param {object} [options]
     * @param {boolean} [options.autoPlace=true]
     * Adds the GUI to `document.body` and fixes it to the top right of the page.
     *
     * @param {HTMLElement} [options.container]
     * Adds the GUI to this DOM element. Overrides `autoPlace`.
     *
     * @param {number} [options.width=245]
     * Width of the GUI in pixels, usually set when name labels become too long. Note that you can make
     * name labels wider in CSS with `.lil‑gui { ‑‑name‑width: 55% }`.
     *
     * @param {string} [options.title=Controls]
     * Name to display in the title bar.
     *
     * @param {boolean} [options.closeFolders=false]
     * Pass `true` to close all folders in this GUI by default.
     *
     * @param {boolean} [options.injectStyles=true]
     * Injects the default stylesheet into the page if this is the first GUI.
     * Pass `false` to use your own stylesheet.
     *
     * @param {number} [options.touchStyles=true]
     * Makes controllers larger on touch devices. Pass `false` to disable touch styles.
     *
     * @param {GUI} [options.parent]
     * Adds this GUI as a child in another GUI. Usually this is done for you by `addFolder()`.
     */
    constructor({
      parent,
      autoPlace = parent === void 0,
      container,
      width,
      title = "Controls",
      closeFolders = false,
      injectStyles = true,
      touchStyles = true
    } = {}) {
      this.parent = parent;
      this.root = parent ? parent.root : this;
      this.children = [];
      this.controllers = [];
      this.folders = [];
      this._closed = false;
      this._hidden = false;
      this.domElement = document.createElement("div");
      this.domElement.classList.add("lil-gui");
      this.$title = document.createElement("button");
      this.$title.classList.add("title");
      this.$title.setAttribute("aria-expanded", true);
      this.$title.addEventListener("click", () => this.openAnimated(this._closed));
      this.$title.addEventListener("touchstart", () => {
      }, { passive: true });
      this.$children = document.createElement("div");
      this.$children.classList.add("children");
      this.domElement.appendChild(this.$title);
      this.domElement.appendChild(this.$children);
      this.title(title);
      if (this.parent) {
        this.parent.children.push(this);
        this.parent.folders.push(this);
        this.parent.$children.appendChild(this.domElement);
        return;
      }
      this.domElement.classList.add("root");
      if (touchStyles) {
        this.domElement.classList.add("allow-touch-styles");
      }
      if (!stylesInjected && injectStyles) {
        _injectStyles(stylesheet);
        stylesInjected = true;
      }
      if (container) {
        container.appendChild(this.domElement);
      } else if (autoPlace) {
        this.domElement.classList.add("autoPlace");
        document.body.appendChild(this.domElement);
      }
      if (width) {
        this.domElement.style.setProperty("--width", width + "px");
      }
      this._closeFolders = closeFolders;
    }
    /**
     * Adds a controller to the GUI, inferring controller type using the `typeof` operator.
     * @example
     * gui.add( object, 'property' );
     * gui.add( object, 'number', 0, 100, 1 );
     * gui.add( object, 'options', [ 1, 2, 3 ] );
     *
     * @param {object} object The object the controller will modify.
     * @param {string} property Name of the property to control.
     * @param {number|object|Array} [$1] Minimum value for number controllers, or the set of
     * selectable values for a dropdown.
     * @param {number} [max] Maximum value for number controllers.
     * @param {number} [step] Step value for number controllers.
     * @returns {Controller}
     */
    add(object, property, $1, max, step) {
      if (Object($1) === $1) {
        return new OptionController(this, object, property, $1);
      }
      const initialValue = object[property];
      switch (typeof initialValue) {
        case "number":
          return new NumberController(this, object, property, $1, max, step);
        case "boolean":
          return new BooleanController(this, object, property);
        case "string":
          return new StringController(this, object, property);
        case "function":
          return new FunctionController(this, object, property);
      }
      console.error(`gui.add failed
	property:`, property, `
	object:`, object, `
	value:`, initialValue);
    }
    /**
     * Adds a color controller to the GUI.
     * @example
     * params = {
     * 	cssColor: '#ff00ff',
     * 	rgbColor: { r: 0, g: 0.2, b: 0.4 },
     * 	customRange: [ 0, 127, 255 ],
     * };
     *
     * gui.addColor( params, 'cssColor' );
     * gui.addColor( params, 'rgbColor' );
     * gui.addColor( params, 'customRange', 255 );
     *
     * @param {object} object The object the controller will modify.
     * @param {string} property Name of the property to control.
     * @param {number} rgbScale Maximum value for a color channel when using an RGB color. You may
     * need to set this to 255 if your colors are too bright.
     * @returns {Controller}
     */
    addColor(object, property, rgbScale = 1) {
      return new ColorController(this, object, property, rgbScale);
    }
    /**
     * Adds a folder to the GUI, which is just another GUI. This method returns
     * the nested GUI so you can add controllers to it.
     * @example
     * const folder = gui.addFolder( 'Position' );
     * folder.add( position, 'x' );
     * folder.add( position, 'y' );
     * folder.add( position, 'z' );
     *
     * @param {string} title Name to display in the folder's title bar.
     * @returns {GUI}
     */
    addFolder(title) {
      const folder = new _GUI({ parent: this, title });
      if (this.root._closeFolders) folder.close();
      return folder;
    }
    /**
     * Recalls values that were saved with `gui.save()`.
     * @param {object} obj
     * @param {boolean} recursive Pass false to exclude folders descending from this GUI.
     * @returns {this}
     */
    load(obj, recursive = true) {
      if (obj.controllers) {
        this.controllers.forEach((c) => {
          if (c instanceof FunctionController) return;
          if (c._name in obj.controllers) {
            c.load(obj.controllers[c._name]);
          }
        });
      }
      if (recursive && obj.folders) {
        this.folders.forEach((f) => {
          if (f._title in obj.folders) {
            f.load(obj.folders[f._title]);
          }
        });
      }
      return this;
    }
    /**
     * Returns an object mapping controller names to values. The object can be passed to `gui.load()` to
     * recall these values.
     * @example
     * {
     * 	controllers: {
     * 		prop1: 1,
     * 		prop2: 'value',
     * 		...
     * 	},
     * 	folders: {
     * 		folderName1: { controllers, folders },
     * 		folderName2: { controllers, folders }
     * 		...
     * 	}
     * }
     *
     * @param {boolean} recursive Pass false to exclude folders descending from this GUI.
     * @returns {object}
     */
    save(recursive = true) {
      const obj = {
        controllers: {},
        folders: {}
      };
      this.controllers.forEach((c) => {
        if (c instanceof FunctionController) return;
        if (c._name in obj.controllers) {
          throw new Error(`Cannot save GUI with duplicate property "${c._name}"`);
        }
        obj.controllers[c._name] = c.save();
      });
      if (recursive) {
        this.folders.forEach((f) => {
          if (f._title in obj.folders) {
            throw new Error(`Cannot save GUI with duplicate folder "${f._title}"`);
          }
          obj.folders[f._title] = f.save();
        });
      }
      return obj;
    }
    /**
     * Opens a GUI or folder. GUI and folders are open by default.
     * @param {boolean} open Pass false to close.
     * @returns {this}
     * @example
     * gui.open(); // open
     * gui.open( false ); // close
     * gui.open( gui._closed ); // toggle
     */
    open(open = true) {
      this._setClosed(!open);
      this.$title.setAttribute("aria-expanded", !this._closed);
      this.domElement.classList.toggle("closed", this._closed);
      return this;
    }
    /**
     * Closes the GUI.
     * @returns {this}
     */
    close() {
      return this.open(false);
    }
    _setClosed(closed) {
      if (this._closed === closed) return;
      this._closed = closed;
      this._callOnOpenClose(this);
    }
    /**
     * Shows the GUI after it's been hidden.
     * @param {boolean} show
     * @returns {this}
     * @example
     * gui.show();
     * gui.show( false ); // hide
     * gui.show( gui._hidden ); // toggle
     */
    show(show = true) {
      this._hidden = !show;
      this.domElement.style.display = this._hidden ? "none" : "";
      return this;
    }
    /**
     * Hides the GUI.
     * @returns {this}
     */
    hide() {
      return this.show(false);
    }
    openAnimated(open = true) {
      this._setClosed(!open);
      this.$title.setAttribute("aria-expanded", !this._closed);
      requestAnimationFrame(() => {
        const initialHeight = this.$children.clientHeight;
        this.$children.style.height = initialHeight + "px";
        this.domElement.classList.add("transition");
        const onTransitionEnd = (e) => {
          if (e.target !== this.$children) return;
          this.$children.style.height = "";
          this.domElement.classList.remove("transition");
          this.$children.removeEventListener("transitionend", onTransitionEnd);
        };
        this.$children.addEventListener("transitionend", onTransitionEnd);
        const targetHeight = !open ? 0 : this.$children.scrollHeight;
        this.domElement.classList.toggle("closed", !open);
        requestAnimationFrame(() => {
          this.$children.style.height = targetHeight + "px";
        });
      });
      return this;
    }
    /**
     * Change the title of this GUI.
     * @param {string} title
     * @returns {this}
     */
    title(title) {
      this._title = title;
      this.$title.textContent = title;
      return this;
    }
    /**
     * Resets all controllers to their initial values.
     * @param {boolean} recursive Pass false to exclude folders descending from this GUI.
     * @returns {this}
     */
    reset(recursive = true) {
      const controllers = recursive ? this.controllersRecursive() : this.controllers;
      controllers.forEach((c) => c.reset());
      return this;
    }
    /**
     * Pass a function to be called whenever a controller in this GUI changes.
     * @param {function({object:object, property:string, value:any, controller:Controller})} callback
     * @returns {this}
     * @example
     * gui.onChange( event => {
     * 	event.object     // object that was modified
     * 	event.property   // string, name of property
     * 	event.value      // new value of controller
     * 	event.controller // controller that was modified
     * } );
     */
    onChange(callback) {
      this._onChange = callback;
      return this;
    }
    _callOnChange(controller) {
      if (this.parent) {
        this.parent._callOnChange(controller);
      }
      if (this._onChange !== void 0) {
        this._onChange.call(this, {
          object: controller.object,
          property: controller.property,
          value: controller.getValue(),
          controller
        });
      }
    }
    /**
     * Pass a function to be called whenever a controller in this GUI has finished changing.
     * @param {function({object:object, property:string, value:any, controller:Controller})} callback
     * @returns {this}
     * @example
     * gui.onFinishChange( event => {
     * 	event.object     // object that was modified
     * 	event.property   // string, name of property
     * 	event.value      // new value of controller
     * 	event.controller // controller that was modified
     * } );
     */
    onFinishChange(callback) {
      this._onFinishChange = callback;
      return this;
    }
    _callOnFinishChange(controller) {
      if (this.parent) {
        this.parent._callOnFinishChange(controller);
      }
      if (this._onFinishChange !== void 0) {
        this._onFinishChange.call(this, {
          object: controller.object,
          property: controller.property,
          value: controller.getValue(),
          controller
        });
      }
    }
    /**
     * Pass a function to be called when this GUI or its descendants are opened or closed.
     * @param {function(GUI)} callback
     * @returns {this}
     * @example
     * gui.onOpenClose( changedGUI => {
     * 	console.log( changedGUI._closed );
     * } );
     */
    onOpenClose(callback) {
      this._onOpenClose = callback;
      return this;
    }
    _callOnOpenClose(changedGUI) {
      if (this.parent) {
        this.parent._callOnOpenClose(changedGUI);
      }
      if (this._onOpenClose !== void 0) {
        this._onOpenClose.call(this, changedGUI);
      }
    }
    /**
     * Destroys all DOM elements and event listeners associated with this GUI.
     */
    destroy() {
      if (this.parent) {
        this.parent.children.splice(this.parent.children.indexOf(this), 1);
        this.parent.folders.splice(this.parent.folders.indexOf(this), 1);
      }
      if (this.domElement.parentElement) {
        this.domElement.parentElement.removeChild(this.domElement);
      }
      Array.from(this.children).forEach((c) => c.destroy());
    }
    /**
     * Returns an array of controllers contained by this GUI and its descendents.
     * @returns {Controller[]}
     */
    controllersRecursive() {
      let controllers = Array.from(this.controllers);
      this.folders.forEach((f) => {
        controllers = controllers.concat(f.controllersRecursive());
      });
      return controllers;
    }
    /**
     * Returns an array of folders contained by this GUI and its descendents.
     * @returns {GUI[]}
     */
    foldersRecursive() {
      let folders = Array.from(this.folders);
      this.folders.forEach((f) => {
        folders = folders.concat(f.foldersRecursive());
      });
      return folders;
    }
  };

  // src/modules/flutieHero/main.ts
  var _FlutedGlassSlideshow = class _FlutedGlassSlideshow {
    constructor(manifest, root = "#canvasContainer", options) {
      // Instance properties
      __publicField(this, "rootElement");
      __publicField(this, "canvas");
      __publicField(this, "gl");
      __publicField(this, "slideManifest");
      __publicField(this, "slides");
      __publicField(this, "images");
      __publicField(this, "assetCache");
      __publicField(this, "lowBw");
      __publicField(this, "pendingVideoLoads");
      __publicField(this, "currentImageIndex");
      __publicField(this, "nextImageIndex");
      __publicField(this, "isLoading");
      __publicField(this, "startTime");
      __publicField(this, "slideStartTime");
      __publicField(this, "isPlaying");
      __publicField(this, "pausedTime");
      __publicField(this, "videosPlayingBeforePause");
      __publicField(this, "lastDisplayedTime");
      __publicField(this, "wasPlayingBeforeVisibilityHidden");
      __publicField(this, "autoPausedForVisibility");
      __publicField(this, "isContextLost");
      __publicField(this, "lastCrossfadeProgress");
      __publicField(this, "controls");
      __publicField(this, "debugEnabled");
      __publicField(this, "isMobileViewport");
      __publicField(this, "isMobileSafari");
      __publicField(this, "prefersReducedMotion");
      __publicField(this, "reducedMotionActive");
      __publicField(this, "pendingReducedMotion");
      __publicField(this, "wasPlayingBeforeReducedMotion");
      __publicField(this, "gui");
      __publicField(this, "desktopFrequencyController");
      __publicField(this, "mobileFrequencyController");
      __publicField(this, "desktopFluteAngleController");
      __publicField(this, "mobileFluteAngleController");
      __publicField(this, "desktopGradientSizeController");
      __publicField(this, "mobileGradientSizeController");
      __publicField(this, "desktopGradientOpacityController");
      __publicField(this, "mobileGradientOpacityController");
      __publicField(this, "desktopGradientScaleXController");
      __publicField(this, "mobileGradientScaleXController");
      __publicField(this, "desktopGradientScaleYController");
      __publicField(this, "mobileGradientScaleYController");
      __publicField(this, "gradientColorController");
      __publicField(this, "overlayOpacityController");
      __publicField(this, "overlayColorController");
      __publicField(this, "overlayBlendModeController");
      __publicField(this, "flutedDurationController");
      __publicField(this, "revealDurationController");
      __publicField(this, "clearDurationController");
      __publicField(this, "crossfadeDurationController");
      __publicField(this, "slideDurationController");
      __publicField(this, "statusTimeout");
      __publicField(this, "hasRevealedCanvas");
      __publicField(this, "pendingCanvasRevealFrame");
      __publicField(this, "initialCanvasTransition");
      __publicField(this, "gradientColorVec");
      __publicField(this, "overlayColorVec");
      __publicField(this, "overlayBlendModeValue");
      __publicField(this, "flutingEnabled");
      __publicField(this, "hiddenMediaContainer");
      __publicField(this, "kenBurnsParams");
      __publicField(this, "overlayDebugLastLog");
      __publicField(this, "slideDurations");
      __publicField(this, "playPauseButton");
      __publicField(this, "playIcon");
      __publicField(this, "pauseIcon");
      __publicField(this, "progressRing");
      __publicField(this, "timeDisplay");
      __publicField(this, "mediaControlsContainer");
      __publicField(this, "program");
      __publicField(this, "positionLocation");
      __publicField(this, "texCoordLocation");
      __publicField(this, "resolutionLocation");
      __publicField(this, "imageResolutionLocation");
      __publicField(this, "nextImageResolutionLocation");
      __publicField(this, "timeLocation");
      __publicField(this, "imageLocation");
      __publicField(this, "nextImageLocation");
      __publicField(this, "ampLocation");
      __publicField(this, "freqLocation");
      __publicField(this, "driftSpeedLocation");
      __publicField(this, "chromaticAberrationLocation");
      __publicField(this, "diagonalDirectionLocation");
      __publicField(this, "stainScaleLocation");
      __publicField(this, "stainIntensityLocation");
      __publicField(this, "noiseInfluenceLocation");
      __publicField(this, "colorBleedLocation");
      __publicField(this, "highlightLocation");
      __publicField(this, "shadowLocation");
      __publicField(this, "highlightFocusLocation");
      __publicField(this, "bevelIntensityLocation");
      __publicField(this, "bevelWidthLocation");
      __publicField(this, "featherLocation");
      __publicField(this, "revealLocation");
      __publicField(this, "crossfadeLocation");
      __publicField(this, "zoomCenterLocation");
      __publicField(this, "zoomFactorLocation");
      __publicField(this, "nextZoomCenterLocation");
      __publicField(this, "nextZoomFactorLocation");
      __publicField(this, "fluteAngleLocation");
      __publicField(this, "gradientRadiusLocation");
      __publicField(this, "gradientOpacityLocation");
      __publicField(this, "gradientColorLocation");
      __publicField(this, "gradientScaleLocation");
      __publicField(this, "gradientEnabledLocation");
      __publicField(this, "overlayColorLocation");
      __publicField(this, "overlayOpacityLocation");
      __publicField(this, "overlayBlendModeLocation");
      __publicField(this, "flutingEnabledLocation");
      __publicField(this, "positionBuffer");
      __publicField(this, "texCoordBuffer");
      const disableFluting = Boolean(options?.noFluting);
      this.flutingEnabled = !disableFluting;
      this.rootElement = this.resolveRootElement(root);
      if (!this.rootElement) {
        console.error("FlutedGlassSlideshow root element not found");
        return;
      }
      this.canvas = this.scopedQuery(".flute-canvas");
      if (!this.canvas) {
        console.error("FlutedGlassSlideshow canvas element not found");
        this.showStatusMessage("Canvas element missing");
        return;
      }
      if (typeof this.canvas.getContext !== "function") {
        console.error("FlutedGlassSlideshow canvas element is invalid");
        this.showStatusMessage("Canvas element invalid");
        return;
      }
      this.initializeCanvasVisibility();
      const contextOptions = {
        alpha: false,
        antialias: false,
        depth: false,
        stencil: false,
        preserveDrawingBuffer: false,
        powerPreference: "default"
      };
      this.gl = this.canvas.getContext("webgl", contextOptions) || this.canvas.getContext("experimental-webgl", contextOptions);
      if (!this.gl) {
        console.error("WebGL not supported or failed to create context");
        this.showStatusMessage("WebGL not supported");
        return;
      }
      const isMobileSafari = /iPad|iPhone|iPod/.test(navigator.userAgent) && !window.MSStream;
      if (isMobileSafari) {
        this.isMobileSafari = true;
        document.addEventListener("touchstart", () => {
        }, { once: true });
      } else {
        this.isMobileSafari = false;
      }
      this.slideManifest = manifest;
      this.slides = [];
      this.images = [];
      this.assetCache = /* @__PURE__ */ new Map();
      this.lowBw = false;
      this.pendingVideoLoads = /* @__PURE__ */ new Set();
      this.currentImageIndex = 0;
      this.nextImageIndex = 1;
      this.isLoading = true;
      this.startTime = Date.now();
      this.slideStartTime = 0;
      this.isPlaying = true;
      this.pausedTime = null;
      this.videosPlayingBeforePause = /* @__PURE__ */ new Set();
      this.lastDisplayedTime = -1;
      this.wasPlayingBeforeVisibilityHidden = false;
      this.autoPausedForVisibility = false;
      this.isContextLost = false;
      this.lastCrossfadeProgress = 0;
      this.controls = {
        // Fluted glass
        freq: _FlutedGlassSlideshow.DEFAULT_DESKTOP_FREQ,
        desktopFrequency: _FlutedGlassSlideshow.DEFAULT_DESKTOP_FREQ,
        mobileFrequency: _FlutedGlassSlideshow.DEFAULT_MOBILE_FREQ,
        amp: 0.0255,
        driftSpeed: 0.543,
        chromaticAberration: 0.04,
        reverseDirection: false,
        desktopFluteAngle: 0.36,
        mobileFluteAngle: -0.11,
        fluteAngle: 0.36,
        // Lighting
        highlight: 0.02,
        shadow: 0.02,
        highlightFocus: 10,
        bevelIntensity: 95e-4,
        bevelWidth: 0.195,
        // Glass texture
        stainScale: 5,
        stainIntensity: 0,
        noiseInfluence: 0,
        colorBleed: 0,
        // Reveal behaviour
        feather: _FlutedGlassSlideshow.DEFAULT_FEATHER,
        keepFluted: false,
        // Ken Burns
        zoomMin: 1.08,
        zoomMax: 1.1,
        // Timing (milliseconds)
        flutedDuration: _FlutedGlassSlideshow.DEFAULT_FLUTED_DURATION_MS,
        revealDuration: _FlutedGlassSlideshow.DEFAULT_REVEAL_DURATION_MS,
        clearDuration: _FlutedGlassSlideshow.DEFAULT_CLEAR_DURATION_MS,
        crossfadeDuration: _FlutedGlassSlideshow.DEFAULT_CROSSFADE_DURATION_MS,
        // Slide timing (seconds)
        slideDurationSeconds: _FlutedGlassSlideshow.DEFAULT_SLIDE_DURATION_SECONDS,
        // Slide management
        transitionType: 0,
        // 0=wave (only implemented transition type)
        // Appearance
        gradientSize: _FlutedGlassSlideshow.DEFAULT_DESKTOP_GRADIENT_SIZE,
        desktopGradientSize: _FlutedGlassSlideshow.DEFAULT_DESKTOP_GRADIENT_SIZE,
        mobileGradientSize: _FlutedGlassSlideshow.DEFAULT_MOBILE_GRADIENT_SIZE,
        gradientOpacity: _FlutedGlassSlideshow.DEFAULT_MOBILE_GRADIENT_OPACITY,
        desktopGradientOpacity: _FlutedGlassSlideshow.DEFAULT_DESKTOP_GRADIENT_OPACITY,
        mobileGradientOpacity: _FlutedGlassSlideshow.DEFAULT_MOBILE_GRADIENT_OPACITY,
        gradientScaleX: _FlutedGlassSlideshow.DEFAULT_DESKTOP_GRADIENT_SCALE_X,
        desktopGradientScaleX: _FlutedGlassSlideshow.DEFAULT_DESKTOP_GRADIENT_SCALE_X,
        mobileGradientScaleX: _FlutedGlassSlideshow.DEFAULT_MOBILE_GRADIENT_SCALE_X,
        gradientScaleY: _FlutedGlassSlideshow.DEFAULT_DESKTOP_GRADIENT_SCALE_Y,
        desktopGradientScaleY: _FlutedGlassSlideshow.DEFAULT_DESKTOP_GRADIENT_SCALE_Y,
        mobileGradientScaleY: _FlutedGlassSlideshow.DEFAULT_MOBILE_GRADIENT_SCALE_Y,
        gradientEnabled: true,
        gradientColorHex: _FlutedGlassSlideshow.DEFAULT_GRADIENT_COLOR_HEX,
        overlayOpacity: _FlutedGlassSlideshow.DEFAULT_OVERLAY_OPACITY,
        overlayColorHex: _FlutedGlassSlideshow.DEFAULT_OVERLAY_COLOR_HEX,
        overlayBlendMode: _FlutedGlassSlideshow.DEFAULT_OVERLAY_BLEND_MODE,
        backgroundColor: { r: 0, g: 0, b: 0 },
        // Debug
        showDebugInfo: true,
        pauseAnimation: false,
        keepFlutingActive: false,
        // Keep fluting effect active for experimentation
        // Playback
        singlePlay: options?.singlePlay ?? false
      };
      if (!this.flutingEnabled) {
        this.applyNoFlutingVisualOverrides();
        this.setGlobalSlideDurationSeconds(this.controls.slideDurationSeconds);
      }
      this.debugEnabled = window.location.hash === "#debug-flutes";
      this.controls.showDebugInfo = this.debugEnabled;
      this.isMobileViewport = window.innerWidth <= _FlutedGlassSlideshow.MOBILE_BREAKPOINT;
      this.updateFrequencyForViewport();
      this.prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      this.reducedMotionActive = false;
      this.pendingReducedMotion = false;
      this.wasPlayingBeforeReducedMotion = false;
      window.addEventListener("hashchange", () => {
        const shouldEnableDebug = window.location.hash === "#debug-flutes";
        if (shouldEnableDebug === this.debugEnabled) {
          return;
        }
        this.debugEnabled = shouldEnableDebug;
        this.controls.showDebugInfo = shouldEnableDebug;
        if (shouldEnableDebug) {
          this.setupControls();
        } else if (this.gui) {
          this.gui.destroy();
          this.gui = null;
          this.desktopFrequencyController = null;
          this.mobileFrequencyController = null;
          this.desktopFluteAngleController = null;
          this.mobileFluteAngleController = null;
          this.desktopGradientSizeController = null;
          this.mobileGradientSizeController = null;
          this.desktopGradientOpacityController = null;
          this.mobileGradientOpacityController = null;
          this.desktopGradientScaleXController = null;
          this.mobileGradientScaleXController = null;
          this.desktopGradientScaleYController = null;
          this.mobileGradientScaleYController = null;
          this.gradientColorController = null;
          this.overlayOpacityController = null;
          this.overlayColorController = null;
          this.overlayBlendModeController = null;
          this.flutedDurationController = null;
          this.revealDurationController = null;
          this.clearDurationController = null;
          this.crossfadeDurationController = null;
          this.slideDurationController = null;
        }
        this.updateStatus();
      });
      this.log("info", "FlutedGlassSlideshow constructor");
      this.gui = null;
      this.desktopFrequencyController = null;
      this.mobileFrequencyController = null;
      this.desktopFluteAngleController = null;
      this.mobileFluteAngleController = null;
      this.desktopGradientSizeController = null;
      this.mobileGradientSizeController = null;
      this.desktopGradientOpacityController = null;
      this.mobileGradientOpacityController = null;
      this.desktopGradientScaleXController = null;
      this.mobileGradientScaleXController = null;
      this.desktopGradientScaleYController = null;
      this.mobileGradientScaleYController = null;
      this.gradientColorController = null;
      this.overlayOpacityController = null;
      this.overlayColorController = null;
      this.overlayBlendModeController = null;
      this.flutedDurationController = null;
      this.revealDurationController = null;
      this.clearDurationController = null;
      this.crossfadeDurationController = null;
      this.slideDurationController = null;
      this.statusTimeout = null;
      this.hasRevealedCanvas = false;
      this.pendingCanvasRevealFrame = null;
      this.initialCanvasTransition = "";
      this.gradientColorVec = [0, 0, 0];
      this.overlayColorVec = [0, 0, 0];
      this.overlayBlendModeValue = this.overlayBlendModeToValue(_FlutedGlassSlideshow.DEFAULT_OVERLAY_BLEND_MODE);
      this.setGradientColor(this.controls.gradientColorHex);
      this.setOverlayBlendMode(this.controls.overlayBlendMode);
      this.setOverlayColor(this.controls.overlayColorHex);
      this.hiddenMediaContainer = document.createElement("div");
      this.hiddenMediaContainer.style.cssText = "position:absolute;width:0;height:0;overflow:hidden;opacity:0;pointer-events:none;";
      this.hiddenMediaContainer.setAttribute("aria-hidden", "true");
      document.body.appendChild(this.hiddenMediaContainer);
      this.kenBurnsParams = [];
      this.overlayDebugLastLog = -1;
      this.slideDurations = [];
      this.updateTimingSummary();
      if (this.gl && this.canvas) {
        this.setupLifecycleHandlers();
        this.init();
        this.setupMediaControls();
        this.updateStatus();
      } else {
        console.error("Failed to initialize WebGL or canvas");
        this.showStatusMessage("WebGL initialization failed");
      }
    }
    // Type guard helpers
    isVideoElement(element) {
      return !!element && "play" in element && "pause" in element && "currentTime" in element;
    }
    isHTMLElement(element) {
      return !!element && "style" in element;
    }
    isCrossfadeState(state) {
      return !!state && typeof state === "object" && "primed" in state;
    }
    // Logging utility
    log(level, message, ...args) {
      if (this.debugEnabled || level === "error") {
        console[level](message, ...args);
      }
    }
    isCrossOriginUrl(url) {
      if (!url) {
        return false;
      }
      if (url.startsWith("data:") || url.startsWith("blob:")) {
        return false;
      }
      try {
        const parsed = new URL(url, window.location.href);
        return parsed.origin !== window.location.origin;
      } catch (error) {
        this.log("warn", "[isCrossOriginUrl] Failed to parse URL", url, error);
        return false;
      }
    }
    async checkBandwidth(testFileUrl) {
      try {
        const connection = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
        if (connection) {
          const effectiveType = connection.effectiveType;
          if (effectiveType === "slow-2g" || effectiveType === "2g") {
            this.log("log", "[Bandwidth] Network API detected slow connection:", effectiveType);
            return true;
          }
          const downlink = connection.downlink;
          if (typeof downlink === "number" && !Number.isNaN(downlink) && downlink > 0 && downlink < 2.5) {
            this.log("log", "[Bandwidth] Network API detected low bandwidth:", downlink, "Mbps");
            return true;
          }
          this.log("log", "[Bandwidth] Network API indicates good connection:", {
            effectiveType: effectiveType || "unknown",
            downlink: typeof downlink === "number" ? downlink : "unknown"
          });
          return false;
        }
        if (!testFileUrl) {
          this.log("log", "[Bandwidth] No Network API and no test file, defaulting to normal mode");
          return false;
        }
        const startTime = performance.now();
        const timeoutMs = 1e3;
        const controller = new AbortController();
        let timeoutId = null;
        try {
          timeoutId = setTimeout(() => {
            controller.abort();
            timeoutId = null;
          }, timeoutMs);
          const downloadPromise = fetch(testFileUrl, {
            method: "GET",
            signal: controller.signal,
            cache: "no-cache"
          }).then(async (response) => {
            if (timeoutId) {
              clearTimeout(timeoutId);
              timeoutId = null;
            }
            if (!response.ok) {
              return true;
            }
            const blob = await response.blob();
            const endTime = performance.now();
            const durationMs = endTime - startTime;
            const fileSizeBytes = blob.size;
            if (fileSizeBytes === 0) {
              this.log("warn", "[Bandwidth] Download test returned empty file");
              return true;
            }
            if (durationMs <= 0 || !Number.isFinite(durationMs)) {
              this.log("warn", "[Bandwidth] Download test invalid duration:", durationMs);
              return false;
            }
            const speedMbps = fileSizeBytes * 8 / (durationMs / 1e3) / 1e6;
            if (!Number.isFinite(speedMbps) || speedMbps < 0) {
              this.log("warn", "[Bandwidth] Download test invalid speed calculation:", speedMbps);
              return false;
            }
            this.log("log", "[Bandwidth] Download test completed:", {
              size: fileSizeBytes,
              duration: durationMs,
              speed: speedMbps.toFixed(2) + " Mbps"
            });
            return speedMbps < 2;
          }).catch((error) => {
            if (timeoutId) {
              clearTimeout(timeoutId);
              timeoutId = null;
            }
            if (error instanceof Error && error.name === "AbortError") {
              this.log("log", "[Bandwidth] Download test timed out");
              return true;
            }
            this.log("warn", "[Bandwidth] Download test failed", error);
            return true;
          });
          const result = await downloadPromise;
          return result;
        } finally {
          if (timeoutId) {
            clearTimeout(timeoutId);
          }
        }
      } catch (error) {
        this.log("warn", "[Bandwidth] Check failed, defaulting to normal mode", error);
        return false;
      }
    }
    resolveRootElement(target) {
      if (!target) {
        return null;
      }
      if (typeof target === "string") {
        return document.querySelector(target);
      }
      if (target instanceof Element) {
        return target;
      }
      return null;
    }
    scopedQuery(selector) {
      if (!this.rootElement) {
        return null;
      }
      return this.rootElement.querySelector(selector);
    }
    initializeCanvasVisibility() {
      if (!this.canvas) {
        return;
      }
      if (this.pendingCanvasRevealFrame !== null) {
        cancelAnimationFrame(this.pendingCanvasRevealFrame);
        this.pendingCanvasRevealFrame = null;
      }
      this.hasRevealedCanvas = false;
      this.initialCanvasTransition = this.canvas.style.transition || "";
      this.canvas.classList.remove("is-ready");
      this.canvas.classList.add("is-hidden");
      this.canvas.style.transition = "none";
      this.canvas.style.opacity = "0";
      this.canvas.style.visibility = "hidden";
    }
    scheduleCanvasReveal() {
      if (this.pendingCanvasRevealFrame !== null) {
        cancelAnimationFrame(this.pendingCanvasRevealFrame);
        this.pendingCanvasRevealFrame = null;
      }
      this.pendingCanvasRevealFrame = requestAnimationFrame(() => {
        this.pendingCanvasRevealFrame = null;
        if (!this.canvas) {
          return;
        }
        const existingTransition = (this.initialCanvasTransition || "").trim();
        const transitionParts = existingTransition ? existingTransition.split(",").map((part) => part.trim()).filter((part) => part && part.toLowerCase() !== "none") : [];
        const fadeTransition = "opacity 0.1s ease";
        if (!transitionParts.some((part) => part.includes("opacity"))) {
          transitionParts.push(fadeTransition);
        }
        this.canvas.style.transition = transitionParts.join(", ");
        this.canvas.classList.add("is-ready");
        this.canvas.classList.remove("is-hidden");
        this.canvas.style.visibility = "visible";
        void this.canvas.offsetWidth;
        this.canvas.style.opacity = "1";
      });
    }
    tryRevealCanvas() {
      if (this.hasRevealedCanvas || !this.canvas) {
        return;
      }
      const currentImage = this.images && this.images[this.currentImageIndex];
      if (!currentImage || !currentImage.texture) {
        return;
      }
      this.hasRevealedCanvas = true;
      this.scheduleCanvasReveal();
    }
    abortVideoElement(video) {
      if (!video) {
        return;
      }
      try {
        if (!video.paused) {
          video.pause();
        }
      } catch (error) {
      }
      try {
        video.removeAttribute("src");
        video.load();
      } catch (error) {
      }
      if (video.parentNode) {
        video.parentNode.removeChild(video);
      }
    }
    detachVideoEventHandlers(videoAsset) {
      if (!videoAsset || !videoAsset.img) {
        return;
      }
      const videoEl = videoAsset.img;
      if (!this.isVideoElement(videoEl)) {
        return;
      }
      if (videoAsset.__onCanPlay) {
        videoEl.removeEventListener("canplay", videoAsset.__onCanPlay);
        delete videoAsset.__onCanPlay;
      }
      if (videoAsset.__onError) {
        videoEl.removeEventListener("error", videoAsset.__onError);
        delete videoAsset.__onError;
      }
      videoAsset.__handlersAttached = false;
    }
    teardownVideoAsset(videoAsset) {
      if (!videoAsset) {
        return;
      }
      const videoEl = videoAsset.img;
      if (videoEl && this.isVideoElement(videoEl)) {
        this.pauseVideoSilently(videoEl);
      }
      this.detachVideoEventHandlers(videoAsset);
      if (videoEl && this.isVideoElement(videoEl)) {
        this.abortVideoElement(videoEl);
      }
      videoAsset.ready = false;
    }
    flushPendingVideoLoads(reason = "low-bandwidth-mode") {
      if (!this.pendingVideoLoads || this.pendingVideoLoads.size === 0) {
        return;
      }
      const pendingArray = Array.from(this.pendingVideoLoads);
      for (const pending of pendingArray) {
        try {
          pending.forceFallback(reason);
        } catch (error) {
          console.warn("[LowBandwidth]", "Failed to flush pending video load", error);
        }
      }
    }
    enterLowBandwidthMode(reason = "manual") {
      if (this.lowBw) {
        return;
      }
      this.lowBw = true;
      this.log("log", `[LowBandwidth] Entering low bandwidth mode (${reason})`);
      this.flushPendingVideoLoads(reason);
      this.pendingVideoLoads.clear();
      if (this.assetCache && this.assetCache.size) {
        for (const key of Array.from(this.assetCache.keys())) {
          if (typeof key === "string" && key.startsWith("video:")) {
            this.assetCache.delete(key);
          }
        }
      }
      if (this.hiddenMediaContainer) {
        const hiddenVideos = this.hiddenMediaContainer.querySelectorAll("video");
        hiddenVideos.forEach((video) => this.abortVideoElement(video));
      }
      if (this.rootElement) {
        const scopedVideos = this.rootElement.querySelectorAll("video");
        scopedVideos.forEach((video) => this.abortVideoElement(video));
      }
      if (Array.isArray(this.images)) {
        for (const slideEntry of this.images) {
          if (!slideEntry || slideEntry.slideType !== "video") {
            continue;
          }
          this.clearVideoLifecycle(slideEntry);
          slideEntry.videoLifecycle = null;
          if (slideEntry.currentVideoAsset) {
            this.teardownVideoAsset(slideEntry.currentVideoAsset);
            slideEntry.currentVideoAsset = null;
          }
          if (slideEntry.variants) {
            for (const variantKey of Object.keys(slideEntry.variants)) {
              const variantData = slideEntry.variants[variantKey];
              if (!variantData) {
                continue;
              }
              if (variantData.video) {
                this.teardownVideoAsset(variantData.video);
              }
              variantData.video = null;
              variantData.videoPromise = null;
              if (variantData.videoPath) {
                variantData.videoPath = null;
              }
            }
          }
          const activeVariantKey = slideEntry.activeVariant || (this.isMobileViewport ? "mobile" : "desktop");
          const activeVariant = slideEntry.variants?.[activeVariantKey] || slideEntry.variants?.desktop;
          if (activeVariant?.poster) {
            this.updateSlidePoster(slideEntry, activeVariant.poster, activeVariantKey, true);
          }
          const posterVariantKey = activeVariant?.key || activeVariantKey || "desktop";
          this.ensureVariantPoster(slideEntry, posterVariantKey, true).catch((error) => {
            this.log("warn", "[LowBandwidth] Failed to ensure poster asset", error);
          });
          slideEntry.type = "image";
          slideEntry.activeAssetKey = "poster";
          slideEntry.isPosterActive = true;
          slideEntry.videoLoadState = "disabled";
          slideEntry.lowBandwidthLocked = true;
        }
      }
      if (Array.isArray(this.images) && this.images.length) {
        const currentIndex = Number.isInteger(this.currentImageIndex) ? this.currentImageIndex : 0;
        const nextIndex = Number.isInteger(this.nextImageIndex) ? this.nextImageIndex : (currentIndex + 1) % this.images.length;
        this.prepareSlideForDisplay(currentIndex, { isCurrent: true }).catch((error) => {
          this.log("warn", "[LowBandwidth] Failed to reprepare current slide", error);
        });
        if (this.images.length > 1 && nextIndex !== currentIndex && nextIndex >= 0 && nextIndex < this.images.length) {
          this.prepareSlideForDisplay(nextIndex, { prefetch: true }).catch((error) => {
            this.log("warn", "[LowBandwidth] Failed to reprepare next slide", error);
          });
        }
      }
      this.generateKenBurnsParams();
    }
    async init() {
      this.setupCanvas();
      this.setupShaders();
      this.setupGeometry();
      if (this.debugEnabled) {
        this.setupControls();
      }
      try {
        const isLowBandwidth = await this.checkBandwidth("https://pm3i9nzo0jeqag2m.public.blob.vercel-storage.com/lucid/BANDWIDTH-TEST.png");
        if (isLowBandwidth) {
          this.lowBw = true;
          this.log("log", "[Bandwidth] Low bandwidth detected, using posters only");
        }
      } catch (error) {
        this.log("warn", "[Bandwidth] Check failed, defaulting to normal mode", error);
      }
      this.loadImages();
    }
    setupResponsiveCanvas() {
      const isMobile = window.innerWidth <= _FlutedGlassSlideshow.MOBILE_BREAKPOINT;
      const isPortrait = window.innerHeight > window.innerWidth;
      if (isMobile && isPortrait) {
        if (this.isMobileSafari) {
          this.canvas.width = Math.min(_FlutedGlassSlideshow.SAFARI_MAX_DIMENSION, window.innerWidth * Math.min(window.devicePixelRatio, 2));
          this.canvas.height = Math.min(_FlutedGlassSlideshow.SAFARI_MAX_DIMENSION, window.innerHeight * Math.min(window.devicePixelRatio, 2));
        } else {
          this.canvas.width = Math.min(_FlutedGlassSlideshow.DEFAULT_CANVAS_HEIGHT, window.innerWidth * window.devicePixelRatio);
          this.canvas.height = Math.min(_FlutedGlassSlideshow.DEFAULT_CANVAS_WIDTH, window.innerHeight * window.devicePixelRatio);
        }
      } else {
        if (this.isMobileSafari) {
          this.canvas.width = Math.min(_FlutedGlassSlideshow.SAFARI_MAX_DIMENSION, window.innerWidth * Math.min(window.devicePixelRatio, 2));
          this.canvas.height = Math.min(_FlutedGlassSlideshow.SAFARI_MAX_DIMENSION, window.innerHeight * Math.min(window.devicePixelRatio, 2));
        } else {
          this.canvas.width = _FlutedGlassSlideshow.DEFAULT_CANVAS_WIDTH;
          this.canvas.height = _FlutedGlassSlideshow.DEFAULT_CANVAS_HEIGHT;
        }
      }
    }
    setupCanvas() {
      this.setupResponsiveCanvas();
      if (this.gl) {
        this.gl.viewport(0, 0, this.canvas.width, this.canvas.height);
      }
      window.addEventListener("resize", () => this.handleResize());
      this.handleResize();
    }
    handleResize() {
      this.setupResponsiveCanvas();
      this.canvas.style.width = "100svw";
      this.canvas.style.height = "100svh";
      if (this.gl) {
        this.gl.viewport(0, 0, this.canvas.width, this.canvas.height);
      }
      const isMobileNow = window.innerWidth <= _FlutedGlassSlideshow.MOBILE_BREAKPOINT;
      if (isMobileNow !== this.isMobileViewport) {
        this.isMobileViewport = isMobileNow;
        this.updateFrequencyForViewport();
        if (this.images && this.images.length > 1) {
          const upcomingIndex = this.nextImageIndex;
          if (upcomingIndex !== this.currentImageIndex) {
            this.prepareSlideForDisplay(upcomingIndex, { prefetch: true });
          }
        }
      }
    }
    setupShaders() {
      const vertexShader = createShader(this.gl, this.gl.VERTEX_SHADER, vertexShaderSource);
      const fragmentShader = createShader(this.gl, this.gl.FRAGMENT_SHADER, fragmentShaderSource);
      if (!vertexShader || !fragmentShader) {
        console.error("Failed to create shaders");
        return;
      }
      this.program = createProgram(this.gl, vertexShader, fragmentShader);
      if (!this.program) {
        console.error("Failed to create shader program");
        this.showStatusMessage("Shader compilation failed. Check console for details.");
        return;
      }
      this.positionLocation = this.gl.getAttribLocation(this.program, "a_position");
      this.texCoordLocation = this.gl.getAttribLocation(this.program, "a_texCoord");
      this.resolutionLocation = this.gl.getUniformLocation(this.program, "u_resolution");
      this.imageResolutionLocation = this.gl.getUniformLocation(this.program, "u_imageResolution");
      this.nextImageResolutionLocation = this.gl.getUniformLocation(this.program, "u_nextImageResolution");
      if (this.positionLocation === -1) {
        console.error("Failed to get a_position attribute location");
      }
      if (this.texCoordLocation === -1) {
        console.error("Failed to get a_texCoord attribute location");
      }
      this.timeLocation = this.gl.getUniformLocation(this.program, "u_time");
      this.imageLocation = this.gl.getUniformLocation(this.program, "u_image");
      this.nextImageLocation = this.gl.getUniformLocation(this.program, "u_nextImage");
      this.ampLocation = this.gl.getUniformLocation(this.program, "u_amp");
      this.freqLocation = this.gl.getUniformLocation(this.program, "u_freq");
      this.driftSpeedLocation = this.gl.getUniformLocation(this.program, "u_driftSpeed");
      this.chromaticAberrationLocation = this.gl.getUniformLocation(this.program, "u_chromaticAberration");
      this.diagonalDirectionLocation = this.gl.getUniformLocation(this.program, "u_diagonalDirection");
      this.stainScaleLocation = this.gl.getUniformLocation(this.program, "u_stainScale");
      this.stainIntensityLocation = this.gl.getUniformLocation(this.program, "u_stainIntensity");
      this.noiseInfluenceLocation = this.gl.getUniformLocation(this.program, "u_noiseInfluence");
      this.colorBleedLocation = this.gl.getUniformLocation(this.program, "u_colorBleed");
      this.highlightLocation = this.gl.getUniformLocation(this.program, "u_highlight");
      this.shadowLocation = this.gl.getUniformLocation(this.program, "u_shadow");
      this.highlightFocusLocation = this.gl.getUniformLocation(this.program, "u_highlightFocus");
      this.bevelIntensityLocation = this.gl.getUniformLocation(this.program, "u_bevelIntensity");
      this.bevelWidthLocation = this.gl.getUniformLocation(this.program, "u_bevelWidth");
      this.featherLocation = this.gl.getUniformLocation(this.program, "u_feather");
      this.revealLocation = this.gl.getUniformLocation(this.program, "u_reveal");
      this.crossfadeLocation = this.gl.getUniformLocation(this.program, "u_crossfade");
      this.flutingEnabledLocation = this.gl.getUniformLocation(this.program, "u_flutingEnabled");
      this.zoomCenterLocation = this.gl.getUniformLocation(this.program, "u_zoomCenter");
      this.zoomFactorLocation = this.gl.getUniformLocation(this.program, "u_zoomFactor");
      this.nextZoomCenterLocation = this.gl.getUniformLocation(this.program, "u_nextZoomCenter");
      this.nextZoomFactorLocation = this.gl.getUniformLocation(this.program, "u_nextZoomFactor");
      this.fluteAngleLocation = this.gl.getUniformLocation(this.program, "u_fluteAngle");
      this.gradientRadiusLocation = this.gl.getUniformLocation(this.program, "u_gradientRadius");
      this.gradientOpacityLocation = this.gl.getUniformLocation(this.program, "u_gradientOpacity");
      this.gradientColorLocation = this.gl.getUniformLocation(this.program, "u_gradientColor");
      this.gradientScaleLocation = this.gl.getUniformLocation(this.program, "u_gradientScale");
      this.gradientEnabledLocation = this.gl.getUniformLocation(this.program, "u_gradientEnabled");
      this.overlayColorLocation = this.gl.getUniformLocation(this.program, "u_overlayColor");
      this.overlayOpacityLocation = this.gl.getUniformLocation(this.program, "u_overlayOpacity");
      this.overlayBlendModeLocation = this.gl.getUniformLocation(this.program, "u_overlayMode");
    }
    setupGeometry() {
      const positions = new Float32Array([
        -1,
        -1,
        1,
        -1,
        -1,
        1,
        -1,
        1,
        1,
        -1,
        1,
        1
      ]);
      const texCoords = new Float32Array([
        0,
        1,
        1,
        1,
        0,
        0,
        0,
        0,
        1,
        1,
        1,
        0
      ]);
      this.positionBuffer = this.gl.createBuffer();
      this.gl.bindBuffer(this.gl.ARRAY_BUFFER, this.positionBuffer);
      this.gl.bufferData(this.gl.ARRAY_BUFFER, positions, this.gl.STATIC_DRAW);
      this.texCoordBuffer = this.gl.createBuffer();
      this.gl.bindBuffer(this.gl.ARRAY_BUFFER, this.texCoordBuffer);
      this.gl.bufferData(this.gl.ARRAY_BUFFER, texCoords, this.gl.STATIC_DRAW);
    }
    setupLifecycleHandlers() {
      document.addEventListener("visibilitychange", () => this.handleVisibilityChange());
      window.addEventListener("pageshow", () => this.handlePageShow());
      window.addEventListener("pagehide", () => this.handlePageHide());
      window.addEventListener("focus", () => this.handleWindowFocus());
      if (this.canvas) {
        this.canvas.addEventListener("webglcontextlost", (event) => this.handleContextLost(event), false);
        this.canvas.addEventListener("webglcontextrestored", () => this.handleContextRestored(), false);
      }
    }
    handleVisibilityChange() {
      if (typeof document === "undefined") {
        return;
      }
      if (document.hidden) {
        this.pauseAnimationForBackground();
      } else {
        this.resumeAfterVisibilityReturn();
      }
    }
    handlePageHide() {
      this.pauseAnimationForBackground();
    }
    handlePageShow() {
      this.resumeAfterVisibilityReturn();
    }
    handleWindowFocus() {
      if (typeof document !== "undefined" && document.hidden) {
        return;
      }
      this.refreshVideoTextures();
      this.forceVideoTextureUpload();
    }
    handleContextLost(event) {
      if (event && typeof event.preventDefault === "function") {
        event.preventDefault();
      }
      this.isContextLost = true;
      this.showStatusMessage("Graphics paused while Safari recovers\u2026");
    }
    handleContextRestored() {
      this.isContextLost = false;
      this.rebuildGLResources();
      this.refreshVideoTextures();
      this.forceVideoTextureUpload();
    }
    pauseAnimationForBackground() {
      this.wasPlayingBeforeVisibilityHidden = this.isPlaying;
      this.autoPausedForVisibility = this.isPlaying;
      if (this.isPlaying) {
        this.isPlaying = false;
        this.pausedTime = Date.now();
      }
      this.captureAndPauseVideos();
    }
    resumeAfterVisibilityReturn() {
      this.refreshVideoTextures();
      this.forceVideoTextureUpload();
      if (this.autoPausedForVisibility) {
        this.resumeAnimationFromBackground();
      }
    }
    resumeAnimationFromBackground() {
      if (!this.autoPausedForVisibility) {
        return;
      }
      const now = Date.now();
      if (this.pausedTime) {
        const pausedDuration = now - this.pausedTime;
        this.startTime += pausedDuration;
        this.slideStartTime += pausedDuration;
      }
      this.pausedTime = null;
      this.isPlaying = true;
      this.autoPausedForVisibility = false;
      this.wasPlayingBeforeVisibilityHidden = false;
      this.resumeVideosFromPause();
      this.forceVideoTextureUpload();
    }
    refreshVideoTextures() {
      if (!this.images || this.images.length === 0) {
        return;
      }
      this.images.forEach((media) => {
        if (!media || media.slideType !== "video") {
          return;
        }
        const video = media.currentVideoAsset && media.currentVideoAsset.img;
        if (!video || !this.isVideoElement(video)) {
          return;
        }
        if (video.readyState === 0) {
          this.log("log", `[VideoRefresh] Reloading ${media.src || "unknown"} (readyState=0)`);
          try {
            video.load();
          } catch (error) {
            console.warn("Failed to reload video element after background:", error);
          }
        }
        if (video.paused && this.wasPlayingBeforeVisibilityHidden) {
          this.safePlayVideo(video, media);
        }
      });
    }
    forceVideoTextureUpload() {
      if (!this.gl || this.isContextLost || !this.images || this.images.length === 0) {
        return;
      }
      this.images.forEach((media) => {
        if (!media || media.slideType !== "video") {
          return;
        }
        const videoAsset = media.currentVideoAsset;
        if (!videoAsset || !videoAsset.texture || !videoAsset.img) {
          return;
        }
        try {
          this.gl.bindTexture(this.gl.TEXTURE_2D, videoAsset.texture);
          this.gl.texImage2D(this.gl.TEXTURE_2D, 0, this.gl.RGBA, this.gl.RGBA, this.gl.UNSIGNED_BYTE, videoAsset.img);
        } catch (error) {
          console.warn("Immediate video texture upload failed:", error);
        }
      });
    }
    rebuildGLResources() {
      if (!this.gl) {
        return;
      }
      this.setupShaders();
      this.setupGeometry();
      if (!this.images || this.images.length === 0) {
        return;
      }
      this.images = this.images.map((media) => {
        if (!media) {
          return media;
        }
        if (media.slideType === "video") {
          const updatedMedia = { ...media };
          const activeVideo = media.currentVideoAsset;
          if (activeVideo && activeVideo.img && this.isVideoElement(activeVideo.img)) {
            updatedMedia.currentVideoAsset = {
              ...activeVideo,
              texture: this.createVideoTexture(activeVideo.img)
            };
            if (updatedMedia.activeAssetKey === "video") {
              updatedMedia.texture = updatedMedia.currentVideoAsset.texture;
            }
          }
          if (media.currentPosterAsset && media.currentPosterAsset.img) {
            updatedMedia.currentPosterAsset = {
              ...media.currentPosterAsset,
              texture: this.createTexture(media.currentPosterAsset.img)
            };
            if (updatedMedia.activeAssetKey === "poster") {
              updatedMedia.texture = updatedMedia.currentPosterAsset.texture;
            }
          }
          if (media.variants) {
            updatedMedia.variants = Object.fromEntries(
              Object.entries(media.variants).map(([key, variantData]) => {
                if (!variantData) {
                  return [key, variantData];
                }
                const updatedVariant = { ...variantData };
                if (variantData.video && variantData.video.img && this.isVideoElement(variantData.video.img)) {
                  updatedVariant.video = {
                    ...variantData.video,
                    texture: this.createVideoTexture(variantData.video.img)
                  };
                }
                if (variantData.poster && variantData.poster.img) {
                  updatedVariant.poster = {
                    ...variantData.poster,
                    texture: this.createTexture(variantData.poster.img)
                  };
                }
                return [key, updatedVariant];
              })
            );
          }
          return updatedMedia;
        }
        const updatedImageMedia = { ...media };
        const texture = this.createTexture(media.img);
        updatedImageMedia.texture = texture;
        if (media.variants) {
          updatedImageMedia.variants = Object.fromEntries(
            Object.entries(media.variants).map(([key, variantData]) => {
              if (!variantData) {
                return [key, variantData];
              }
              const updatedVariant = { ...variantData };
              if (variantData.image && variantData.image.img) {
                updatedVariant.image = {
                  ...variantData.image,
                  texture: this.createTexture(variantData.image.img)
                };
              }
              return [key, updatedVariant];
            })
          );
        }
        return updatedImageMedia;
      });
      this.gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    }
    setupMediaControls() {
      this.mediaControlsContainer = this.mediaControlsContainer || this.scopedQuery(".flute-media-controls");
      this.playPauseButton = this.scopedQuery(".flute-play-pause-button");
      this.playIcon = this.scopedQuery(".flute-play-icon");
      this.pauseIcon = this.scopedQuery(".flute-pause-icon");
      this.progressRing = this.scopedQuery(".flute-progress-ring-progress");
      this.timeDisplay = this.scopedQuery(".flute-time-display");
      this.updateMediaControlsVisibility();
      if (this.playPauseButton) {
        this.playPauseButton.addEventListener("click", () => {
          this.togglePlayPause();
        });
      }
      this.updatePlayPauseButton();
    }
    togglePlayPause() {
      const now = Date.now();
      if (this.isPlaying) {
        this.isPlaying = false;
        this.pausedTime = now;
        this.captureAndPauseVideos();
      } else {
        const pausedDuration = this.pausedTime ? now - this.pausedTime : 0;
        this.startTime += pausedDuration;
        this.slideStartTime += pausedDuration;
        this.pausedTime = null;
        this.isPlaying = true;
        this.resumeVideosFromPause();
        const { slideElapsed } = this.computeElapsedTimes(now);
        const phaseSnapshot = this.calculateSlidePhase(slideElapsed);
        if (phaseSnapshot && phaseSnapshot.crossfadeProgress > 0) {
          const nextMedia = this.images[this.nextImageIndex];
          if (nextMedia && nextMedia.slideType === "video") {
            const nextVideo = nextMedia.currentVideoAsset && nextMedia.currentVideoAsset.img;
            if (nextVideo && this.isVideoElement(nextVideo) && nextVideo.paused) {
              this.safePlayVideo(nextVideo, nextMedia);
            }
          }
        }
      }
      this.updatePlayPauseButton();
    }
    setReducedMotionEnabled(enabled) {
      this.pendingReducedMotion = enabled;
      this.prefersReducedMotion = enabled;
      this.updateMediaControlsVisibility();
      if (this.isLoading) {
        return;
      }
      this.applyReducedMotionState();
    }
    applyReducedMotionState() {
      if (this.pendingReducedMotion) {
        if (!this.reducedMotionActive) {
          this.enableReducedMotionMode();
        }
      } else if (this.reducedMotionActive) {
        this.disableReducedMotionMode();
      } else {
        this.prefersReducedMotion = false;
      }
    }
    enableReducedMotionMode() {
      this.reducedMotionActive = true;
      this.pendingReducedMotion = true;
      this.prefersReducedMotion = true;
      this.wasPlayingBeforeReducedMotion = this.isPlaying;
      const now = Date.now();
      this.captureAndPauseVideos();
      this.isPlaying = false;
      this.pausedTime = now;
      this.startTime = now;
      this.slideStartTime = now;
      this.lastCrossfadeProgress = 0;
      this.updateProgress(0);
      this.updatePlayPauseButton();
      this.updateMediaControlsVisibility();
      if (!this.images || this.images.length === 0) {
        return;
      }
      this.currentImageIndex = 0;
      this.nextImageIndex = this.images.length > 1 ? 1 : 0;
      this.images.forEach((slide) => {
        if (!slide || slide.slideType !== "video") {
          return;
        }
        this.pauseSlideVideo(slide);
        if (slide.currentPosterAsset) {
          this.activatePosterForSlide(slide);
        }
      });
      const firstSlide = this.images[0];
      if (firstSlide) {
        this.prepareSlideForDisplay(0, { isCurrent: true, initial: true }).then(() => {
          if (firstSlide.slideType === "video" && firstSlide.currentPosterAsset) {
            this.activatePosterForSlide(firstSlide);
          }
        }).catch((error) => {
          this.log("warn", "[ReducedMotion] Failed to prepare first slide", error);
        });
        if (firstSlide.slideType === "video") {
          this.resetCrossfadeStateForSlide(firstSlide);
        }
      }
    }
    disableReducedMotionMode() {
      this.reducedMotionActive = false;
      this.pendingReducedMotion = false;
      this.prefersReducedMotion = false;
      const shouldResume = this.wasPlayingBeforeReducedMotion;
      this.wasPlayingBeforeReducedMotion = false;
      this.isPlaying = shouldResume;
      this.restartSlideshow();
      const now = Date.now();
      this.pausedTime = shouldResume ? null : now;
      if (!shouldResume) {
        this.captureAndPauseVideos();
      }
      this.lastCrossfadeProgress = 0;
      this.updateProgress(0);
      this.updatePlayPauseButton();
      this.updateMediaControlsVisibility();
    }
    captureAndPauseVideos() {
      this.videosPlayingBeforePause.clear();
      if (!this.images || this.images.length === 0) {
        return;
      }
      this.images.forEach((media, index) => {
        if (media && media.slideType === "video") {
          const video = media.currentVideoAsset && media.currentVideoAsset.img;
          if (video && this.isVideoElement(video) && !video.paused) {
            this.videosPlayingBeforePause.add(index);
            try {
              video.pause();
            } catch (error) {
              this.log("warn", "[VideoPause] Unable to pause during capture", error);
            }
          }
        }
      });
    }
    resumeVideosFromPause() {
      if (!this.images || this.images.length === 0) {
        this.videosPlayingBeforePause.clear();
        return;
      }
      this.videosPlayingBeforePause.forEach((index) => {
        const media = this.images[index];
        if (media && media.slideType === "video") {
          const video = media.currentVideoAsset && media.currentVideoAsset.img;
          if (video && this.isVideoElement(video)) {
            this.safePlayVideo(video, media);
          }
        }
      });
      this.videosPlayingBeforePause.clear();
    }
    computeElapsedTimes(currentTime = Date.now()) {
      let effectiveStart = this.startTime;
      let effectiveSlideStart = this.slideStartTime;
      if (!this.isPlaying && this.pausedTime) {
        const pausedDuration = currentTime - this.pausedTime;
        effectiveStart += pausedDuration;
        effectiveSlideStart += pausedDuration;
      }
      const elapsed = currentTime - effectiveStart;
      const slideElapsed = currentTime - effectiveSlideStart;
      return { elapsed, slideElapsed };
    }
    forceRemapPreview() {
    }
    updateStatus() {
      const statusElement = this.scopedQuery(".flute-status");
      if (!statusElement || !this.isHTMLElement(statusElement)) {
        return;
      }
      const showDebugInfo = Boolean(this.controls && this.controls.showDebugInfo);
      if (showDebugInfo) {
        statusElement.style.display = "block";
      } else {
        statusElement.style.display = "none";
        statusElement.innerHTML = "";
      }
    }
    // Utility for short-lived user feedback (fallbacks when GUI is hidden).
    showStatusMessage(message) {
      const statusElement = this.scopedQuery(".flute-status");
      if (!statusElement || !this.isHTMLElement(statusElement)) {
        return;
      }
      statusElement.innerHTML = message;
      statusElement.style.display = "block";
      if (this.statusTimeout) {
        clearTimeout(this.statusTimeout);
      }
      const showDebugInfo = Boolean(this.controls && this.controls.showDebugInfo);
      if (!showDebugInfo) {
        this.statusTimeout = setTimeout(() => {
          if (!this.controls || !this.controls.showDebugInfo) {
            statusElement.style.display = "none";
            statusElement.innerHTML = "";
          }
        }, _FlutedGlassSlideshow.STATUS_MESSAGE_TIMEOUT);
      }
    }
    // Serialize the current tuning and copy to the clipboard.
    async copySettingsToClipboard() {
      const payload = {
        controls: { ...this.controls },
        slideDurationSeconds: this.controls.slideDurationSeconds,
        slideDurations: [...this.slideDurations]
      };
      const text = JSON.stringify(payload, null, 2);
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          await navigator.clipboard.writeText(text);
          this.showStatusMessage("Settings copied to clipboard.");
          return;
        }
      } catch (error) {
        console.warn("Clipboard write failed, falling back to execCommand.", error);
      }
      try {
        const textarea = document.createElement("textarea");
        textarea.value = text;
        textarea.setAttribute("readonly", "");
        textarea.style.position = "absolute";
        textarea.style.left = "-9999px";
        document.body.appendChild(textarea);
        textarea.select();
        const successful = document.execCommand("copy");
        document.body.removeChild(textarea);
        if (successful) {
          this.showStatusMessage("Settings copied to clipboard.");
          return;
        }
      } catch (error) {
        console.warn("Fallback clipboard copy failed.", error);
      }
      this.showStatusMessage("Unable to copy settings to clipboard.");
    }
    // Pull JSON settings from the clipboard (or prompt) and apply.
    async pasteSettingsFromClipboard() {
      let text = null;
      if (navigator.clipboard && navigator.clipboard.readText) {
        try {
          text = await navigator.clipboard.readText();
        } catch (error) {
          console.warn("Clipboard read failed, falling back to prompt.", error);
        }
      }
      if (!text) {
        text = window.prompt("Paste settings JSON");
      }
      if (!text) {
        this.showStatusMessage("Paste cancelled.");
        return;
      }
      let data;
      try {
        data = JSON.parse(text);
      } catch (error) {
        console.warn("Failed to parse settings JSON.", error);
        this.showStatusMessage("Invalid settings JSON.");
        return;
      }
      this.applySettingsFromObject(data);
      this.showStatusMessage("Settings applied from clipboard.");
    }
    applyNoFlutingVisualOverrides() {
      if (this.flutingEnabled) {
        return;
      }
      this.controls.amp = 0;
      this.controls.driftSpeed = 0;
      this.controls.chromaticAberration = 0;
      this.controls.stainIntensity = 0;
      this.controls.noiseInfluence = 0;
      this.controls.colorBleed = 0;
      this.controls.highlight = 0;
      this.controls.shadow = 0;
      this.controls.highlightFocus = 0;
      this.controls.bevelIntensity = 0;
      this.controls.bevelWidth = 0;
      this.controls.feather = 0;
      this.controls.keepFluted = false;
      this.controls.keepFlutingActive = false;
    }
    // Apply a JSON blob of control values back onto the slideshow.
    applySettingsFromObject(data) {
      if (data && data.controls && typeof data.controls === "object") {
        Object.keys(data.controls).forEach((key) => {
          if (Object.prototype.hasOwnProperty.call(this.controls, key)) {
            this.controls[key] = data.controls[key];
          }
        });
        this.controls.crossfadeDuration = Math.max(0, this.controls.crossfadeDuration || 0);
      }
      this.applyNoFlutingVisualOverrides();
      if (data && data.controls && typeof data.controls === "object") {
        const hasDesktop = Object.prototype.hasOwnProperty.call(data.controls, "desktopFrequency");
        const hasMobile = Object.prototype.hasOwnProperty.call(data.controls, "mobileFrequency");
        if (!hasDesktop && !hasMobile && typeof data.controls.freq === "number") {
          this.controls.desktopFrequency = data.controls.freq;
          this.controls.mobileFrequency = data.controls.freq;
        }
      }
      this.updateFrequencyForViewport();
      this.setGradientColor(this.controls.gradientColorHex);
      this.setOverlayBlendMode(this.controls.overlayBlendMode);
      this.setOverlayColor(this.controls.overlayColorHex);
      let incomingSlideDuration = this.controls.slideDurationSeconds;
      if (data && typeof data.slideDurationSeconds === "number") {
        incomingSlideDuration = data.slideDurationSeconds;
      } else if (data && Array.isArray(data.slideDurations) && data.slideDurations.length > 0) {
        incomingSlideDuration = data.slideDurations[0];
      }
      const hasPhaseDurations = Boolean(
        data && data.controls && typeof data.controls === "object" && (Object.prototype.hasOwnProperty.call(data.controls, "flutedDuration") || Object.prototype.hasOwnProperty.call(data.controls, "revealDuration") || Object.prototype.hasOwnProperty.call(data.controls, "clearDuration") || Object.prototype.hasOwnProperty.call(data.controls, "crossfadeDuration"))
      );
      if (!this.flutingEnabled) {
        this.setGlobalSlideDurationSeconds(incomingSlideDuration);
      } else if (!hasPhaseDurations) {
        this.setGlobalSlideDurationSeconds(incomingSlideDuration);
      }
      this.updateTimingSummary();
      this.generateKenBurnsParams();
      this.updateBackgroundColor(this.controls.backgroundColor);
      if (this.gui) {
        this.gui.controllersRecursive().forEach((controller) => controller.updateDisplay());
      }
      this.updateStatus();
    }
    setGlobalSlideDurationSeconds(value) {
      const min = _FlutedGlassSlideshow.MIN_SLIDE_DURATION_SECONDS;
      const max = _FlutedGlassSlideshow.MAX_SLIDE_DURATION_SECONDS;
      const numericValue = Number(value);
      const boundedValue = Number.isFinite(numericValue) ? Math.min(Math.max(numericValue, min), max) : this.controls.slideDurationSeconds;
      const targetTotalMs = Math.max(boundedValue * 1e3, 0);
      if (!this.flutingEnabled) {
        this.controls.flutedDuration = 0;
        this.controls.revealDuration = 0;
        this.controls.crossfadeDuration = 0;
        this.controls.clearDuration = targetTotalMs;
        this.controls.slideDurationSeconds = boundedValue;
        this.updateTimingSummary();
        this.refreshTimingControllerDisplays();
        return;
      }
      const currentTotalMs = Math.max(this.controls.flutedDuration, 0) + Math.max(this.controls.revealDuration, 0) + Math.max(this.controls.clearDuration, 0) + Math.max(this.controls.crossfadeDuration, 0);
      if (currentTotalMs > 0) {
        const scale = targetTotalMs / currentTotalMs;
        this.controls.flutedDuration = Math.max(this.controls.flutedDuration * scale, 0);
        this.controls.revealDuration = Math.max(this.controls.revealDuration * scale, 0);
        this.controls.clearDuration = Math.max(this.controls.clearDuration * scale, 0);
        this.controls.crossfadeDuration = Math.max(this.controls.crossfadeDuration * scale, 0);
      } else {
        this.controls.flutedDuration = targetTotalMs;
        this.controls.revealDuration = 0;
        this.controls.clearDuration = 0;
        this.controls.crossfadeDuration = 0;
      }
      this.controls.slideDurationSeconds = boundedValue;
      this.updateTimingSummary();
      this.refreshTimingControllerDisplays();
    }
    syncSlideDurationsWithGlobal(durationSeconds) {
      const slideCount = Array.isArray(this.images) ? this.images.length : 0;
      const duration = durationSeconds ?? this.controls.slideDurationSeconds;
      this.slideDurations = new Array(slideCount).fill(duration);
    }
    updateTimingSummary() {
      const totalMs = Math.max(this.controls.flutedDuration, 0) + Math.max(this.controls.revealDuration, 0) + Math.max(this.controls.clearDuration, 0) + Math.max(this.controls.crossfadeDuration, 0);
      const totalSeconds = totalMs / 1e3;
      const roundedSeconds = Math.round(totalSeconds * 1e3) / 1e3;
      this.controls.slideDurationSeconds = roundedSeconds;
      this.syncSlideDurationsWithGlobal(roundedSeconds);
      if (this.slideDurationController) {
        this.slideDurationController.updateDisplay();
      }
    }
    refreshTimingControllerDisplays() {
      const controllers = [
        this.flutedDurationController,
        this.revealDurationController,
        this.clearDurationController,
        this.crossfadeDurationController
      ];
      controllers.forEach((controller) => {
        if (controller) {
          controller.updateDisplay();
        }
      });
    }
    updateFrequencyForViewport() {
      const targetFrequency = this.isMobileViewport ? this.controls.mobileFrequency : this.controls.desktopFrequency;
      this.controls.freq = targetFrequency;
      const targetFluteAngle = this.isMobileViewport ? this.controls.mobileFluteAngle : this.controls.desktopFluteAngle;
      this.controls.fluteAngle = targetFluteAngle;
      this.updateGradientForViewport();
      if (this.gui) {
        if (this.desktopFrequencyController) {
          this.desktopFrequencyController.updateDisplay();
        }
        if (this.mobileFrequencyController) {
          this.mobileFrequencyController.updateDisplay();
        }
        if (this.desktopFluteAngleController) {
          this.desktopFluteAngleController.updateDisplay();
        }
        if (this.mobileFluteAngleController) {
          this.mobileFluteAngleController.updateDisplay();
        }
      }
    }
    updateGradientForViewport() {
      const targetSize = this.isMobileViewport ? this.controls.mobileGradientSize : this.controls.desktopGradientSize;
      const targetOpacity = this.isMobileViewport ? this.controls.mobileGradientOpacity : this.controls.desktopGradientOpacity;
      const targetScaleX = this.isMobileViewport ? this.controls.mobileGradientScaleX : this.controls.desktopGradientScaleX;
      const targetScaleY = this.isMobileViewport ? this.controls.mobileGradientScaleY : this.controls.desktopGradientScaleY;
      this.controls.gradientSize = targetSize;
      this.controls.gradientOpacity = targetOpacity;
      this.controls.gradientScaleX = targetScaleX;
      this.controls.gradientScaleY = targetScaleY;
      if (this.gui) {
        if (this.desktopGradientSizeController) {
          this.desktopGradientSizeController.updateDisplay();
        }
        if (this.mobileGradientSizeController) {
          this.mobileGradientSizeController.updateDisplay();
        }
        if (this.desktopGradientOpacityController) {
          this.desktopGradientOpacityController.updateDisplay();
        }
        if (this.mobileGradientOpacityController) {
          this.mobileGradientOpacityController.updateDisplay();
        }
        if (this.desktopGradientScaleXController) {
          this.desktopGradientScaleXController.updateDisplay();
        }
        if (this.mobileGradientScaleXController) {
          this.mobileGradientScaleXController.updateDisplay();
        }
        if (this.desktopGradientScaleYController) {
          this.desktopGradientScaleYController.updateDisplay();
        }
        if (this.mobileGradientScaleYController) {
          this.mobileGradientScaleYController.updateDisplay();
        }
      }
    }
    normalizeHexColor(value, fallback = _FlutedGlassSlideshow.DEFAULT_GRADIENT_COLOR_HEX) {
      if (typeof value !== "string") {
        return fallback;
      }
      let hex = value.trim();
      if (!hex) {
        return fallback;
      }
      if (hex[0] === "#") {
        hex = hex.slice(1);
      }
      if (hex.length === 3) {
        hex = hex.split("").map((char) => char + char).join("");
      }
      if (!/^[0-9a-fA-F]{6}$/.test(hex)) {
        return fallback;
      }
      return `#${hex.toUpperCase()}`;
    }
    hexToVec3(hex) {
      if (typeof hex !== "string" || hex.length !== 7) {
        return [0, 0, 0];
      }
      const r = parseInt(hex.slice(1, 3), 16);
      const g = parseInt(hex.slice(3, 5), 16);
      const b = parseInt(hex.slice(5, 7), 16);
      if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) {
        return [0, 0, 0];
      }
      return [r / 255, g / 255, b / 255];
    }
    setGradientColor(value) {
      const normalized = this.normalizeHexColor(value);
      this.controls.gradientColorHex = normalized;
      this.gradientColorVec = this.hexToVec3(normalized);
      if (this.gradientColorController) {
        this.gradientColorController.updateDisplay();
      }
    }
    setOverlayColor(value) {
      const normalized = this.normalizeHexColor(value, _FlutedGlassSlideshow.DEFAULT_OVERLAY_COLOR_HEX);
      this.controls.overlayColorHex = normalized;
      this.overlayColorVec = this.hexToVec3(normalized);
      if (this.overlayColorController) {
        this.overlayColorController.updateDisplay();
      }
    }
    normalizeOverlayBlendMode(value) {
      const mode = typeof value === "string" ? value.toLowerCase() : "";
      if (mode === "normal" || mode === "darken" || mode === "multiply") {
        return mode;
      }
      return _FlutedGlassSlideshow.DEFAULT_OVERLAY_BLEND_MODE;
    }
    overlayBlendModeToValue(mode) {
      switch (mode) {
        case "normal":
          return 0;
        case "darken":
          return 1;
        case "multiply":
          return 2;
        default:
          return 1;
      }
    }
    setOverlayBlendMode(value) {
      const normalized = this.normalizeOverlayBlendMode(value);
      this.controls.overlayBlendMode = normalized;
      this.overlayBlendModeValue = this.overlayBlendModeToValue(normalized);
      if (this.overlayBlendModeController) {
        this.overlayBlendModeController.updateDisplay();
      }
    }
    updatePlayPauseButton() {
      if (this.controls.singlePlay) {
        return;
      }
      if (!this.playIcon || !this.pauseIcon) {
        return;
      }
      if (this.isPlaying) {
        this.playIcon.style.display = "none";
        this.pauseIcon.style.display = "block";
      } else {
        this.playIcon.style.display = "block";
        this.pauseIcon.style.display = "none";
      }
    }
    updateMediaControlsVisibility() {
      if (!this.mediaControlsContainer) {
        this.mediaControlsContainer = this.scopedQuery(".flute-media-controls");
      }
      const container = this.mediaControlsContainer;
      if (!container) {
        return;
      }
      const shouldHide = this.controls.singlePlay || this.reducedMotionActive || this.pendingReducedMotion;
      container.style.display = shouldHide ? "none" : "";
    }
    updateDebugDisplay(slideElapsed, phase) {
      let currentPhase = "";
      let phaseProgress = 0;
      let phaseTimeRemaining = 0;
      const flutedDuration = this.controls.flutedDuration;
      const revealDuration = this.controls.revealDuration;
      const clearDuration = this.controls.clearDuration;
      const crossfadeDuration = this.controls.crossfadeDuration;
      const flutedPhaseEnd = flutedDuration;
      const revealPhaseEnd = flutedPhaseEnd + revealDuration;
      const clearPhaseEnd = revealPhaseEnd + clearDuration;
      const crossfadePhaseEnd = clearPhaseEnd + crossfadeDuration;
      if (slideElapsed < flutedPhaseEnd) {
        currentPhase = "FLUTED";
        phaseProgress = flutedDuration ? slideElapsed / flutedDuration : 1;
        phaseTimeRemaining = Math.max(flutedDuration - slideElapsed, 0);
      } else if (slideElapsed < revealPhaseEnd) {
        currentPhase = "REVEAL";
        const revealElapsed = slideElapsed - flutedPhaseEnd;
        phaseProgress = revealDuration ? revealElapsed / revealDuration : 1;
        phaseTimeRemaining = Math.max(revealDuration - revealElapsed, 0);
      } else if (slideElapsed < clearPhaseEnd) {
        currentPhase = "CLEAR";
        const clearElapsed = slideElapsed - revealPhaseEnd;
        phaseProgress = clearDuration ? clearElapsed / clearDuration : 1;
        phaseTimeRemaining = Math.max(clearDuration - clearElapsed, 0);
      } else if (crossfadeDuration > 0 && slideElapsed < crossfadePhaseEnd) {
        currentPhase = "CROSSFADE";
        const crossfadeElapsed = slideElapsed - clearPhaseEnd;
        phaseProgress = crossfadeDuration ? crossfadeElapsed / crossfadeDuration : 1;
        phaseTimeRemaining = Math.max(crossfadeDuration - crossfadeElapsed, 0);
      } else {
        currentPhase = "COMPLETE";
        phaseProgress = 1;
        phaseTimeRemaining = 0;
      }
      const currentSlide = this.images && this.images[this.currentImageIndex];
      let assetInfoHtml = "";
      if (currentSlide) {
        const slideLabel = currentSlide.id || `slide-${this.currentImageIndex + 1}`;
        const variantLabel = currentSlide.activeVariant || "desktop";
        if (currentSlide.slideType === "video") {
          const videoSrc = currentSlide.currentVideoAsset?.src || "\u2014";
          const posterSrc = currentSlide.currentPosterAsset?.src || "\u2014";
          const loadState = currentSlide.videoLoadState || "unknown";
          assetInfoHtml = `
                    <div style="margin-top:6px;"><strong>Slide:</strong> ${slideLabel} (video)</div>
                    <div><strong>Variant:</strong> ${variantLabel}</div>
                    <div><strong>Video:</strong> ${videoSrc}</div>
                    <div><strong>Poster:</strong> ${posterSrc}</div>
                    <div><strong>Video State:</strong> ${loadState}</div>
                `;
        } else {
          const imageSrc = currentSlide.variants?.[variantLabel]?.image?.src || currentSlide.variants?.desktop?.image?.src || currentSlide.src || "\u2014";
          assetInfoHtml = `
                    <div style="margin-top:6px;"><strong>Slide:</strong> ${slideLabel} (image)</div>
                    <div><strong>Variant:</strong> ${variantLabel}</div>
                    <div><strong>Image:</strong> ${imageSrc}</div>
                `;
        }
      }
      const debugHtml = `
            <div style="font-family: monospace; font-size: 11px; line-height: 1.3;">
                <div><strong>Phase:</strong> ${currentPhase}</div>
                <div><strong>Progress:</strong> ${(phaseProgress * 100).toFixed(1)}%</div>
                <div><strong>Remaining:</strong> ${(phaseTimeRemaining / 1e3).toFixed(2)}s</div>
                <div><strong>Slide Time:</strong> ${(slideElapsed / 1e3).toFixed(2)}s</div>
                <div><strong>Reveal:</strong> ${(phase.revealProgress * 100).toFixed(1)}%</div>
                <div><strong>Crossfade:</strong> ${(phase.crossfadeProgress * 100).toFixed(1)}%</div>
                <div><strong>Ken Burns:</strong> ${(phase.kenBurnsProgress * 100).toFixed(1)}%</div>
                ${assetInfoHtml}
            </div>
        `;
      const statusElement = this.scopedQuery(".flute-status");
      if (statusElement && this.controls.showDebugInfo) {
        statusElement.innerHTML = debugHtml;
      }
    }
    updateProgress(slideElapsed) {
      if (this.controls.singlePlay) {
        return;
      }
      if (slideElapsed === void 0) {
        ({ slideElapsed } = this.computeElapsedTimes());
      }
      if (!this.progressRing) {
        return;
      }
      const totalDuration = this.controls.flutedDuration + this.controls.revealDuration + this.controls.clearDuration + this.controls.crossfadeDuration;
      const progress = Math.min(Math.max(slideElapsed / totalDuration, 0), 1);
      let progressOpacity = 1;
      const fadeOutStart = _FlutedGlassSlideshow.PROGRESS_FADE_OUT_START;
      const fadeOutEnd = _FlutedGlassSlideshow.PROGRESS_FADE_OUT_END;
      const fadeInStart = _FlutedGlassSlideshow.PROGRESS_FADE_IN_START;
      const fadeInEnd = _FlutedGlassSlideshow.PROGRESS_FADE_IN_END;
      if (progress >= fadeOutStart && progress <= fadeOutEnd) {
        progressOpacity = 1 - (progress - fadeOutStart) / (fadeOutEnd - fadeOutStart);
      } else if (progress > fadeOutEnd) {
        progressOpacity = 0;
      } else if (progress >= fadeInStart && progress <= fadeInEnd) {
        progressOpacity = (progress - fadeInStart) / (fadeInEnd - fadeInStart);
      } else if (progress < fadeInStart) {
        progressOpacity = 0;
      }
      if (this.progressRing) {
        const circumference = 2 * Math.PI * 18;
        const strokeDasharray = `${progress * circumference} ${circumference}`;
        this.progressRing.style.strokeDasharray = strokeDasharray;
        this.progressRing.style.opacity = String(progressOpacity);
      }
      const clampedSlideElapsed = Math.max(slideElapsed, 0);
      const currentSeconds = Math.floor(clampedSlideElapsed / 1e3);
      const totalSeconds = Math.floor(totalDuration / 1e3);
      this.lastDisplayedTime = currentSeconds;
    }
    setupControls() {
      if (!this.debugEnabled) {
        return;
      }
      if (this.gui) {
        return;
      }
      this.gui = new GUI({ title: "Fluted Glass Controls" });
      const isMobile = window.innerWidth <= _FlutedGlassSlideshow.MOBILE_BREAKPOINT;
      if (isMobile) {
        this.gui.close();
      }
      const flutedFolder = this.gui.addFolder("Fluted Glass");
      if (!isMobile) {
        flutedFolder.open();
      }
      this.desktopFrequencyController = flutedFolder.add(this.controls, "desktopFrequency", 10, 200, 0.1).name("Desktop Frequency").onChange(() => {
        if (!this.isMobileViewport) {
          this.updateFrequencyForViewport();
        }
      });
      this.mobileFrequencyController = flutedFolder.add(this.controls, "mobileFrequency", 10, 200, 0.1).name("Mobile Frequency").onChange(() => {
        if (this.isMobileViewport) {
          this.updateFrequencyForViewport();
        }
      });
      flutedFolder.add(this.controls, "amp", 0, 0.12, 5e-4).name("Amplitude");
      flutedFolder.add(this.controls, "driftSpeed", 0, 1, 1e-3).name("Drift Speed");
      flutedFolder.add(this.controls, "chromaticAberration", 0, 1, 0.01).name("Chromatic Aberration");
      flutedFolder.add(this.controls, "reverseDirection").name("Reverse Direction");
      this.desktopFluteAngleController = flutedFolder.add(this.controls, "desktopFluteAngle", -Math.PI, Math.PI, 0.01).name("Desktop Flute Angle (rad)").onChange((value) => {
        this.controls.desktopFluteAngle = value;
        if (!this.isMobileViewport) {
          this.controls.fluteAngle = value;
        }
      });
      this.mobileFluteAngleController = flutedFolder.add(this.controls, "mobileFluteAngle", -Math.PI, Math.PI, 0.01).name("Mobile Flute Angle (rad)").onChange((value) => {
        this.controls.mobileFluteAngle = value;
        if (this.isMobileViewport) {
          this.controls.fluteAngle = value;
        }
      });
      const lightingFolder = this.gui.addFolder("Lighting");
      if (!isMobile) {
        lightingFolder.open();
      }
      lightingFolder.add(this.controls, "highlight", 0, 1, 0.01).name("Highlight");
      lightingFolder.add(this.controls, "shadow", 0, 1, 0.01).name("Shadow");
      lightingFolder.add(this.controls, "highlightFocus", 10, 500, 1).name("Highlight Focus");
      lightingFolder.add(this.controls, "bevelIntensity", 0, 0.1, 5e-4).name("Bevel Intensity");
      lightingFolder.add(this.controls, "bevelWidth", 0.01, 0.5, 1e-3).name("Bevel Width");
      const textureFolder = this.gui.addFolder("Glass Texture");
      if (!isMobile) {
        textureFolder.open();
      }
      textureFolder.add(this.controls, "stainScale", 5, 100, 0.5).name("Texture Scale");
      textureFolder.add(this.controls, "stainIntensity", 0, 2, 0.01).name("Texture Intensity");
      textureFolder.add(this.controls, "noiseInfluence", 0, 2, 0.01).name("Noise Influence");
      textureFolder.add(this.controls, "colorBleed", 0, 0.6, 0.01).name("Color Bleed");
      const revealFolder = this.gui.addFolder("Reveal");
      if (!isMobile) {
        revealFolder.open();
      }
      revealFolder.add(this.controls, "feather", 0.01, 1, 0.01).name("Feather");
      revealFolder.add(this.controls, "keepFluted").name("Always Fluted");
      const gradientFolder = this.gui.addFolder("Gradient Overlay");
      if (!isMobile) {
        gradientFolder.open();
      }
      gradientFolder.add(this.controls, "gradientEnabled").name("Enabled");
      this.desktopGradientSizeController = gradientFolder.add(this.controls, "desktopGradientSize", 0.2, 2, 0.01).name("Desktop Size").onChange(() => {
        if (!this.isMobileViewport) {
          this.updateGradientForViewport();
        }
      });
      this.mobileGradientSizeController = gradientFolder.add(this.controls, "mobileGradientSize", 0.2, 2, 0.01).name("Mobile Size").onChange(() => {
        if (this.isMobileViewport) {
          this.updateGradientForViewport();
        }
      });
      this.desktopGradientOpacityController = gradientFolder.add(this.controls, "desktopGradientOpacity", 0, 1, 0.01).name("Desktop Opacity").onChange(() => {
        if (!this.isMobileViewport) {
          this.updateGradientForViewport();
        }
      });
      this.mobileGradientOpacityController = gradientFolder.add(this.controls, "mobileGradientOpacity", 0, 1, 0.01).name("Mobile Opacity").onChange(() => {
        if (this.isMobileViewport) {
          this.updateGradientForViewport();
        }
      });
      this.desktopGradientScaleXController = gradientFolder.add(this.controls, "desktopGradientScaleX", 0.2, 5, 0.01).name("Desktop Scale X").onChange(() => {
        if (!this.isMobileViewport) {
          this.updateGradientForViewport();
        }
      });
      this.mobileGradientScaleXController = gradientFolder.add(this.controls, "mobileGradientScaleX", 0.2, 5, 0.01).name("Mobile Scale X").onChange(() => {
        if (this.isMobileViewport) {
          this.updateGradientForViewport();
        }
      });
      this.desktopGradientScaleYController = gradientFolder.add(this.controls, "desktopGradientScaleY", 0.2, 5, 0.01).name("Desktop Scale Y").onChange(() => {
        if (!this.isMobileViewport) {
          this.updateGradientForViewport();
        }
      });
      this.mobileGradientScaleYController = gradientFolder.add(this.controls, "mobileGradientScaleY", 0.2, 5, 0.01).name("Mobile Scale Y").onChange(() => {
        if (this.isMobileViewport) {
          this.updateGradientForViewport();
        }
      });
      this.gradientColorController = gradientFolder.addColor(this.controls, "gradientColorHex").name("Color").onChange((value) => {
        this.setGradientColor(value);
      });
      const overlayFolder = this.gui.addFolder("Texture Overlay");
      if (!isMobile) {
        overlayFolder.open();
      }
      this.overlayOpacityController = overlayFolder.add(this.controls, "overlayOpacity", 0, 1, 0.01).name("Opacity");
      this.overlayColorController = overlayFolder.addColor(this.controls, "overlayColorHex").name("Color").onChange((value) => {
        this.setOverlayColor(value);
      });
      this.overlayBlendModeController = overlayFolder.add(this.controls, "overlayBlendMode", ["normal", "darken", "multiply"]).name("Blend Mode").onChange((value) => {
        this.setOverlayBlendMode(String(value));
      });
      const kenBurnsFolder = this.gui.addFolder("Ken Burns");
      if (!isMobile) {
        kenBurnsFolder.open();
      }
      kenBurnsFolder.add(this.controls, "zoomMin", 1, 1.15, 0.01).name("Min Zoom").onChange(() => this.generateKenBurnsParams());
      kenBurnsFolder.add(this.controls, "zoomMax", 1.08, 1.2, 0.01).name("Max Zoom").onChange(() => this.generateKenBurnsParams());
      const timingFolder = this.gui.addFolder("Timing");
      if (!isMobile) {
        timingFolder.open();
      }
      this.flutedDurationController = timingFolder.add(this.controls, "flutedDuration", 500, 8e3, 100).name("Fluted Duration (ms)").onChange(() => {
        this.updateTimingSummary();
      });
      this.revealDurationController = timingFolder.add(this.controls, "revealDuration", 200, 6e3, 100).name("Reveal Duration (ms)").onChange(() => {
        this.updateTimingSummary();
      });
      this.clearDurationController = timingFolder.add(this.controls, "clearDuration", 200, 5e3, 100).name("Clear Duration (ms)").onChange(() => {
        this.updateTimingSummary();
      });
      this.crossfadeDurationController = timingFolder.add(this.controls, "crossfadeDuration", 0, 4e3, 50).name("Overlay Duration (ms)").onChange(() => {
        this.updateTimingSummary();
      });
      this.slideDurationController = timingFolder.add(
        this.controls,
        "slideDurationSeconds",
        _FlutedGlassSlideshow.MIN_SLIDE_DURATION_SECONDS,
        _FlutedGlassSlideshow.MAX_SLIDE_DURATION_SECONDS,
        _FlutedGlassSlideshow.SLIDE_DURATION_STEP_SECONDS
      ).name("Slide Duration (s)").listen().onChange((value) => this.setGlobalSlideDurationSeconds(value));
      const debugFolder = this.gui.addFolder("Debug");
      if (!isMobile) {
        debugFolder.open();
      }
      debugFolder.add(this.controls, "showDebugInfo").name("Show Debug Info").onChange(() => {
        this.updateStatus();
      });
      debugFolder.add(this.controls, "pauseAnimation").name("Pause Animation");
      debugFolder.add(this.controls, "keepFlutingActive").name("Keep Fluting Active");
      const actionsFolder = this.gui.addFolder("Actions");
      if (!isMobile) {
        actionsFolder.open();
      }
      actionsFolder.add(this, "resetToDefaults").name("Reset to Defaults");
      actionsFolder.add(this, "nextSlide").name("Next Slide");
      actionsFolder.add(this, "previousSlide").name("Previous Slide");
      actionsFolder.add(this, "restartSlideshow").name("Restart Slideshow");
      actionsFolder.add(this, "copySettingsToClipboard").name("Copy Settings");
      actionsFolder.add(this, "pasteSettingsFromClipboard").name("Paste Settings");
    }
    resetToDefaults() {
      this.controls.desktopFrequency = _FlutedGlassSlideshow.DEFAULT_DESKTOP_FREQ;
      this.controls.mobileFrequency = _FlutedGlassSlideshow.DEFAULT_MOBILE_FREQ;
      this.controls.amp = 0.0255;
      this.controls.driftSpeed = 0.543;
      this.controls.chromaticAberration = 0.04;
      this.controls.reverseDirection = false;
      this.controls.desktopFluteAngle = 0.36;
      this.controls.mobileFluteAngle = -0.11;
      this.controls.highlight = 0.02;
      this.controls.shadow = 0.02;
      this.controls.highlightFocus = 10;
      this.controls.bevelIntensity = 95e-4;
      this.controls.bevelWidth = 0.195;
      this.controls.stainScale = 5;
      this.controls.stainIntensity = 0;
      this.controls.noiseInfluence = 0;
      this.controls.colorBleed = 0;
      this.controls.feather = _FlutedGlassSlideshow.DEFAULT_FEATHER;
      this.controls.keepFluted = false;
      this.controls.transitionType = 0;
      this.controls.desktopGradientSize = _FlutedGlassSlideshow.DEFAULT_DESKTOP_GRADIENT_SIZE;
      this.controls.mobileGradientSize = _FlutedGlassSlideshow.DEFAULT_MOBILE_GRADIENT_SIZE;
      this.controls.desktopGradientOpacity = _FlutedGlassSlideshow.DEFAULT_DESKTOP_GRADIENT_OPACITY;
      this.controls.mobileGradientOpacity = _FlutedGlassSlideshow.DEFAULT_MOBILE_GRADIENT_OPACITY;
      this.controls.desktopGradientScaleX = _FlutedGlassSlideshow.DEFAULT_DESKTOP_GRADIENT_SCALE_X;
      this.controls.mobileGradientScaleX = _FlutedGlassSlideshow.DEFAULT_MOBILE_GRADIENT_SCALE_X;
      this.controls.desktopGradientScaleY = _FlutedGlassSlideshow.DEFAULT_DESKTOP_GRADIENT_SCALE_Y;
      this.controls.mobileGradientScaleY = _FlutedGlassSlideshow.DEFAULT_MOBILE_GRADIENT_SCALE_Y;
      this.controls.gradientColorHex = _FlutedGlassSlideshow.DEFAULT_GRADIENT_COLOR_HEX;
      this.controls.overlayOpacity = _FlutedGlassSlideshow.DEFAULT_OVERLAY_OPACITY;
      this.controls.overlayColorHex = _FlutedGlassSlideshow.DEFAULT_OVERLAY_COLOR_HEX;
      this.controls.overlayBlendMode = _FlutedGlassSlideshow.DEFAULT_OVERLAY_BLEND_MODE;
      this.controls.gradientEnabled = true;
      this.controls.zoomMin = 1.08;
      this.controls.zoomMax = 1.1;
      this.controls.flutedDuration = _FlutedGlassSlideshow.DEFAULT_FLUTED_DURATION_MS;
      this.controls.revealDuration = _FlutedGlassSlideshow.DEFAULT_REVEAL_DURATION_MS;
      this.controls.clearDuration = _FlutedGlassSlideshow.DEFAULT_CLEAR_DURATION_MS;
      this.controls.crossfadeDuration = _FlutedGlassSlideshow.DEFAULT_CROSSFADE_DURATION_MS;
      this.controls.backgroundColor = { r: 0, g: 0, b: 0 };
      this.controls.showDebugInfo = this.debugEnabled;
      this.controls.pauseAnimation = false;
      this.controls.keepFlutingActive = false;
      this.applyNoFlutingVisualOverrides();
      this.setGlobalSlideDurationSeconds(_FlutedGlassSlideshow.DEFAULT_SLIDE_DURATION_SECONDS);
      if (this.gui) {
        this.gui.controllersRecursive().forEach((controller) => {
          controller.updateDisplay();
        });
      }
      this.generateKenBurnsParams();
      this.updateBackgroundColor(this.controls.backgroundColor);
      this.updateFrequencyForViewport();
      this.setGradientColor(this.controls.gradientColorHex);
      this.setOverlayBlendMode(this.controls.overlayBlendMode);
      this.setOverlayColor(this.controls.overlayColorHex);
      this.updateStatus();
    }
    updateBackgroundColor(color) {
      const gl = this.gl;
      if (gl) {
        gl.clearColor(color.r, color.g, color.b, 1);
      }
    }
    nextSlide() {
      this.transitionToNextSlide();
    }
    previousSlide() {
      const currentSlide = this.images[this.currentImageIndex];
      if (currentSlide) {
        this.clearVideoLifecycle(currentSlide);
        this.pauseSlideVideo(currentSlide);
        if (currentSlide.slideType === "video" && currentSlide.currentVideoAsset?.img) {
          const videoEl = currentSlide.currentVideoAsset.img;
          if (this.isVideoElement(videoEl)) {
            videoEl.currentTime = 0;
          }
        }
      }
      this.currentImageIndex = (this.currentImageIndex - 1 + this.images.length) % this.images.length;
      this.nextImageIndex = (this.currentImageIndex + 1) % this.images.length;
      this.slideStartTime = Date.now();
      if (this.images.length > 1) {
        this.resetCrossfadeStateForSlide(this.images[this.nextImageIndex]);
      }
      const preparePromise = this.prepareSlideForDisplay(this.currentImageIndex, { isCurrent: true });
      if (this.images.length > 1) {
        this.prepareSlideForDisplay(this.nextImageIndex, { prefetch: true });
      }
      preparePromise.then(() => {
        const newCurrentSlide = this.images[this.currentImageIndex];
        if (newCurrentSlide && newCurrentSlide.slideType === "video" && newCurrentSlide.currentVideoAsset?.img) {
          const videoEl = newCurrentSlide.currentVideoAsset.img;
          if (this.isVideoElement(videoEl)) {
            videoEl.currentTime = 0;
            if (this.isPlaying) {
              this.safePlayVideo(videoEl, newCurrentSlide);
            }
          }
        }
      }).catch((error) => {
        this.log("warn", "[SlidePrep] Previous slide prepare failed", error);
      });
      this.updateStatus();
    }
    restartSlideshow() {
      const currentSlide = this.images[this.currentImageIndex];
      if (currentSlide) {
        this.clearVideoLifecycle(currentSlide);
        this.pauseSlideVideo(currentSlide);
        if (currentSlide.slideType === "video" && currentSlide.currentVideoAsset?.img) {
          const videoEl = currentSlide.currentVideoAsset.img;
          if (this.isVideoElement(videoEl)) {
            videoEl.currentTime = 0;
          }
        }
      }
      this.currentImageIndex = 0;
      this.nextImageIndex = 1;
      this.slideStartTime = Date.now();
      this.startTime = Date.now();
      if (this.images.length > 1) {
        this.resetCrossfadeStateForSlide(this.images[this.nextImageIndex]);
      }
      const preparePromise = this.prepareSlideForDisplay(this.currentImageIndex, { isCurrent: true });
      if (this.images.length > 1) {
        this.prepareSlideForDisplay(this.nextImageIndex, { prefetch: true });
      }
      preparePromise.then(() => {
        const newCurrentSlide = this.images[this.currentImageIndex];
        if (newCurrentSlide && newCurrentSlide.slideType === "video" && newCurrentSlide.currentVideoAsset?.img) {
          const videoEl = newCurrentSlide.currentVideoAsset.img;
          if (this.isVideoElement(videoEl)) {
            videoEl.currentTime = 0;
            if (this.isPlaying) {
              this.safePlayVideo(videoEl, newCurrentSlide);
            }
          }
        }
      }).catch((error) => {
        this.log("warn", "[SlidePrep] Restart prepare failed", error);
      });
      this.updateStatus();
    }
    async loadImages() {
      const manifestSlides = Array.isArray(this.slideManifest?.slides) ? this.slideManifest.slides : [];
      if (!manifestSlides.length) {
        console.warn("Slide manifest empty, using fallback content.");
        this.createFallbackImages();
        this.isLoading = false;
        this.startAnimation();
        this.updateStatus();
        return;
      }
      try {
        const slideEntries = manifestSlides.map((slideConfig) => this.buildSlideEntry(slideConfig));
        this.images = slideEntries;
        this.slides = slideEntries;
        if (slideEntries[0]) {
          await this.ensureVariantReady(slideEntries[0], slideEntries[0].activeVariant, {
            includeVideo: true,
            setActive: true
          });
          await this.prepareSlideForDisplay(0, { isCurrent: true, initial: true });
        }
        if (slideEntries[1]) {
          this.ensureVariantReady(slideEntries[1], slideEntries[1].activeVariant, {
            includeVideo: true,
            setActive: false
          }).then(() => {
            this.prepareSlideForDisplay(1, { prefetch: true });
          }).catch((error) => {
            this.log("warn", "[Prefetch] Failed to ready slide variant", error);
          });
        }
        this.updateTimingSummary();
        this.generateKenBurnsParams();
        this.isLoading = false;
        this.startAnimation();
        this.updateStatus();
        this.applyReducedMotionState();
      } catch (error) {
        console.error("Error loading slides from manifest:", error);
        this.createFallbackImages();
        this.isLoading = false;
        this.startAnimation();
        this.updateStatus();
        this.applyReducedMotionState();
      }
    }
    buildSlideEntry(slideConfig) {
      const slideType = slideConfig && slideConfig.type === "image" ? "image" : "video";
      const variantKeys = ["desktop", "mobile"];
      const variantAssets = {};
      for (const variantKey of variantKeys) {
        if (slideType === "image") {
          const requestedPath = slideConfig?.images?.[variantKey] || null;
          const fallbackPath = slideConfig?.images?.desktop || null;
          const resolvedPath = requestedPath || fallbackPath;
          if (!resolvedPath) {
            throw new Error(`Slide ${slideConfig.id || "unknown"} missing image for variant ${variantKey}`);
          }
          variantAssets[variantKey] = {
            key: variantKey,
            imagePath: resolvedPath,
            imageSourceVariant: requestedPath ? variantKey : "desktop",
            image: null,
            imagePromise: null
          };
        } else {
          const explicitPosterPath = slideConfig?.poster?.[variantKey] || null;
          const fallbackPosterPath = slideConfig?.poster?.desktop || slideConfig?.poster?.mobile || null;
          const posterPath = explicitPosterPath || fallbackPosterPath;
          if (!posterPath) {
            throw new Error(`Slide ${slideConfig.id || "unknown"} missing poster for variant ${variantKey}`);
          }
          let videoPath = null;
          if (variantKey === "mobile") {
            videoPath = slideConfig?.sources?.mobileVideo || slideConfig?.sources?.desktopVideo || null;
          } else {
            videoPath = slideConfig?.sources?.desktopVideo || slideConfig?.sources?.mobileVideo || null;
          }
          variantAssets[variantKey] = {
            key: variantKey,
            posterPath,
            posterSourceVariant: explicitPosterPath ? variantKey : fallbackPosterPath ? fallbackPosterPath === slideConfig?.poster?.mobile ? "mobile" : "desktop" : variantKey,
            poster: null,
            posterPromise: null,
            videoPath,
            videoSourceVariant: slideConfig?.sources?.[variantKey === "mobile" ? "mobileVideo" : "desktopVideo"] ? variantKey : slideConfig?.sources?.desktopVideo ? "desktop" : slideConfig?.sources?.mobileVideo ? "mobile" : variantKey,
            video: null,
            videoPromise: null
          };
        }
      }
      if (slideType === "image") {
        if (!variantAssets.mobile) {
          variantAssets.mobile = { ...variantAssets.desktop, key: "mobile" };
        }
      }
      let activeVariant = this.isMobileViewport ? "mobile" : "desktop";
      if (!variantAssets[activeVariant]) {
        activeVariant = "desktop";
      }
      const slideEntry = {
        id: slideConfig.id || "unknown",
        alt: slideConfig.alt || "",
        slideType,
        type: slideType,
        img: void 0,
        texture: void 0,
        src: void 0,
        variants: variantAssets,
        activeVariant,
        activeAssetKey: slideType === "video" ? "poster" : "image",
        isPosterActive: slideType === "video",
        currentVideoAsset: null,
        currentPosterAsset: null,
        transitionState: "ready",
        videoLoadState: slideType === "video" ? "poster" : "ready"
      };
      if (slideType === "video") {
        slideEntry.crossfadeState = {
          primed: false,
          started: false,
          waitingForPrime: false,
          onPrimeReady: null
        };
        slideEntry.videoLifecycle = {
          posterTimeout: null,
          failTimeout: null,
          pendingRAF: null
        };
      }
      return slideEntry;
    }
    async ensureVariantReady(slideEntry, variantKey, options = {}) {
      if (!slideEntry || !slideEntry.variants) {
        return;
      }
      const targetKey = slideEntry.variants[variantKey] ? variantKey : "desktop";
      const variantData = slideEntry.variants[targetKey];
      if (!variantData) {
        return;
      }
      const { includeVideo = true, setActive = false } = options;
      const shouldIncludeVideo = includeVideo && !this.lowBw;
      if (slideEntry.slideType === "image") {
        if (variantData.image) {
          if (setActive || slideEntry.activeVariant === targetKey) {
            this.applyLoadedImageVariant(slideEntry, targetKey);
          }
          return;
        }
        if (variantData.imagePromise) {
          await variantData.imagePromise.then((asset) => {
            if (setActive || slideEntry.activeVariant === targetKey) {
              this.applyLoadedImageVariant(slideEntry, targetKey);
            }
          });
          return;
        }
        const imagePath = variantData.imagePath;
        if (!imagePath) {
          return;
        }
        const promise = this.fetchImageAsset(imagePath).then((asset) => {
          const imageAsset = {
            ...asset,
            variant: targetKey,
            role: "image",
            slideId: slideEntry.id || "unknown",
            sourceVariant: variantData.imageSourceVariant || targetKey
          };
          variantData.image = imageAsset;
          variantData.imagePromise = null;
          if (setActive || slideEntry.activeVariant === targetKey) {
            this.applyLoadedImageVariant(slideEntry, targetKey);
          }
        });
        variantData.imagePromise = promise;
        await promise;
        return;
      }
      const posterPromise = this.ensureVariantPoster(slideEntry, targetKey, setActive);
      if (shouldIncludeVideo && variantData.videoPath) {
        await this.ensureVariantVideo(slideEntry, targetKey, setActive);
      }
      await posterPromise;
    }
    async ensureVariantPoster(slideEntry, variantKey, setActive = false) {
      const variantData = slideEntry?.variants?.[variantKey];
      if (!variantData) {
        return Promise.resolve(null);
      }
      if (variantData.poster) {
        if (setActive || slideEntry.activeVariant === variantKey) {
          this.updateSlidePoster(slideEntry, variantData.poster, variantKey, setActive);
        }
        return Promise.resolve(variantData.poster);
      }
      if (variantData.posterPromise) {
        return variantData.posterPromise;
      }
      if (!variantData.posterPath) {
        return Promise.resolve(null);
      }
      const promise = this.fetchImageAsset(variantData.posterPath).then((asset) => {
        const posterAsset = {
          ...asset,
          variant: variantKey,
          role: "poster",
          slideId: slideEntry.id || "unknown",
          sourceVariant: variantData.posterSourceVariant || variantKey
        };
        variantData.poster = posterAsset;
        variantData.posterPromise = null;
        if (setActive || slideEntry.activeVariant === variantKey) {
          this.updateSlidePoster(slideEntry, posterAsset, variantKey, setActive);
        }
        return posterAsset;
      }).catch((error) => {
        variantData.posterPromise = null;
        throw error;
      });
      variantData.posterPromise = promise;
      return promise;
    }
    async ensureVariantVideo(slideEntry, variantKey, setActive = false) {
      const variantData = slideEntry?.variants?.[variantKey];
      if (!variantData) {
        return Promise.resolve(null);
      }
      if (this.lowBw) {
        variantData.video = null;
        variantData.videoPromise = null;
        return Promise.resolve(null);
      }
      if (variantData.video && variantData.video.type === "video") {
        if (setActive || slideEntry.activeVariant === variantKey) {
          this.applyLoadedVideoVariant(slideEntry, variantKey, variantData.video);
        }
        return Promise.resolve(variantData.video);
      }
      if (variantData.videoPromise) {
        return variantData.videoPromise;
      }
      if (!variantData.videoPath) {
        return Promise.resolve(null);
      }
      const posterAsset = variantData.poster || slideEntry.currentPosterAsset;
      const promise = this.fetchVideoAsset(variantData.videoPath, {
        posterAsset,
        slideId: slideEntry.id,
        variant: variantKey
      }).then((asset) => {
        if (!asset) {
          variantData.videoPromise = null;
          return null;
        }
        if (asset.type === "video") {
          const videoAsset = {
            ...asset,
            variant: variantKey,
            role: "video",
            slideId: slideEntry.id || "unknown",
            sourceVariant: variantData.videoSourceVariant || variantKey
          };
          variantData.video = videoAsset;
          variantData.videoPromise = null;
          this.attachVideoEventHandlers(slideEntry, videoAsset);
          if (setActive || slideEntry.activeVariant === variantKey) {
            this.applyLoadedVideoVariant(slideEntry, variantKey, videoAsset);
          }
          return videoAsset;
        }
        variantData.videoPromise = null;
        if (!variantData.poster) {
          variantData.poster = asset;
        }
        if (setActive || slideEntry.activeVariant === variantKey) {
          this.updateSlidePoster(slideEntry, asset, variantKey, setActive);
          slideEntry.currentVideoAsset = null;
          slideEntry.videoLoadState = "error";
        }
        return asset;
      }).catch((error) => {
        variantData.videoPromise = null;
        throw error;
      });
      variantData.videoPromise = promise;
      return promise;
    }
    applyLoadedImageVariant(slideEntry, variantKey) {
      const variantData = slideEntry?.variants?.[variantKey];
      if (!variantData || !variantData.image) {
        return;
      }
      slideEntry.activeVariant = variantKey;
      slideEntry.type = "image";
      slideEntry.img = variantData.image.img;
      slideEntry.texture = variantData.image.texture;
      slideEntry.src = variantData.image.src;
      slideEntry.activeAssetKey = "image";
      slideEntry.isPosterActive = false;
    }
    updateSlidePoster(slideEntry, posterAsset, variantKey, setActive = false) {
      if (!slideEntry || !posterAsset) {
        return;
      }
      if (setActive) {
        slideEntry.activeVariant = variantKey;
      }
      slideEntry.currentPosterAsset = posterAsset;
      if (slideEntry.slideType === "video" && (slideEntry.isPosterActive || !slideEntry.currentVideoAsset)) {
        slideEntry.type = "image";
        slideEntry.img = posterAsset.img;
        slideEntry.texture = posterAsset.texture;
        slideEntry.src = posterAsset.src;
        slideEntry.activeAssetKey = "poster";
        slideEntry.isPosterActive = true;
      }
    }
    applyLoadedVideoVariant(slideEntry, variantKey, videoAsset) {
      if (this.lowBw) {
        return;
      }
      if (!slideEntry || !videoAsset) {
        return;
      }
      slideEntry.activeVariant = variantKey;
      slideEntry.currentVideoAsset = videoAsset;
      slideEntry.type = "video";
      slideEntry.img = videoAsset.img;
      slideEntry.texture = videoAsset.texture;
      slideEntry.src = videoAsset.src;
      slideEntry.activeAssetKey = "video";
      slideEntry.isPosterActive = false;
      slideEntry.videoLoadState = "ready";
    }
    attachVideoEventHandlers(slideEntry, videoAsset) {
      if (!slideEntry || !videoAsset || !videoAsset.img) {
        return;
      }
      if (videoAsset.__handlersAttached) {
        return;
      }
      const videoEl = videoAsset.img;
      if (!this.isVideoElement(videoEl)) {
        return;
      }
      videoAsset.ready = videoEl.readyState >= 3;
      const onCanPlay = () => {
        videoAsset.ready = true;
        this.handleVideoReadyForSlide(slideEntry, videoAsset);
      };
      const onError = (event) => {
        videoAsset.ready = false;
        this.handleVideoErrorForSlide(slideEntry, videoAsset, event);
      };
      videoEl.addEventListener("canplay", onCanPlay);
      videoEl.addEventListener("error", onError);
      videoAsset.__handlersAttached = true;
      videoAsset.__onCanPlay = onCanPlay;
      videoAsset.__onError = onError;
    }
    clearVideoLifecycle(slideEntry) {
      if (!slideEntry || !slideEntry.videoLifecycle) {
        return;
      }
      const lifecycle = slideEntry.videoLifecycle;
      if (lifecycle.posterTimeout) {
        clearTimeout(lifecycle.posterTimeout);
        lifecycle.posterTimeout = null;
      }
      if (lifecycle.failTimeout) {
        clearTimeout(lifecycle.failTimeout);
        lifecycle.failTimeout = null;
      }
      if (lifecycle.pendingRAF) {
        cancelAnimationFrame(lifecycle.pendingRAF);
        lifecycle.pendingRAF = null;
      }
    }
    activateVideoForSlide(slideEntry, options = {}) {
      if (this.lowBw) {
        return;
      }
      if (!slideEntry || slideEntry.slideType !== "video") {
        return;
      }
      const videoAsset = slideEntry.currentVideoAsset;
      if (!videoAsset || !videoAsset.img) {
        return;
      }
      const videoEl = videoAsset.img;
      if (!this.isVideoElement(videoEl)) {
        return;
      }
      slideEntry.type = "video";
      slideEntry.img = videoEl;
      slideEntry.texture = videoAsset.texture;
      slideEntry.src = videoAsset.src;
      slideEntry.activeAssetKey = "video";
      slideEntry.isPosterActive = false;
      slideEntry.videoLoadState = "ready";
      if (options.ensureTimeZero) {
        videoEl.currentTime = 0;
      }
      if (options.autoplay !== false && this.isPlaying) {
        this.safePlayVideo(videoEl, slideEntry);
      }
    }
    activatePosterForSlide(slideEntry) {
      if (!slideEntry || slideEntry.slideType !== "video") {
        return;
      }
      const posterAsset = slideEntry.currentPosterAsset;
      if (!posterAsset || !posterAsset.img) {
        return;
      }
      slideEntry.type = "image";
      slideEntry.img = posterAsset.img;
      slideEntry.texture = posterAsset.texture;
      slideEntry.src = posterAsset.src;
      slideEntry.activeAssetKey = "poster";
      slideEntry.isPosterActive = true;
      slideEntry.videoLoadState = slideEntry.videoLoadState === "ready" ? "ready" : slideEntry.videoLoadState || "poster";
    }
    handleVideoReadyForSlide(slideEntry, videoAsset) {
      if (!slideEntry || slideEntry.slideType !== "video") {
        return;
      }
      if (this.lowBw) {
        this.teardownVideoAsset(videoAsset);
        if (slideEntry.currentPosterAsset) {
          this.activatePosterForSlide(slideEntry);
        }
        return;
      }
      const activeVariantData = slideEntry.variants?.[slideEntry.activeVariant];
      if (activeVariantData && activeVariantData.video && activeVariantData.video.img !== videoAsset.img) {
        return;
      }
      slideEntry.currentVideoAsset = videoAsset;
      slideEntry.videoLoadState = "ready";
      this.clearVideoLifecycle(slideEntry);
      if (this.images[this.currentImageIndex] !== slideEntry) {
        return;
      }
      if (slideEntry.activeAssetKey === "video" && this.isVideoElement(videoAsset.img)) {
        this.safePlayVideo(videoAsset.img, slideEntry);
        return;
      }
      slideEntry.videoLifecycle = slideEntry.videoLifecycle || {};
      slideEntry.videoLifecycle.pendingRAF = requestAnimationFrame(() => {
        this.activateVideoForSlide(slideEntry, { autoplay: true });
      });
    }
    handleVideoErrorForSlide(slideEntry, videoAsset, event) {
      if (!slideEntry || slideEntry.slideType !== "video") {
        return;
      }
      this.clearVideoLifecycle(slideEntry);
      slideEntry.videoLoadState = "error";
      if (typeof event === "object" && event && "error" in event) {
        const errorEvent = event;
        this.log("error", "[VideoError]", errorEvent.error?.message || errorEvent.error, errorEvent.error);
      } else {
        this.log("error", "[VideoError]", "Unknown video failure for slide", slideEntry.id || "unknown");
      }
      if (slideEntry.currentPosterAsset) {
        this.activatePosterForSlide(slideEntry);
      }
      this.pauseSlideVideo(slideEntry);
    }
    async prepareVideoSlideForDisplay(slideEntry, options = {}) {
      if (!slideEntry || slideEntry.slideType !== "video") {
        return;
      }
      if (this.lowBw) {
        if (slideEntry.currentPosterAsset) {
          this.activatePosterForSlide(slideEntry);
        }
        slideEntry.videoLoadState = "disabled";
        return;
      }
      const { isCurrent = false, initial = false } = options;
      slideEntry.videoLifecycle = slideEntry.videoLifecycle || {
        posterTimeout: null,
        failTimeout: null,
        pendingRAF: null
      };
      this.clearVideoLifecycle(slideEntry);
      const videoAsset = slideEntry.currentVideoAsset;
      if (!videoAsset || !videoAsset.img) {
        slideEntry.videoLoadState = "missing";
        if (slideEntry.currentPosterAsset) {
          this.activatePosterForSlide(slideEntry);
        }
        return;
      }
      this.attachVideoEventHandlers(slideEntry, videoAsset);
      const video = videoAsset.img;
      if (!this.isVideoElement(video)) {
        return;
      }
      if (video.readyState >= 3) {
        videoAsset.ready = true;
        this.activateVideoForSlide(slideEntry, { autoplay: isCurrent });
        return;
      }
      slideEntry.videoLoadState = "loading";
      const lifecycle = slideEntry.videoLifecycle;
      if (initial) {
        if (slideEntry.currentPosterAsset) {
          this.activatePosterForSlide(slideEntry);
        }
      } else if (isCurrent && slideEntry.currentPosterAsset) {
        lifecycle.posterTimeout = setTimeout(() => {
          if (slideEntry.videoLoadState !== "ready") {
            this.activatePosterForSlide(slideEntry);
          }
        }, _FlutedGlassSlideshow.POSTER_ACTIVATION_DELAY_MS);
      }
      if (isCurrent) {
        lifecycle.failTimeout = setTimeout(() => {
          if (slideEntry.videoLoadState === "ready") {
            return;
          }
          slideEntry.videoLoadState = "timeout";
          if (slideEntry.currentPosterAsset) {
            this.activatePosterForSlide(slideEntry);
          }
          this.pauseSlideVideo(slideEntry);
        }, _FlutedGlassSlideshow.VIDEO_FAILSAFE_TIMEOUT_MS);
      }
    }
    applyVariantToSlide(slideEntry, variantKey) {
      if (!slideEntry || !slideEntry.variants) {
        return;
      }
      this.ensureVariantReady(slideEntry, variantKey, {
        includeVideo: true,
        setActive: true
      }).catch((error) => {
        this.log("warn", "[VariantApply] Failed to apply variant", error);
      });
    }
    async prepareSlideForDisplay(index, options = {}) {
      const slideEntry = this.images && this.images[index];
      if (!slideEntry) {
        return;
      }
      const { isCurrent = false, initial = false, prefetch = false } = options;
      const desiredVariant = this.isMobileViewport ? "mobile" : "desktop";
      const shouldApplyVariant = isCurrent || initial || prefetch;
      await this.ensureVariantReady(slideEntry, desiredVariant, {
        includeVideo: true,
        setActive: shouldApplyVariant
      });
      if (slideEntry.slideType === "video" && !this.lowBw) {
        if (!isCurrent) {
          this.resetCrossfadeStateForSlide(slideEntry);
        }
        await this.prepareVideoSlideForDisplay(slideEntry, { isCurrent, initial });
        if (!isCurrent) {
          this.primeVideoForCrossfade(slideEntry);
        }
      } else if (isCurrent || initial) {
        const variantData = slideEntry.variants?.[slideEntry.activeVariant] || slideEntry.variants?.desktop;
        if (variantData?.image) {
          slideEntry.img = variantData.image.img;
          slideEntry.texture = variantData.image.texture;
          slideEntry.src = variantData.image.src;
        }
        if (slideEntry.slideType === "video" && slideEntry.currentPosterAsset) {
          slideEntry.img = slideEntry.currentPosterAsset.img;
          slideEntry.texture = slideEntry.currentPosterAsset.texture;
          slideEntry.src = slideEntry.currentPosterAsset.src;
          slideEntry.activeAssetKey = "poster";
          slideEntry.isPosterActive = true;
        }
      }
    }
    async safePlayVideo(videoElement, slideEntry) {
      if (!videoElement) {
        return;
      }
      try {
        const playPromise = videoElement.play();
        if (playPromise && typeof playPromise.catch === "function") {
          playPromise.catch((err) => {
            this.log("warn", "[VideoPlay] Failed to autoplay slide", slideEntry?.id || "unknown", err);
          });
        }
      } catch (error) {
        this.log("warn", "[VideoPlay] Exception during autoplay", error);
      }
    }
    pauseSlideVideo(slideEntry) {
      if (!slideEntry || slideEntry.slideType !== "video") {
        return;
      }
      const videoAsset = slideEntry.currentVideoAsset;
      const video = videoAsset && videoAsset.img;
      if (!video || !this.isVideoElement(video)) {
        return;
      }
      if (!video.paused) {
        try {
          video.pause();
        } catch (error) {
          this.log("warn", "[VideoPause] Failed to pause slide video", error);
        }
      }
    }
    pauseVideoSilently(video) {
      if (!video || video.paused) {
        return;
      }
      try {
        video.pause();
      } catch (error) {
      }
    }
    seekVideoSafely(video, targetTime) {
      if (!video || typeof targetTime !== "number" || Number.isNaN(targetTime)) {
        return;
      }
      const duration = video.duration;
      let clampedTime = targetTime;
      if (typeof duration === "number" && !Number.isNaN(duration) && duration !== Infinity) {
        const epsilon = Math.min(0.125, Math.max(duration * 1e-3, 2e-3));
        clampedTime = Math.max(0, Math.min(targetTime, Math.max(duration - epsilon, 0)));
      } else {
        clampedTime = Math.max(0, targetTime);
      }
      try {
        video.currentTime = clampedTime;
      } catch (error) {
      }
    }
    resetCrossfadeStateForSlide(slideEntry) {
      if (!slideEntry || slideEntry.slideType !== "video") {
        return;
      }
      slideEntry.crossfadeState = slideEntry.crossfadeState || {
        primed: false,
        started: false,
        waitingForPrime: false,
        onPrimeReady: null
      };
      const state = slideEntry.crossfadeState;
      if (!this.isCrossfadeState(state)) {
        return;
      }
      const video = slideEntry.currentVideoAsset && slideEntry.currentVideoAsset.img;
      if (state.onPrimeReady && video && this.isVideoElement(video)) {
        video.removeEventListener("loadedmetadata", state.onPrimeReady);
        video.removeEventListener("loadeddata", state.onPrimeReady);
      }
      state.primed = false;
      state.started = false;
      state.waitingForPrime = false;
      state.onPrimeReady = null;
    }
    primeVideoForCrossfade(slideEntry) {
      if (!slideEntry || slideEntry.slideType !== "video") {
        return;
      }
      if (this.lowBw) {
        return;
      }
      const videoAsset = slideEntry.currentVideoAsset;
      const video = videoAsset && videoAsset.img;
      if (!video || !this.isVideoElement(video)) {
        return;
      }
      const state = slideEntry.crossfadeState || (slideEntry.crossfadeState = {
        primed: false,
        started: false,
        waitingForPrime: false,
        onPrimeReady: null
      });
      if (!this.isCrossfadeState(state)) {
        return;
      }
      if (state.primed) {
        return;
      }
      const prime = () => {
        state.waitingForPrime = false;
        if (!state.started) {
          this.pauseVideoSilently(video);
          this.seekVideoSafely(video, 0);
        }
        state.primed = true;
        if (state.onPrimeReady) {
          video.removeEventListener("loadedmetadata", state.onPrimeReady);
          video.removeEventListener("loadeddata", state.onPrimeReady);
          state.onPrimeReady = null;
        }
      };
      if (video.readyState >= 1 && !Number.isNaN(video.duration)) {
        prime();
        return;
      }
      if (state.waitingForPrime) {
        return;
      }
      state.waitingForPrime = true;
      const onPrimeReady = () => {
        prime();
      };
      state.onPrimeReady = onPrimeReady;
      video.addEventListener("loadedmetadata", onPrimeReady, { once: true });
      video.addEventListener("loadeddata", onPrimeReady, { once: true });
    }
    beginCrossfadeForVideo(slideEntry) {
      if (!slideEntry || slideEntry.slideType !== "video") {
        return;
      }
      if (this.lowBw) {
        return;
      }
      const videoAsset = slideEntry.currentVideoAsset;
      const video = videoAsset && videoAsset.img;
      if (!video || !this.isVideoElement(video)) {
        return;
      }
      const state = slideEntry.crossfadeState || (slideEntry.crossfadeState = {
        primed: false,
        started: false,
        waitingForPrime: false,
        onPrimeReady: null
      });
      if (!this.isCrossfadeState(state)) {
        return;
      }
      if (!state.primed) {
        this.primeVideoForCrossfade(slideEntry);
      }
      this.seekVideoSafely(video, 0);
      state.started = true;
      if (this.isPlaying && video.paused) {
        this.safePlayVideo(video, slideEntry);
      }
    }
    holdVideoAtStart(slideEntry) {
      if (!slideEntry || slideEntry.slideType !== "video") {
        return;
      }
      if (this.lowBw) {
        return;
      }
      const videoAsset = slideEntry.currentVideoAsset;
      const video = videoAsset && videoAsset.img;
      if (!video || !this.isVideoElement(video)) {
        return;
      }
      const state = slideEntry.crossfadeState || (slideEntry.crossfadeState = {
        primed: false,
        started: false,
        waitingForPrime: false,
        onPrimeReady: null
      });
      if (!this.isCrossfadeState(state)) {
        return;
      }
      state.started = false;
      this.primeVideoForCrossfade(slideEntry);
      if (state.primed) {
        this.pauseVideoSilently(video);
        if (video.currentTime > 1e-3) {
          this.seekVideoSafely(video, 0);
        }
      }
    }
    managePrefetchedVideoPlayback(phase, previousCrossfadeProgress) {
      if (!this.images || this.images.length <= 1) {
        return;
      }
      if (this.lowBw) {
        return;
      }
      const nextMedia = this.images[this.nextImageIndex];
      if (!nextMedia || nextMedia.slideType !== "video") {
        return;
      }
      const videoAsset = nextMedia.currentVideoAsset;
      const nextVideo = videoAsset && videoAsset.img;
      if (!nextVideo || !this.isVideoElement(nextVideo)) {
        return;
      }
      const currentProgress = phase.crossfadeProgress || 0;
      const justEnteredCrossfade = currentProgress > 0 && previousCrossfadeProgress <= 0;
      const crossfadeActive = currentProgress > 0;
      if (justEnteredCrossfade) {
        this.beginCrossfadeForVideo(nextMedia);
      }
      if (crossfadeActive) {
        if (nextVideo.paused && this.isPlaying) {
          this.safePlayVideo(nextVideo, nextMedia);
        }
      } else {
        this.holdVideoAtStart(nextMedia);
      }
    }
    async fetchImageAsset(url) {
      if (!url) {
        throw new Error("No URL provided");
      }
      const cacheKey = `image:${url}`;
      const cached = this.assetCache.get(cacheKey);
      if (cached) {
        return cached;
      }
      const promise = this.loadImage(url);
      this.assetCache.set(cacheKey, promise);
      return promise;
    }
    async fetchVideoAsset(url, options = {}) {
      if (!url) {
        throw new Error("No URL provided");
      }
      const cacheKey = `video:${url}`;
      const cached = this.assetCache.get(cacheKey);
      if (cached) {
        return cached;
      }
      const promise = this.loadVideo(url, options);
      this.assetCache.set(cacheKey, promise);
      return promise;
    }
    loadImage(url) {
      return new Promise((resolve, reject) => {
        const img = new Image();
        if (this.isCrossOriginUrl(url)) {
          img.crossOrigin = "anonymous";
        }
        img.onload = () => {
          try {
            const texture = this.createTexture(img);
            const asset = {
              img,
              texture,
              type: "image",
              src: url,
              ready: true
            };
            resolve(asset);
          } catch (error) {
            console.error("Failed to create texture for:", url, error);
            reject(error);
          }
        };
        img.onerror = (error) => {
          console.error("Failed to load image:", url, error);
          reject(error);
        };
        img.src = url;
      });
    }
    computeOverlayMaskCPU(uv, progress) {
      const diagonalDirection = this.controls.reverseDirection ? -1 : 1;
      const invSqrt2 = 1 / Math.sqrt(2);
      const baseDir = diagonalDirection > 0 ? [-invSqrt2, invSqrt2] : [invSqrt2, invSqrt2];
      const cosAngle = Math.cos(this.controls.fluteAngle);
      const sinAngle = Math.sin(this.controls.fluteAngle);
      const rotatedDir = [
        baseDir[0] * cosAngle - baseDir[1] * sinAngle,
        baseDir[0] * sinAngle + baseDir[1] * cosAngle
      ];
      const centeredUV = [(uv[0] - 0.5) * 2, (uv[1] - 0.5) * 2];
      const diagonal = centeredUV[0] * rotatedDir[0] + centeredUV[1] * rotatedDir[1];
      const sqrt2 = Math.sqrt(2);
      const coord = (diagonal + sqrt2) / (2 * sqrt2) * 2;
      const clampedCoord = Math.max(Math.min(coord, 2), 0);
      const diagNorm = Math.max(Math.min(clampedCoord * 0.5, 1), 0);
      const sweep = Math.max(Math.min(progress, 1), 0);
      const featherWidth = Math.max(this.controls.feather, 1e-3);
      const halfFeather = featherWidth * 0.5;
      const front = sweep * (1 + featherWidth);
      const edge0 = front - halfFeather;
      const edge1 = front + halfFeather;
      const mask = 1 - this.smoothstep(edge0, edge1, diagNorm);
      return Math.max(0, Math.min(mask, 1));
    }
    computeOverlayFront(progress) {
      const sweep = Math.max(Math.min(progress, 1), 0);
      const featherWidth = Math.max(this.controls.feather, 1e-3);
      const halfFeather = featherWidth * 0.5;
      const front = sweep * (1 + featherWidth);
      return {
        front,
        edge0: front - halfFeather,
        edge1: front + halfFeather
      };
    }
    smoothstep(edge0, edge1, x) {
      if (edge0 === edge1) {
        return x < edge0 ? 0 : 1;
      }
      const t = Math.max(0, Math.min((x - edge0) / (edge1 - edge0), 1));
      return t * t * (3 - 2 * t);
    }
    guessVideoMimeType(url) {
      if (!url) {
        return "";
      }
      const extension = url.toLowerCase().split(".").pop();
      switch (extension) {
        case "mp4":
        case "m4v":
          return 'video/mp4; codecs="avc1.42E01E, mp4a.40.2"';
        case "webm":
          return 'video/webm; codecs="vp8, vorbis"';
        case "mov":
          return "video/quicktime";
        case "ogg":
        case "ogv":
          return 'video/ogg; codecs="theora, vorbis"';
        default:
          return "";
      }
    }
    loadVideo(url, options = {}) {
      return new Promise((resolve) => {
        const { posterAsset = null, slideId = null, variant = "desktop" } = options;
        const debugTag = `[VideoLoad] ${slideId || url} (${variant})`;
        if (this.lowBw) {
          this.log("log", `${debugTag} skipped (low bandwidth mode)`);
          if (posterAsset) {
            resolve(Object.assign({}, posterAsset, {
              usedAsPosterFallback: true,
              fallbackReason: "low-bandwidth-mode",
              sourceVideo: url
            }));
            return;
          }
          this.createPlaceholderImage(url, variant).then((placeholder) => {
            resolve(Object.assign({}, placeholder, {
              usedAsPosterFallback: true,
              fallbackReason: "low-bandwidth-mode",
              sourceVideo: url
            }));
          });
          return;
        }
        const video = document.createElement("video");
        const mimeType = this.guessVideoMimeType(url);
        this.log("log", `${debugTag} starting (mobileSafari=${this.isMobileSafari}, mimeType=${mimeType || "unknown"})`);
        const isCrossOrigin = this.isCrossOriginUrl(url);
        if (this.isMobileSafari) {
          if (mimeType) {
            const supportLevel = video.canPlayType(mimeType) || "";
            this.log("log", `${debugTag} canPlayType(${mimeType}) -> ${supportLevel || "unsupported"}`);
            if (!supportLevel) {
              this.log("warn", `${debugTag} Safari reported unsupported mime; attempting load anyway`);
            }
          }
          video.setAttribute("webkit-playsinline", "");
        }
        if (isCrossOrigin) {
          video.crossOrigin = "anonymous";
          video.setAttribute("crossorigin", "anonymous");
        }
        video.loop = !this.controls.singlePlay;
        video.muted = true;
        video.defaultMuted = true;
        video.playsInline = true;
        video.preload = "auto";
        video.setAttribute("playsinline", "");
        video.setAttribute("muted", "");
        if (this.hiddenMediaContainer) {
          this.hiddenMediaContainer.appendChild(video);
        }
        let resolved = false;
        let cleanupInvoked = false;
        let pendingLoad = null;
        let onLoadedData = null;
        let onCanPlayEvent = null;
        let metadataHandler = null;
        let onErrorEvent = null;
        const HAVE_FUTURE_DATA = typeof HTMLMediaElement !== "undefined" && typeof HTMLMediaElement.HAVE_FUTURE_DATA === "number" ? HTMLMediaElement.HAVE_FUTURE_DATA : 3;
        const cleanupPendingLoad = () => {
          if (cleanupInvoked) {
            return;
          }
          cleanupInvoked = true;
          if (onLoadedData) {
            video.removeEventListener("loadeddata", onLoadedData);
            onLoadedData = null;
          }
          if (onCanPlayEvent) {
            video.removeEventListener("canplay", onCanPlayEvent);
            onCanPlayEvent = null;
          }
          if (metadataHandler) {
            video.removeEventListener("loadedmetadata", metadataHandler);
            metadataHandler = null;
          }
          if (onErrorEvent) {
            video.removeEventListener("error", onErrorEvent);
            onErrorEvent = null;
          }
          if (pendingLoad) {
            this.pendingVideoLoads.delete(pendingLoad);
          }
        };
        const ensureVideoReady = (trigger) => {
          if (resolved) {
            return;
          }
          if (video.readyState >= HAVE_FUTURE_DATA) {
            resolveVideo(trigger);
            return;
          }
          setTimeout(() => {
            if (!resolved && !this.lowBw && video.readyState >= HAVE_FUTURE_DATA) {
              resolveVideo(`${trigger}-delayed`);
            }
          }, 120);
        };
        const settleWithPlaceholder = (reason) => {
          if (resolved) {
            return;
          }
          cleanupPendingLoad();
          resolved = true;
          console.warn(`${debugTag} falling back to placeholder (${reason})`);
          this.abortVideoElement(video);
          if (posterAsset) {
            const fallbackPoster = {
              ...posterAsset,
              usedAsPosterFallback: true,
              fallbackReason: reason,
              sourceVideo: url
            };
            resolve(fallbackPoster);
            return;
          }
          this.createPlaceholderImage(url, variant).then((placeholder) => {
            resolve(Object.assign({}, placeholder, {
              usedAsPosterFallback: true,
              fallbackReason: reason,
              sourceVideo: url
            }));
          });
        };
        const resolveVideo = (trigger) => {
          if (resolved) {
            return;
          }
          cleanupPendingLoad();
          if (this.lowBw) {
            settleWithPlaceholder("low-bandwidth-mode");
            return;
          }
          this.log("log", `${debugTag} resolving via ${trigger}, readyState=${video.readyState}`);
          try {
            const texture = this.createVideoTexture(video);
            resolved = true;
            this.log("log", `${debugTag} resolved successfully`);
            const asset = { img: video, texture, type: "video", src: url, ready: true };
            resolve(asset);
          } catch (error) {
            this.log("error", `${debugTag} failed to create video texture`, error);
            settleWithPlaceholder("texture-error");
          }
        };
        pendingLoad = {
          video,
          forceFallback: (reason) => settleWithPlaceholder(reason)
        };
        this.pendingVideoLoads.add(pendingLoad);
        metadataHandler = () => {
          ensureVideoReady("loadedmetadata");
        };
        onLoadedData = () => ensureVideoReady("loadeddata");
        onCanPlayEvent = () => ensureVideoReady("canplay");
        onErrorEvent = () => {
          const error = video.error;
          const code = error ? error.code : "unknown";
          settleWithPlaceholder(`error code ${code}`);
        };
        video.addEventListener("loadeddata", onLoadedData, { once: true });
        video.addEventListener("canplay", onCanPlayEvent, { once: true });
        video.addEventListener("loadedmetadata", metadataHandler, { once: true });
        video.addEventListener("error", onErrorEvent, { once: true });
        try {
          video.src = url;
          video.load();
        } catch (error) {
          console.error(`${debugTag} failed to initiate load`, error);
          settleWithPlaceholder("load-init-error");
        }
      });
    }
    createTexture(img) {
      const texture = this.gl.createTexture();
      this.gl.bindTexture(this.gl.TEXTURE_2D, texture);
      try {
        this.gl.texImage2D(this.gl.TEXTURE_2D, 0, this.gl.RGBA, this.gl.RGBA, this.gl.UNSIGNED_BYTE, img);
      } catch (error) {
        console.error("CORS error creating texture, using fallback:", error);
        const fallbackPixel = new Uint8Array([255, 255, 255, 255]);
        this.gl.texImage2D(this.gl.TEXTURE_2D, 0, this.gl.RGBA, 1, 1, 0, this.gl.RGBA, this.gl.UNSIGNED_BYTE, fallbackPixel);
      }
      this.gl.texParameteri(this.gl.TEXTURE_2D, this.gl.TEXTURE_WRAP_S, this.gl.CLAMP_TO_EDGE);
      this.gl.texParameteri(this.gl.TEXTURE_2D, this.gl.TEXTURE_WRAP_T, this.gl.CLAMP_TO_EDGE);
      this.gl.texParameteri(this.gl.TEXTURE_2D, this.gl.TEXTURE_MIN_FILTER, this.gl.LINEAR);
      this.gl.texParameteri(this.gl.TEXTURE_2D, this.gl.TEXTURE_MAG_FILTER, this.gl.LINEAR);
      return texture;
    }
    createVideoTexture(video) {
      const texture = this.gl.createTexture();
      this.gl.bindTexture(this.gl.TEXTURE_2D, texture);
      this.gl.texParameteri(this.gl.TEXTURE_2D, this.gl.TEXTURE_WRAP_S, this.gl.CLAMP_TO_EDGE);
      this.gl.texParameteri(this.gl.TEXTURE_2D, this.gl.TEXTURE_WRAP_T, this.gl.CLAMP_TO_EDGE);
      this.gl.texParameteri(this.gl.TEXTURE_2D, this.gl.TEXTURE_MIN_FILTER, this.gl.LINEAR);
      this.gl.texParameteri(this.gl.TEXTURE_2D, this.gl.TEXTURE_MAG_FILTER, this.gl.LINEAR);
      return texture;
    }
    createPlaceholderImage(originalUrl = null, variant = null) {
      const isMobile = variant === "mobile" || variant === null && this.isMobileViewport;
      const width = isMobile ? 1440 : 1920;
      const height = isMobile ? 810 : 1080;
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      ctx.fillStyle = "#515151";
      ctx.fillRect(0, 0, width, height);
      const img = new Image();
      img.src = canvas.toDataURL();
      return new Promise((resolve) => {
        img.onload = () => {
          const texture = this.createTexture(img);
          resolve({
            img,
            texture,
            type: "image",
            isPlaceholder: true,
            src: originalUrl || ""
          });
        };
      });
    }
    createFallbackImages() {
      const themes = [
        { colors: ["#667eea", "#764ba2"], name: "Purple Gradient" },
        { colors: ["#f093fb", "#f5576c"], name: "Pink Sunset" },
        { colors: ["#4facfe", "#00f2fe"], name: "Ocean Blue" },
        { colors: ["#43e97b", "#38f9d7"], name: "Mint Fresh" }
      ];
      this.images = themes.map((theme, index) => {
        const canvas = document.createElement("canvas");
        canvas.width = 1920;
        canvas.height = 1080;
        const ctx = canvas.getContext("2d");
        const gradient = ctx.createLinearGradient(0, 0, 1920, 1080);
        gradient.addColorStop(0, theme.colors[0]);
        gradient.addColorStop(1, theme.colors[1]);
        ctx.fillStyle = gradient;
        ctx.fillRect(0, 0, 1920, 1080);
        ctx.globalAlpha = 0.1;
        for (let i = 0; i < 50; i++) {
          ctx.fillStyle = "white";
          ctx.beginPath();
          ctx.arc(Math.random() * 1920, Math.random() * 1080, Math.random() * 100, 0, 2 * Math.PI);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
        ctx.fillStyle = "rgba(255, 255, 255, 0.9)";
        ctx.font = "bold 72px system-ui, -apple-system, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(theme.name, 960, 500);
        ctx.fillStyle = "rgba(255, 255, 255, 0.7)";
        ctx.font = "32px system-ui, -apple-system, sans-serif";
        ctx.fillText("FLUTEY Glass Demo", 960, 580);
        const texture = this.createTexture(canvas);
        const asset = {
          img: canvas,
          texture,
          type: "image",
          src: `fallback-${index}`,
          role: "image",
          variant: "desktop"
        };
        return {
          id: `fallback-${index}`,
          alt: `${theme.name} gradient backup`,
          slideType: "image",
          type: "image",
          img: canvas,
          texture,
          src: asset.src,
          activeVariant: "desktop",
          activeAssetKey: "image",
          variants: {
            desktop: { key: "desktop", image: asset },
            mobile: { key: "mobile", image: asset }
          }
        };
      });
      this.slides = this.images;
      if (this.images.length > 0) {
        this.prepareSlideForDisplay(0, { isCurrent: true, initial: true });
      }
      if (this.images.length > 1) {
        this.prepareSlideForDisplay(1, { prefetch: true });
      }
      this.generateKenBurnsParams();
      this.updateTimingSummary();
    }
    generateKenBurnsParams() {
      this.kenBurnsParams = [];
      let lastImageParams = null;
      for (let i = 0; i < this.images.length; i++) {
        const currentMedia = this.images[i];
        const treatAsVideo = currentMedia && currentMedia.slideType === "video" && !this.lowBw && !currentMedia.lowBandwidthLocked;
        if (treatAsVideo) {
          this.kenBurnsParams.push(null);
          continue;
        }
        const centerX = 0.2 + Math.random() * 0.6;
        const centerY = 0.2 + Math.random() * 0.6;
        const panX = (Math.random() - 0.5) * 0.1;
        const panY = (Math.random() - 0.5) * 0.1;
        let startCenter, startZoom;
        if (lastImageParams) {
          startCenter = [...lastImageParams.endCenter];
          startZoom = lastImageParams.endZoom;
        } else {
          startCenter = [centerX, centerY];
          startZoom = this.controls.zoomMin;
        }
        const params = {
          startCenter,
          endCenter: [centerX + panX, centerY + panY],
          startZoom,
          endZoom: this.controls.zoomMax
        };
        this.kenBurnsParams.push(params);
        lastImageParams = params;
      }
    }
    startAnimation() {
      this.log("log", "Starting animation loop...");
      this.slideStartTime = Date.now();
      this.animate();
    }
    animate() {
      const currentTime = Date.now();
      let { elapsed, slideElapsed } = this.computeElapsedTimes(currentTime);
      if (this.controls.singlePlay && this.currentImageIndex === 0) {
        const maxSinglePlayDuration = this.controls.flutedDuration + this.controls.revealDuration + this.controls.clearDuration;
        slideElapsed = Math.min(slideElapsed, maxSinglePlayDuration);
      }
      this.updateProgress(slideElapsed);
      const phase = this.calculateSlidePhase(slideElapsed);
      if (this.isContextLost) {
        requestAnimationFrame(() => this.animate());
        return;
      }
      if (this.controls.showDebugInfo) {
        this.updateDebugDisplay(slideElapsed, phase);
      }
      this.render(phase, elapsed);
      if (this.debugEnabled && this.controls.crossfadeDuration > 0) {
        if (phase.crossfadeProgress > 0) {
          if (this.overlayDebugLastLog < 0 || Math.abs(phase.crossfadeProgress - this.overlayDebugLastLog) >= 0.1) {
            this.overlayDebugLastLog = phase.crossfadeProgress;
            const samples = [
              { name: "UR", uv: [0.98, 0.02] },
              { name: "Center", uv: [0.5, 0.5] },
              { name: "LL", uv: [0.02, 0.98] }
            ];
            const overlayValues = samples.map((sample) => `${sample.name}:${this.computeOverlayMaskCPU(sample.uv, phase.crossfadeProgress).toFixed(3)}`);
            const overlayFront = this.computeOverlayFront(phase.crossfadeProgress);
          }
        } else if (this.overlayDebugLastLog >= 0) {
          this.overlayDebugLastLog = -1;
        }
      }
      if (this.isPlaying) {
        if (this.controls.singlePlay && this.currentImageIndex === 0) {
          const singlePlayDuration = this.controls.flutedDuration + this.controls.revealDuration + this.controls.clearDuration;
          if (slideElapsed >= singlePlayDuration) {
            this.isPlaying = false;
            this.pausedTime = currentTime;
          }
        } else {
          const crossfadeDuration = this.controls.crossfadeDuration;
          const totalSlideDuration = this.controls.flutedDuration + this.controls.revealDuration + this.controls.clearDuration + crossfadeDuration;
          const transitionBuffer = crossfadeDuration > 0 ? 50 : 0;
          if (slideElapsed >= totalSlideDuration + transitionBuffer) {
            this.transitionToNextSlide();
          }
        }
      }
      requestAnimationFrame(() => this.animate());
    }
    calculateSlidePhase(slideElapsed) {
      const phase = {
        revealProgress: 0,
        crossfadeProgress: 0,
        kenBurnsProgress: 0,
        zoomCenter: [0.5, 0.5],
        zoomFactor: 1,
        nextZoomCenter: [0.5, 0.5],
        nextZoomFactor: 1
      };
      const flutedDuration = this.controls.flutedDuration;
      const revealDuration = this.controls.revealDuration;
      const effectiveClearDuration = this.controls.clearDuration;
      const crossfadeDuration = this.controls.crossfadeDuration;
      const flutedPhaseEnd = flutedDuration;
      const revealPhaseEnd = flutedPhaseEnd + revealDuration;
      const clearPhaseEnd = revealPhaseEnd + effectiveClearDuration;
      const crossfadePhaseEnd = clearPhaseEnd + crossfadeDuration;
      const totalKenBurnsDuration = Math.max(flutedDuration + revealDuration + effectiveClearDuration, 1);
      if (slideElapsed < flutedPhaseEnd) {
        phase.revealProgress = 0;
        phase.kenBurnsProgress = Math.min(slideElapsed / totalKenBurnsDuration, 1);
      } else if (slideElapsed < revealPhaseEnd) {
        const revealTime = slideElapsed - flutedPhaseEnd;
        phase.revealProgress = Math.min(revealTime / revealDuration, 1);
        phase.kenBurnsProgress = Math.min(slideElapsed / totalKenBurnsDuration, 1);
      } else if (slideElapsed < clearPhaseEnd) {
        phase.revealProgress = 1;
        phase.kenBurnsProgress = Math.min(slideElapsed / totalKenBurnsDuration, 1);
      } else if (crossfadeDuration > 0 && slideElapsed < crossfadePhaseEnd) {
        const crossfadeTime = slideElapsed - clearPhaseEnd;
        phase.revealProgress = 1;
        phase.kenBurnsProgress = 1;
        phase.crossfadeProgress = Math.min(crossfadeTime / Math.max(crossfadeDuration, 1), 1);
      } else {
        phase.revealProgress = 1;
        phase.kenBurnsProgress = 1;
        phase.crossfadeProgress = crossfadeDuration > 0 ? 1 : 0;
      }
      const currentMedia = this.images[this.currentImageIndex];
      const params = this.kenBurnsParams[this.currentImageIndex];
      const shouldApplyKenBurns = currentMedia && (currentMedia.slideType === "image" || currentMedia.activeAssetKey === "image" || currentMedia.activeAssetKey === "poster" || currentMedia.lowBandwidthLocked || this.lowBw);
      if (params && shouldApplyKenBurns) {
        const t = phase.kenBurnsProgress;
        phase.zoomCenter[0] = params.startCenter[0] + (params.endCenter[0] - params.startCenter[0]) * t;
        phase.zoomCenter[1] = params.startCenter[1] + (params.endCenter[1] - params.startCenter[1]) * t;
        phase.zoomFactor = params.startZoom + (params.endZoom - params.startZoom) * t;
      } else if (currentMedia && currentMedia.slideType === "video") {
        phase.zoomCenter[0] = 0.5;
        phase.zoomCenter[1] = 0.5;
        phase.zoomFactor = 1;
      }
      if (phase.crossfadeProgress > 0) {
        const nextMedia = this.images[this.nextImageIndex];
        const nextParams = this.kenBurnsParams[this.nextImageIndex];
        const nextShouldApplyKenBurns = nextMedia && (nextMedia.slideType === "image" || nextMedia.activeAssetKey === "image" || nextMedia.activeAssetKey === "poster" || nextMedia.lowBandwidthLocked || this.lowBw);
        if (nextParams && nextShouldApplyKenBurns) {
          phase.nextZoomCenter = [...nextParams.startCenter];
          phase.nextZoomFactor = nextParams.startZoom;
        } else if (nextMedia && nextMedia.slideType === "video") {
          phase.nextZoomCenter = [0.5, 0.5];
          phase.nextZoomFactor = 1;
        }
      }
      if (this.controls.keepFlutingActive) {
        phase.revealProgress = 0;
        phase.crossfadeProgress = 0;
      }
      if (this.reducedMotionActive) {
        phase.revealProgress = 1;
        phase.crossfadeProgress = 0;
        phase.kenBurnsProgress = 0;
        if (!phase.zoomCenter) {
          phase.zoomCenter = [0.5, 0.5];
        } else {
          phase.zoomCenter[0] = 0.5;
          phase.zoomCenter[1] = 0.5;
        }
        phase.zoomFactor = 1;
        if (!phase.nextZoomCenter) {
          phase.nextZoomCenter = [0.5, 0.5];
        } else {
          phase.nextZoomCenter[0] = 0.5;
          phase.nextZoomCenter[1] = 0.5;
        }
        phase.nextZoomFactor = 1;
      }
      return phase;
    }
    transitionToNextSlide() {
      const currentSlide = this.images[this.currentImageIndex];
      if (currentSlide) {
        this.clearVideoLifecycle(currentSlide);
        this.pauseSlideVideo(currentSlide);
        if (currentSlide.slideType === "video" && currentSlide.currentVideoAsset?.img) {
          const videoEl = currentSlide.currentVideoAsset.img;
          if (this.isVideoElement(videoEl)) {
            videoEl.currentTime = 0;
          }
        }
      }
      this.currentImageIndex = this.nextImageIndex;
      this.nextImageIndex = (this.currentImageIndex + 1) % this.images.length;
      this.slideStartTime = Date.now();
      this.lastCrossfadeProgress = 0;
      this.lastDisplayedTime = -1;
      const preparePromise = this.prepareSlideForDisplay(this.currentImageIndex, { isCurrent: true });
      if (this.images.length > 1) {
        this.resetCrossfadeStateForSlide(this.images[this.nextImageIndex]);
        this.prepareSlideForDisplay(this.nextImageIndex, { prefetch: true });
      }
      preparePromise.then(() => {
        const newCurrentSlide = this.images[this.currentImageIndex];
        if (newCurrentSlide && newCurrentSlide.slideType === "video" && newCurrentSlide.currentVideoAsset?.img) {
          const videoEl = newCurrentSlide.currentVideoAsset.img;
          if (this.isVideoElement(videoEl) && this.isPlaying && videoEl.paused) {
            this.safePlayVideo(videoEl, newCurrentSlide);
          }
        }
      }).catch((error) => {
        this.log("warn", "[SlidePrep] Transition prepare failed", error);
      });
      this.updateStatus();
    }
    render(phase, elapsed) {
      if (this.isLoading || this.images.length === 0 || !this.program) {
        if (this.isLoading) {
          const statusElement = this.scopedQuery(".flute-status");
          if (statusElement && this.isHTMLElement(statusElement)) {
            statusElement.innerHTML = "Loading images...";
            statusElement.style.display = "block";
          }
        }
        return;
      }
      this.tryRevealCanvas();
      const previousCrossfadeProgress = this.lastCrossfadeProgress || 0;
      this.managePrefetchedVideoPlayback(phase, previousCrossfadeProgress);
      this.lastCrossfadeProgress = phase.crossfadeProgress || 0;
      const currentMedia = this.images[this.currentImageIndex];
      if (currentMedia && currentMedia.activeAssetKey === "video" && this.isPlaying) {
        const currentVideo = currentMedia.currentVideoAsset && currentMedia.currentVideoAsset.img;
        if (currentVideo && this.isVideoElement(currentVideo) && (currentVideo.paused || currentVideo.readyState < 2)) {
          this.safePlayVideo(currentVideo, currentMedia);
        }
      }
      const gl = this.gl;
      const canvasWidth = this.canvas.width;
      const canvasHeight = this.canvas.height;
      gl.viewport(0, 0, canvasWidth, canvasHeight);
      gl.clearColor(0, 0, 0, 1);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.useProgram(this.program);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.positionBuffer);
      gl.enableVertexAttribArray(this.positionLocation);
      gl.vertexAttribPointer(this.positionLocation, 2, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.texCoordBuffer);
      gl.enableVertexAttribArray(this.texCoordLocation);
      gl.vertexAttribPointer(this.texCoordLocation, 2, gl.FLOAT, false, 0, 0);
      if (this.resolutionLocation !== -1) gl.uniform2f(this.resolutionLocation, canvasWidth, canvasHeight);
      const currentImage = this.images[this.currentImageIndex];
      const nextImage = this.images[this.nextImageIndex];
      if (this.imageResolutionLocation !== -1 && currentImage && currentImage.img) {
        let imgWidth = 1920;
        let imgHeight = 1080;
        if (this.isVideoElement(currentImage.img)) {
          imgWidth = currentImage.img.videoWidth || currentImage.img.width || 1920;
          imgHeight = currentImage.img.videoHeight || currentImage.img.height || 1080;
        } else if (currentImage.img instanceof HTMLImageElement) {
          imgWidth = currentImage.img.naturalWidth || currentImage.img.width || 1920;
          imgHeight = currentImage.img.naturalHeight || currentImage.img.height || 1080;
        } else {
          imgWidth = currentImage.img.width || 1920;
          imgHeight = currentImage.img.height || 1080;
        }
        gl.uniform2f(this.imageResolutionLocation, imgWidth, imgHeight);
      }
      if (this.nextImageResolutionLocation !== -1 && nextImage && nextImage.img) {
        let nextWidth = 1920;
        let nextHeight = 1080;
        if (this.isVideoElement(nextImage.img)) {
          nextWidth = nextImage.img.videoWidth || nextImage.img.width || 1920;
          nextHeight = nextImage.img.videoHeight || nextImage.img.height || 1080;
        } else if (nextImage.img instanceof HTMLImageElement) {
          nextWidth = nextImage.img.naturalWidth || nextImage.img.width || 1920;
          nextHeight = nextImage.img.naturalHeight || nextImage.img.height || 1080;
        } else {
          nextWidth = nextImage.img.width || 1920;
          nextHeight = nextImage.img.height || 1080;
        }
        gl.uniform2f(this.nextImageResolutionLocation, nextWidth, nextHeight);
      }
      if (this.timeLocation !== -1) gl.uniform1f(this.timeLocation, elapsed * 1e-3);
      const ampValue = this.reducedMotionActive ? 0 : this.controls.amp;
      if (this.ampLocation !== -1) gl.uniform1f(this.ampLocation, ampValue);
      if (this.freqLocation !== -1) gl.uniform1f(this.freqLocation, this.controls.freq);
      const driftSpeed = this.reducedMotionActive || this.prefersReducedMotion ? 0 : this.controls.driftSpeed;
      if (this.driftSpeedLocation !== -1) gl.uniform1f(this.driftSpeedLocation, driftSpeed);
      if (this.chromaticAberrationLocation !== -1) gl.uniform1f(this.chromaticAberrationLocation, this.controls.chromaticAberration);
      if (this.diagonalDirectionLocation !== -1) gl.uniform1f(this.diagonalDirectionLocation, this.controls.reverseDirection ? -1 : 1);
      if (this.fluteAngleLocation !== -1) gl.uniform1f(this.fluteAngleLocation, this.controls.fluteAngle);
      if (this.stainScaleLocation !== -1) gl.uniform1f(this.stainScaleLocation, this.controls.stainScale);
      if (this.stainIntensityLocation !== -1) gl.uniform1f(this.stainIntensityLocation, this.controls.stainIntensity);
      if (this.noiseInfluenceLocation !== -1) gl.uniform1f(this.noiseInfluenceLocation, this.controls.noiseInfluence);
      if (this.colorBleedLocation !== -1) gl.uniform1f(this.colorBleedLocation, this.controls.colorBleed);
      if (this.highlightLocation !== -1) gl.uniform1f(this.highlightLocation, this.controls.highlight);
      if (this.shadowLocation !== -1) gl.uniform1f(this.shadowLocation, this.controls.shadow);
      if (this.highlightFocusLocation !== -1) gl.uniform1f(this.highlightFocusLocation, this.controls.highlightFocus);
      if (this.bevelIntensityLocation !== -1) gl.uniform1f(this.bevelIntensityLocation, this.controls.bevelIntensity);
      if (this.bevelWidthLocation !== -1) gl.uniform1f(this.bevelWidthLocation, this.controls.bevelWidth);
      if (this.featherLocation !== -1) gl.uniform1f(this.featherLocation, this.controls.feather);
      if (this.revealLocation !== -1) {
        const maxRevealValue = 2 + this.controls.feather;
        let revealValue;
        if (this.reducedMotionActive) {
          revealValue = 0;
        } else if (this.controls.keepFluted) {
          revealValue = maxRevealValue;
        } else {
          const clampedReveal = Math.max(0, Math.min(phase.revealProgress, 1));
          revealValue = maxRevealValue * (1 - clampedReveal);
        }
        gl.uniform1f(this.revealLocation, revealValue);
      }
      if (this.zoomCenterLocation !== -1) gl.uniform2f(this.zoomCenterLocation, phase.zoomCenter[0], phase.zoomCenter[1]);
      if (this.zoomFactorLocation !== -1) gl.uniform1f(this.zoomFactorLocation, phase.zoomFactor);
      if (this.crossfadeLocation !== -1) gl.uniform1f(this.crossfadeLocation, phase.crossfadeProgress);
      const nextZoomCenter = phase.nextZoomCenter ? phase.nextZoomCenter : phase.zoomCenter;
      const nextZoomFactor = phase.nextZoomFactor ? phase.nextZoomFactor : phase.zoomFactor;
      if (this.nextZoomCenterLocation !== -1) gl.uniform2f(this.nextZoomCenterLocation, nextZoomCenter[0], nextZoomCenter[1]);
      if (this.nextZoomFactorLocation !== -1) gl.uniform1f(this.nextZoomFactorLocation, nextZoomFactor);
      if (this.gradientRadiusLocation !== -1) gl.uniform1f(this.gradientRadiusLocation, Math.max(this.controls.gradientSize, 0));
      if (this.gradientOpacityLocation !== -1) {
        const boundedOpacity = Math.min(Math.max(this.controls.gradientOpacity, 0), 1);
        gl.uniform1f(this.gradientOpacityLocation, boundedOpacity);
      }
      if (this.gradientColorLocation !== -1 && Array.isArray(this.gradientColorVec) && this.gradientColorVec.length === 3) {
        gl.uniform3f(
          this.gradientColorLocation,
          this.gradientColorVec[0],
          this.gradientColorVec[1],
          this.gradientColorVec[2]
        );
      }
      if (this.gradientScaleLocation !== -1) {
        const scaleX = Math.max(this.controls.gradientScaleX, 1e-4);
        const scaleY = Math.max(this.controls.gradientScaleY, 1e-4);
        gl.uniform2f(this.gradientScaleLocation, scaleX, scaleY);
      }
      if (this.gradientEnabledLocation !== -1) {
        gl.uniform1f(this.gradientEnabledLocation, this.controls.gradientEnabled ? 1 : 0);
      }
      if (this.overlayOpacityLocation !== -1) {
        const boundedOverlayOpacity = Math.min(Math.max(this.controls.overlayOpacity, 0), 1);
        gl.uniform1f(this.overlayOpacityLocation, boundedOverlayOpacity);
      }
      if (this.overlayColorLocation !== -1 && Array.isArray(this.overlayColorVec) && this.overlayColorVec.length === 3) {
        gl.uniform3f(
          this.overlayColorLocation,
          this.overlayColorVec[0],
          this.overlayColorVec[1],
          this.overlayColorVec[2]
        );
      }
      if (this.overlayBlendModeLocation) {
        gl.uniform1f(this.overlayBlendModeLocation, this.overlayBlendModeValue);
      }
      if (this.flutingEnabledLocation) {
        gl.uniform1f(this.flutingEnabledLocation, this.flutingEnabled ? 1 : 0);
      }
      gl.activeTexture(gl.TEXTURE0);
      if (this.isMobileSafari) {
        this.log("log", "Binding texture for image:", this.currentImageIndex, "Asset:", currentImage.activeAssetKey);
      }
      if (currentImage.activeAssetKey === "video") {
        const currentVideo = currentImage.currentVideoAsset && currentImage.currentVideoAsset.img;
        if (currentVideo && this.isVideoElement(currentVideo) && currentVideo.paused && this.isPlaying) {
          this.safePlayVideo(currentVideo, currentImage);
        }
        gl.bindTexture(gl.TEXTURE_2D, currentImage.texture);
        try {
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, currentVideo || currentImage.img);
        } catch (error2) {
          console.warn("Failed to update video texture:", error2);
        }
      } else {
        gl.bindTexture(gl.TEXTURE_2D, currentImage.texture);
      }
      if (this.imageLocation !== -1) gl.uniform1i(this.imageLocation, 0);
      if (this.nextImageLocation !== -1) {
        gl.activeTexture(gl.TEXTURE1);
        const nextImage2 = this.images[this.nextImageIndex];
        if (nextImage2) {
          if (nextImage2.activeAssetKey === "video") {
            const nextVideo = nextImage2.currentVideoAsset && nextImage2.currentVideoAsset.img;
            const shouldPlayNextVideo = phase.crossfadeProgress > 0 && this.isPlaying;
            if (nextVideo && this.isVideoElement(nextVideo) && shouldPlayNextVideo && nextVideo.paused) {
              this.safePlayVideo(nextVideo, nextImage2);
            }
            gl.bindTexture(gl.TEXTURE_2D, nextImage2.texture);
            try {
              gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, nextVideo || nextImage2.img);
            } catch (error2) {
              console.warn("Failed to update next video texture:", error2);
            }
          } else {
            gl.bindTexture(gl.TEXTURE_2D, nextImage2.texture);
          }
          gl.uniform1i(this.nextImageLocation, 1);
        }
      }
      gl.drawArrays(gl.TRIANGLES, 0, 6);
      const error = gl.getError();
      if (error !== gl.NO_ERROR) {
        console.error("WebGL error:", error);
      }
    }
  };
  // Constants
  __publicField(_FlutedGlassSlideshow, "MOBILE_BREAKPOINT", 768);
  __publicField(_FlutedGlassSlideshow, "DEFAULT_CANVAS_WIDTH", 1920);
  __publicField(_FlutedGlassSlideshow, "DEFAULT_CANVAS_HEIGHT", 1080);
  __publicField(_FlutedGlassSlideshow, "SAFARI_MAX_DIMENSION", 1024);
  __publicField(_FlutedGlassSlideshow, "PROGRESS_FADE_OUT_START", 0.92);
  __publicField(_FlutedGlassSlideshow, "PROGRESS_FADE_OUT_END", 0.97);
  __publicField(_FlutedGlassSlideshow, "PROGRESS_FADE_IN_START", 0.05);
  __publicField(_FlutedGlassSlideshow, "PROGRESS_FADE_IN_END", 0.15);
  __publicField(_FlutedGlassSlideshow, "POSTER_ACTIVATION_DELAY_MS", 200);
  __publicField(_FlutedGlassSlideshow, "VIDEO_FAILSAFE_TIMEOUT_MS", 3e3);
  __publicField(_FlutedGlassSlideshow, "STATUS_MESSAGE_TIMEOUT", 3e3);
  __publicField(_FlutedGlassSlideshow, "DEFAULT_FLUTED_DURATION_MS", 750);
  __publicField(_FlutedGlassSlideshow, "DEFAULT_REVEAL_DURATION_MS", 2700);
  __publicField(_FlutedGlassSlideshow, "DEFAULT_CLEAR_DURATION_MS", 2250);
  __publicField(_FlutedGlassSlideshow, "DEFAULT_CROSSFADE_DURATION_MS", 1500);
  __publicField(_FlutedGlassSlideshow, "DEFAULT_SLIDE_DURATION_SECONDS", (_FlutedGlassSlideshow.DEFAULT_FLUTED_DURATION_MS + _FlutedGlassSlideshow.DEFAULT_REVEAL_DURATION_MS + _FlutedGlassSlideshow.DEFAULT_CLEAR_DURATION_MS + _FlutedGlassSlideshow.DEFAULT_CROSSFADE_DURATION_MS) / 1e3);
  __publicField(_FlutedGlassSlideshow, "MIN_SLIDE_DURATION_SECONDS", 2);
  __publicField(_FlutedGlassSlideshow, "MAX_SLIDE_DURATION_SECONDS", 30);
  __publicField(_FlutedGlassSlideshow, "SLIDE_DURATION_STEP_SECONDS", 0.5);
  __publicField(_FlutedGlassSlideshow, "DEFAULT_DESKTOP_FREQ", 82.8);
  __publicField(_FlutedGlassSlideshow, "DEFAULT_MOBILE_FREQ", 64.8);
  __publicField(_FlutedGlassSlideshow, "DEFAULT_GRADIENT_COLOR_HEX", "#2A2B2F");
  __publicField(_FlutedGlassSlideshow, "DEFAULT_DESKTOP_GRADIENT_SIZE", 0.85);
  __publicField(_FlutedGlassSlideshow, "DEFAULT_MOBILE_GRADIENT_SIZE", 0.95);
  __publicField(_FlutedGlassSlideshow, "DEFAULT_DESKTOP_GRADIENT_OPACITY", 0.7);
  __publicField(_FlutedGlassSlideshow, "DEFAULT_MOBILE_GRADIENT_OPACITY", 0.7);
  __publicField(_FlutedGlassSlideshow, "DEFAULT_DESKTOP_GRADIENT_SCALE_X", 3.05);
  __publicField(_FlutedGlassSlideshow, "DEFAULT_DESKTOP_GRADIENT_SCALE_Y", 0.91);
  __publicField(_FlutedGlassSlideshow, "DEFAULT_MOBILE_GRADIENT_SCALE_X", 2.4);
  __publicField(_FlutedGlassSlideshow, "DEFAULT_MOBILE_GRADIENT_SCALE_Y", 1.36);
  __publicField(_FlutedGlassSlideshow, "DEFAULT_FEATHER", 0.63);
  __publicField(_FlutedGlassSlideshow, "DEFAULT_OVERLAY_COLOR_HEX", "#000000");
  __publicField(_FlutedGlassSlideshow, "DEFAULT_OVERLAY_OPACITY", 0.12);
  __publicField(_FlutedGlassSlideshow, "DEFAULT_OVERLAY_BLEND_MODE", "multiply");
  var FlutedGlassSlideshow = _FlutedGlassSlideshow;
  var main_default = FlutedGlassSlideshow;
  return __toCommonJS(main_exports);
})();
/*! Bundled license information:

lil-gui/dist/lil-gui.esm.js:
  (**
   * lil-gui
   * https://lil-gui.georgealways.com
   * @version 0.20.0
   * @author George Michael Brower
   * @license MIT
   *)
*/

// Expose default export as global
var main = __main_temp.default || __main_temp;

// Ensure vendor globals are available when modules execute
var gsap = window.gsap;
var ScrollTrigger = window.ScrollTrigger?.ScrollTrigger || window.ScrollTrigger;
var Draggable = window.Draggable?.Draggable || window.Draggable;
var lottie = window.lottie;

// Register with Lucid Framework if available
if (typeof window !== 'undefined' && window.Lucid && window.Lucid.registerModule) {
    window.Lucid.registerModule('main', main);
}

// Auto-initialize if data-module attribute matches
if (typeof document !== 'undefined') {
    function initModule() {
        // Check if CSS file exists and load it
        const cssFile = 'main.bundle.css';

        // Check for dev_url parameter in the URL
        const urlParams = new URLSearchParams(window.location.search);
        const devUrl = urlParams.get('dev_url');

        let baseUrl;
        if (window.lucidModuleBaseUrl) {
            baseUrl = window.lucidModuleBaseUrl;
        } else if (devUrl) {
            if (!devUrl.endsWith('/modules/') && !devUrl.endsWith('/modules')) {
                baseUrl = devUrl + (devUrl.endsWith('/') ? 'modules/' : '/modules/');
            } else {
                baseUrl = devUrl.endsWith('/') ? devUrl : devUrl + '/';
            }
        } else if (window.location.hostname === 'localhost') {
            baseUrl = 'http://localhost:3000/modules/';
        } else {
            baseUrl = '/lucid/modules-compiled/';
        }

        const cssUrl = baseUrl + cssFile;

        // Only try to load CSS if we haven't loaded it before
        if (!document.querySelector(`link[data-module-style="main"]`)) {
            const link = document.createElement('link');
            link.rel = 'stylesheet';
            link.href = cssUrl;
            link.setAttribute('data-module-style', 'main');
            link.onerror = function() { this.remove(); };
            document.head.appendChild(link);
        }

        // Find and initialize elements
        const elements = document.querySelectorAll('[data-module]');
        elements.forEach(element => {
            const moduleNames = element.getAttribute('data-module').split(' ');
            if (moduleNames.some(name => name === 'main' || name.toLowerCase() === 'main')) {
                if (typeof main !== 'undefined' && !element.hasAttribute('data-module-initialized')) {
                    const options = {};
                    Array.from(element.attributes).forEach(attr => {
                        if (attr.name.startsWith('data-options-')) {
                            const optionName = attr.name.replace('data-options-', '');
                            options[optionName] = attr.value;
                        }
                    });
                    new main(element, options);
                    element.setAttribute('data-module-initialized', 'true');
                }
            }
        });
    }

    // Wait for both DOM ready AND vendor dependencies before initializing
    function waitForVendorsAndInit() {
        if (typeof window !== 'undefined' && window.__LucidVendorReady === true) {
            initModule();
        } else {
            window.addEventListener('lucid:vendors-ready', function onVendorsReady() {
                window.removeEventListener('lucid:vendors-ready', onVendorsReady);
                initModule();
            }, { once: true });
        }
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', waitForVendorsAndInit);
    } else {
        waitForVendorsAndInit();
    }
}
