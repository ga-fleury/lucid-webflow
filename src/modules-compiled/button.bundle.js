/* DEV MODE - button - Not minified */
"use strict";
var __button_temp = (() => {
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

  // src/modules/button.ts
  var button_exports = {};
  __export(button_exports, {
    default: () => Button
  });

  // lucid-vendor-shim:gsap
  var gsapInstance = window.gsap;
  var gsap_default = gsapInstance;

  // src/modules/LucidModule.ts
  var LucidModule = class {
    constructor(element, options = {}) {
      __publicField(this, "element");
      __publicField(this, "options");
      __publicField(this, "refs", {});
      __publicField(this, "eventSubscriptions", []);
      __publicField(this, "resizeObserver", null);
      __publicField(this, "observedElements", /* @__PURE__ */ new Map());
      __publicField(this, "initializationAttempts", 0);
      __publicField(this, "maxInitAttempts", 10);
      __publicField(this, "initRetryDelay", 100);
      this.element = element;
      const collectedOptions = this.collectOptions();
      const mergedOptions = { ...collectedOptions, ...options };
      this.options = this.processOptions(mergedOptions);
      this.collectRefs();
      this.tryInitialize();
    }
    /**
     * Define required refs for this module
     * Override this in child classes to specify which refs are needed
     * @returns Array of ref requirements
     */
    get requiredRefs() {
      return [];
    }
    /**
     * Define expected options for this module
     * Override this in child classes to specify which options are supported
     * @returns Array of option definitions
     */
    get optionDefinitions() {
      return [];
    }
    /**
     * Collects all data-options-* attributes and converts them to an options object
     * Converts kebab-case to camelCase and parses values to appropriate types
     */
    collectOptions() {
      const options = {};
      const attributes = this.element.attributes;
      for (let i = 0; i < attributes.length; i++) {
        const attr = attributes[i];
        if (attr.name.startsWith("data-options-")) {
          const optionName = attr.name.substring("data-options-".length);
          const camelCaseKey = this.kebabToCamel(optionName);
          options[camelCaseKey] = this.parseAttributeValue(attr.value);
        }
      }
      const legacyOptions = this.element.getAttribute("data-options");
      if (legacyOptions) {
        try {
          const parsed = JSON.parse(legacyOptions);
          return { ...parsed, ...options };
        } catch (e) {
          console.warn(`[${this.constructor.name}] Failed to parse data-options JSON:`, e);
        }
      }
      return options;
    }
    /**
     * Parses attribute values to appropriate types
     * Handles booleans, numbers, and JSON
     */
    parseAttributeValue(value) {
      if (value === "") return true;
      if (value === "true") return true;
      if (value === "false") return false;
      if (value === "null") return null;
      if (value === "undefined") return void 0;
      if (/^-?\d+(\.\d+)?$/.test(value)) {
        const num = parseFloat(value);
        if (!isNaN(num)) return num;
      }
      if (value.startsWith("{") && value.endsWith("}") || value.startsWith("[") && value.endsWith("]")) {
        try {
          return JSON.parse(value);
        } catch {
        }
      }
      return value;
    }
    /**
     * Processes options: validates types, applies defaults, and checks requirements
     */
    processOptions(options) {
      const processedOptions = { ...options };
      const definitions = this.optionDefinitions;
      if (definitions.length === 0) {
        return processedOptions;
      }
      const warnings = [];
      const errors = [];
      for (const def of definitions) {
        const value = processedOptions[def.name];
        if (def.required && (value === void 0 || value === null)) {
          errors.push(`Required option "${def.name}" is missing`);
          continue;
        }
        if ((value === void 0 || value === null) && def.default !== void 0) {
          processedOptions[def.name] = def.default;
          continue;
        }
        if (value === void 0 || value === null) {
          continue;
        }
        const actualType = this.getValueType(value);
        if (actualType !== def.type) {
          warnings.push(
            `Option "${def.name}" expected type "${def.type}" but got "${actualType}"`
          );
          const coerced = this.coerceType(value, def.type);
          if (coerced !== void 0) {
            processedOptions[def.name] = coerced;
            warnings.push(`Coerced "${def.name}" to ${def.type}`);
          }
        }
        if (def.validate) {
          const finalValue = processedOptions[def.name];
          if (!def.validate(finalValue)) {
            errors.push(
              `Option "${def.name}" failed validation${def.description ? ": " + def.description : ""}`
            );
          }
        }
      }
      if (warnings.length > 0 && typeof window !== "undefined" && window.Lucid?.debug) {
        warnings.forEach((warning) => {
          console.warn(`[${this.constructor.name}] ${warning}`);
        });
      }
      if (errors.length > 0) {
        errors.forEach((error) => {
          console.error(`[${this.constructor.name}] ${error}`);
        });
      }
      if (typeof window !== "undefined" && window.DEBUG_MODULES) {
        console.log(
          `[${this.constructor.name}] Available options:`,
          definitions.map((d) => ({
            name: d.name,
            type: d.type,
            default: d.default,
            required: d.required,
            description: d.description
          }))
        );
      }
      return processedOptions;
    }
    /**
     * Determines the type of a value
     */
    getValueType(value) {
      if (typeof value === "boolean") return "boolean";
      if (typeof value === "number") return "number";
      if (typeof value === "string") return "string";
      if (Array.isArray(value)) return "array";
      if (typeof value === "object" && value !== null) return "object";
      return "unknown";
    }
    /**
     * Attempts to coerce a value to the expected type
     */
    coerceType(value, expectedType) {
      switch (expectedType) {
        case "boolean":
          if (typeof value === "string") {
            return value === "true" || value === "1";
          }
          return !!value;
        case "number":
          const num = Number(value);
          return isNaN(num) ? void 0 : num;
        case "string":
          return String(value);
        case "array":
          if (typeof value === "string") {
            try {
              const parsed = JSON.parse(value);
              return Array.isArray(parsed) ? parsed : void 0;
            } catch {
              return void 0;
            }
          }
          return void 0;
        case "object":
          if (typeof value === "string") {
            try {
              const parsed = JSON.parse(value);
              return typeof parsed === "object" ? parsed : void 0;
            } catch {
              return void 0;
            }
          }
          return void 0;
        default:
          return void 0;
      }
    }
    /**
     * Collects all data-ref elements and maps them to the refs object
     * Converts kebab-case to camelCase for easier access
     * Handles both single and multiple elements with the same ref name
     */
    collectRefs() {
      const refElements = this.element.querySelectorAll("[data-ref]");
      const refGroups = {};
      refElements.forEach((element) => {
        const refValue = element.getAttribute("data-ref");
        if (refValue) {
          const camelCaseKey = this.kebabToCamel(refValue);
          if (!refGroups[camelCaseKey]) {
            refGroups[camelCaseKey] = [];
          }
          refGroups[camelCaseKey].push(element);
        }
      });
      Object.entries(refGroups).forEach(([key, elements]) => {
        if (elements.length === 1) {
          this.refs[key] = elements[0];
        } else if (elements.length > 1) {
          this.refs[key] = elements;
        } else {
          this.refs[key] = null;
        }
      });
    }
    /**
     * Converts kebab-case to camelCase
     * @param str - String in kebab-case
     * @returns String in camelCase
     */
    kebabToCamel(str) {
      return str.replace(/-([a-z])/g, (g) => g[1].toUpperCase());
    }
    /**
     * Helper method to get a single ref element with type casting
     * @param refName - The data-ref value (can be kebab-case or camelCase)
     * @returns The element or null
     */
    getRef(refName) {
      const camelKey = this.kebabToCamel(refName);
      const ref = this.refs[camelKey];
      if (Array.isArray(ref)) {
        console.warn(`[${this.constructor.name}] Multiple elements found for ref "${refName}", returning first`);
        return ref[0];
      }
      return ref;
    }
    /**
     * Helper method to get multiple ref elements with type casting
     * @param refName - The data-ref value (can be kebab-case or camelCase)
     * @returns Array of elements
     */
    getRefs(refName) {
      const camelKey = this.kebabToCamel(refName);
      const ref = this.refs[camelKey];
      if (!ref) return [];
      return Array.isArray(ref) ? ref : [ref];
    }
    /**
     * Refreshes the refs collection (useful after DOM changes)
     */
    refreshRefs() {
      this.refs = {};
      this.collectRefs();
    }
    /**
     * Validates that all required refs are present
     * @returns Object with validation result and missing refs
     */
    validateRefs() {
      const missing = [];
      const warnings = [];
      for (const requirement of this.requiredRefs) {
        const camelKey = this.kebabToCamel(requirement.name);
        const ref = this.refs[camelKey];
        const isRequired = requirement.required !== false;
        if (!ref) {
          if (isRequired) {
            missing.push(requirement.name);
          } else {
            warnings.push(`Optional ref "${requirement.name}" not found`);
          }
        } else if (requirement.multiple) {
          if (!Array.isArray(ref)) {
            warnings.push(`Expected multiple elements for ref "${requirement.name}", found single element`);
          }
        } else if (!requirement.multiple && Array.isArray(ref)) {
          warnings.push(`Expected single element for ref "${requirement.name}", found ${ref.length} elements`);
        }
      }
      if (warnings.length > 0) {
        warnings.forEach((warning) => {
          console.warn(`[${this.constructor.name}] ${warning}`);
        });
      }
      return {
        valid: missing.length === 0,
        missing,
        warnings
      };
    }
    /**
     * Helper to get typed refs with validation
     * Returns an object with all required refs properly typed
     */
    getValidatedRefs() {
      const validation = this.validateRefs();
      if (!validation.valid) {
        console.error(
          `[${this.constructor.name}] Missing required refs:`,
          validation.missing.join(", ")
        );
        console.info(
          `[${this.constructor.name}] Available refs:`,
          Object.keys(this.refs).join(", ")
        );
        return null;
      }
      const typedRefs = {};
      for (const requirement of this.requiredRefs) {
        const camelKey = this.kebabToCamel(requirement.name);
        typedRefs[camelKey] = this.refs[camelKey];
      }
      return typedRefs;
    }
    tryInitialize() {
      if (typeof window !== "undefined" && window.Lucid) {
        const validation = this.validateRefs();
        if (!validation.valid) {
          console.error(
            `[${this.constructor.name}] Missing required refs:`,
            validation.missing.join(", ")
          );
          console.info(
            `[${this.constructor.name}] Available refs in element:`,
            Object.keys(this.refs).join(", ") || "none"
          );
          console.warn(
            `[${this.constructor.name}] Self-destructing due to missing required refs...`
          );
          this.selfDestruct();
          return;
        }
        this.init();
      } else {
        this.initializationAttempts++;
        if (this.initializationAttempts >= this.maxInitAttempts) {
          console.warn(`[${this.constructor.name}] Lucid Framework not found after ${this.maxInitAttempts} attempts. Self-destructing...`);
          this.selfDestruct();
          return;
        }
        console.log(`[${this.constructor.name}] Waiting for Lucid Framework... (attempt ${this.initializationAttempts}/${this.maxInitAttempts})`);
        setTimeout(() => this.tryInitialize(), this.initRetryDelay);
      }
    }
    init() {
      console.log(`[${this.constructor.name}] Base initialization complete. Override this method in your module.`);
    }
    log(...args) {
      if (typeof window !== "undefined" && window.Lucid?.log) {
        window.Lucid.log(`[${this.constructor.name}]`, ...args);
      }
    }
    subscribe(event, callback) {
      if (typeof callback !== "function") {
        console.error(`[${this.constructor.name}] Invalid callback for event "${event}" - expected function, got ${typeof callback}`);
        return;
      }
      if (typeof window !== "undefined" && window.Lucid?.bus) {
        window.Lucid.bus.subscribe(event, callback);
        this.eventSubscriptions.push({ event, callback });
      } else {
        console.warn(`[${this.constructor.name}] Cannot subscribe to event "${event}" - Lucid Framework not available`);
      }
    }
    publish(event, data = {}) {
      if (typeof window !== "undefined" && window.Lucid?.bus) {
        window.Lucid.bus.publish(event, data);
      } else {
        console.warn(`[${this.constructor.name}] Cannot publish event "${event}" - Lucid Framework not available`);
      }
    }
    /**
     * Observe an element for size changes using ResizeObserver
     * @param element - Element to observe
     * @param callback - Callback function when size changes
     * @param options - Optional ResizeObserver options
     */
    observeResize(element, callback, options) {
      if (typeof ResizeObserver === "undefined") {
        console.warn(`[${this.constructor.name}] ResizeObserver not supported in this browser`);
        return;
      }
      if (!this.resizeObserver) {
        this.resizeObserver = new ResizeObserver((entries) => {
          entries.forEach((entry) => {
            const callback2 = this.observedElements.get(entry.target);
            if (callback2) {
              try {
                callback2(entry);
              } catch (error) {
                console.error(`[${this.constructor.name}] Error in ResizeObserver callback:`, error);
              }
            }
          });
        });
      }
      this.observedElements.set(element, callback);
      this.resizeObserver.observe(element, options);
    }
    /**
     * Stop observing an element for size changes
     * @param element - Element to stop observing
     */
    unobserveResize(element) {
      if (this.resizeObserver && this.observedElements.has(element)) {
        this.resizeObserver.unobserve(element);
        this.observedElements.delete(element);
      }
    }
    /**
     * Stop observing all elements for size changes
     */
    unobserveAllResize() {
      if (this.resizeObserver) {
        this.resizeObserver.disconnect();
        this.observedElements.clear();
      }
    }
    selfDestruct() {
      console.warn(`[${this.constructor.name}] Self-destructing module...`);
      this.eventSubscriptions.forEach(({ event, callback }) => {
        if (typeof window !== "undefined" && window.Lucid?.bus) {
          window.Lucid.bus.unsubscribe(event, callback);
        }
      });
      this.eventSubscriptions = [];
      this.unobserveAllResize();
      if (this.resizeObserver) {
        this.resizeObserver.disconnect();
        this.resizeObserver = null;
      }
      if (this.element && this.element.parentNode) {
        this.element.remove();
      }
    }
    destroy() {
      this.eventSubscriptions.forEach(({ event, callback }) => {
        if (typeof window !== "undefined" && window.Lucid?.bus) {
          window.Lucid.bus.unsubscribe(event, callback);
        }
      });
      this.eventSubscriptions = [];
      this.unobserveAllResize();
      if (this.resizeObserver) {
        this.resizeObserver.disconnect();
        this.resizeObserver = null;
      }
      console.log(`[${this.constructor.name}] Module destroyed`);
    }
  };

  // src/modules/button.ts
  var Button = class extends LucidModule {
    constructor(element, options) {
      super(element, options);
    }
    /**
     * Initializes the module by finding elements and binding events.
     */
    init() {
      const text = this.element.textContent;
      this.element.style.display = "flex";
      this.element.style.flexDirection = "column";
      this.element.style.alignItems = "center";
      const parent = document.createElement("div");
      parent.style.display = "block";
      parent.style.position = "relative";
      parent.style.overflow = "hidden";
      this.element.textContent = "";
      this.element.appendChild(parent);
      const firstItem = document.createElement("div");
      firstItem.style.display = "block";
      firstItem.textContent = text;
      const secondItem = document.createElement("div");
      secondItem.style.display = "block";
      secondItem.style.position = "absolute";
      secondItem.style.top = "100%";
      secondItem.style.left = "0";
      secondItem.style.width = "max-content";
      secondItem.textContent = text;
      parent.appendChild(firstItem);
      parent.appendChild(secondItem);
      const tl = gsap_default.timeline({ paused: true, defaults: { duration: 0.6, ease: "power3.out" } });
      tl.fromTo(firstItem, { yPercent: 0 }, { yPercent: -100 });
      tl.fromTo(secondItem, { yPercent: 0 }, { yPercent: -100 }, "<");
      this.element.addEventListener("mouseenter", () => tl.restart());
    }
  };
  return __toCommonJS(button_exports);
})();

// Expose default export as global
var button = __button_temp.default || __button_temp;

// Ensure vendor globals are available when modules execute
var gsap = window.gsap;
var ScrollTrigger = window.ScrollTrigger?.ScrollTrigger || window.ScrollTrigger;
var Draggable = window.Draggable?.Draggable || window.Draggable;
var lottie = window.lottie;

// Register with Lucid Framework if available
if (typeof window !== 'undefined' && window.Lucid && window.Lucid.registerModule) {
    window.Lucid.registerModule('button', button);
    console.log('[Lucid] Module registered: button');
}

// Auto-initialize if data-module attribute matches
if (typeof document !== 'undefined') {
    function initModule() {
        // Check if CSS file exists and load it
        const cssFile = 'button.bundle.css';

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
        if (!document.querySelector(`link[data-module-style="button"]`)) {
            const link = document.createElement('link');
            link.rel = 'stylesheet';
            link.href = cssUrl;
            link.setAttribute('data-module-style', 'button');
            link.onerror = function() { this.remove(); };
            document.head.appendChild(link);
        }

        // Find and initialize elements
        const elements = document.querySelectorAll('[data-module]');
        elements.forEach(element => {
            const moduleNames = element.getAttribute('data-module').split(' ');
            if (moduleNames.some(name => name === 'button' || name.toLowerCase() === 'button')) {
                if (typeof button !== 'undefined' && !element.hasAttribute('data-module-initialized')) {
                    const options = {};
                    Array.from(element.attributes).forEach(attr => {
                        if (attr.name.startsWith('data-options-')) {
                            const optionName = attr.name.replace('data-options-', '');
                            options[optionName] = attr.value;
                        }
                    });
                    new button(element, options);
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
