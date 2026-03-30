// Type definitions for ref requirements
export interface RefRequirement {
    name: string;           // The data-ref name (can be kebab-case)
    required?: boolean;     // Whether this ref is required (default: true)
    multiple?: boolean;     // Whether to expect multiple elements (default: false)
    type?: string;         // Optional type hint for documentation (e.g., 'button', 'container')
}

// Type definitions for option requirements
export interface OptionDefinition {
    name: string;           // The option name (camelCase)
    type: 'boolean' | 'number' | 'string' | 'array' | 'object';  // Expected type
    default?: any;          // Default value if not provided
    required?: boolean;     // Whether this option is required (default: false)
    validate?: (value: any) => boolean;  // Optional validation function
    description?: string;   // Documentation for the option
}

export default class LucidModule {
    protected element: HTMLElement;
    protected options: Record<string, any>;
    protected refs: Record<string, Element | Element[] | null> = {};
    protected eventSubscriptions: Array<{ event: string; callback: Function }> = [];
    private resizeObserver: ResizeObserver | null = null;
    private observedElements: Map<Element, (entry: ResizeObserverEntry) => void> = new Map();
    private initializationAttempts = 0;
    private maxInitAttempts = 10;
    private initRetryDelay = 100;

    /**
     * Define required refs for this module
     * Override this in child classes to specify which refs are needed
     * @returns Array of ref requirements
     */
    protected get requiredRefs(): RefRequirement[] {
        return [];
    }

    /**
     * Define expected options for this module
     * Override this in child classes to specify which options are supported
     * @returns Array of option definitions
     */
    protected get optionDefinitions(): OptionDefinition[] {
        return [];
    }

    constructor(element: HTMLElement, options: Record<string, any> = {}) {
        this.element = element;
        // Collect options from data attributes
        const collectedOptions = this.collectOptions();
        // Merge with passed options (passed options take precedence)
        const mergedOptions = { ...collectedOptions, ...options };
        // Validate and apply defaults
        this.options = this.processOptions(mergedOptions);
        this.collectRefs();
        this.tryInitialize();
    }

    /**
     * Collects all data-options-* attributes and converts them to an options object
     * Converts kebab-case to camelCase and parses values to appropriate types
     */
    private collectOptions(): Record<string, any> {
        const options: Record<string, any> = {};
        const attributes = this.element.attributes;

        for (let i = 0; i < attributes.length; i++) {
            const attr = attributes[i];
            // Check if attribute starts with "data-options-"
            if (attr.name.startsWith('data-options-')) {
                // Extract the option name after "data-options-"
                const optionName = attr.name.substring('data-options-'.length);
                // Convert kebab-case to camelCase
                const camelCaseKey = this.kebabToCamel(optionName);
                // Parse the value
                options[camelCaseKey] = this.parseAttributeValue(attr.value);
            }
        }

        // Also check for legacy data-options attribute (JSON format)
        const legacyOptions = this.element.getAttribute('data-options');
        if (legacyOptions) {
            try {
                const parsed = JSON.parse(legacyOptions);
                // Merge legacy options (individual attributes take precedence)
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
    private parseAttributeValue(value: string): any {
        // Empty string returns true (for boolean flags)
        if (value === '') return true;

        // Boolean values
        if (value === 'true') return true;
        if (value === 'false') return false;

        // Null/undefined
        if (value === 'null') return null;
        if (value === 'undefined') return undefined;

        // Numbers
        if (/^-?\d+(\.\d+)?$/.test(value)) {
            const num = parseFloat(value);
            if (!isNaN(num)) return num;
        }

        // Try parsing as JSON (for arrays/objects)
        if ((value.startsWith('{') && value.endsWith('}')) ||
            (value.startsWith('[') && value.endsWith(']'))) {
            try {
                return JSON.parse(value);
            } catch {
                // If JSON parsing fails, return as string
            }
        }

        // Default to string
        return value;
    }

    /**
     * Processes options: validates types, applies defaults, and checks requirements
     */
    private processOptions(options: Record<string, any>): Record<string, any> {
        const processedOptions: Record<string, any> = { ...options };
        const definitions = this.optionDefinitions;

        if (definitions.length === 0) {
            // No definitions provided, return options as-is
            return processedOptions;
        }

        const warnings: string[] = [];
        const errors: string[] = [];

        // Process each defined option
        for (const def of definitions) {
            const value = processedOptions[def.name];

            // Check if required option is missing
            if (def.required && (value === undefined || value === null)) {
                errors.push(`Required option "${def.name}" is missing`);
                continue;
            }

            // Apply default if value is not provided
            if ((value === undefined || value === null) && def.default !== undefined) {
                processedOptions[def.name] = def.default;
                continue;
            }

            // Skip validation if value is not provided and not required
            if (value === undefined || value === null) {
                continue;
            }

            // Type validation
            const actualType = this.getValueType(value);
            if (actualType !== def.type) {
                warnings.push(
                    `Option "${def.name}" expected type "${def.type}" but got "${actualType}"`
                );
                // Try to coerce the type
                const coerced = this.coerceType(value, def.type);
                if (coerced !== undefined) {
                    processedOptions[def.name] = coerced;
                    warnings.push(`Coerced "${def.name}" to ${def.type}`);
                }
            }

            // Custom validation
            if (def.validate) {
                const finalValue = processedOptions[def.name];
                if (!def.validate(finalValue)) {
                    errors.push(
                        `Option "${def.name}" failed validation${def.description ? ': ' + def.description : ''}`
                    );
                }
            }
        }

        // Log warnings (only in debug mode - these are informational)
        if (warnings.length > 0 && typeof window !== 'undefined' && window.Lucid?.debug) {
            warnings.forEach(warning => {
                console.warn(`[${this.constructor.name}] ${warning}`);
            });
        }

        // Log errors (always show - these are critical)
        if (errors.length > 0) {
            errors.forEach(error => {
                console.error(`[${this.constructor.name}] ${error}`);
            });
        }

        // Add documentation of available options to console in development
        if (typeof window !== 'undefined' && (window as any).DEBUG_MODULES) {
            console.log(`[${this.constructor.name}] Available options:`,
                definitions.map(d => ({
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
    private getValueType(value: any): string {
        if (typeof value === 'boolean') return 'boolean';
        if (typeof value === 'number') return 'number';
        if (typeof value === 'string') return 'string';
        if (Array.isArray(value)) return 'array';
        if (typeof value === 'object' && value !== null) return 'object';
        return 'unknown';
    }

    /**
     * Attempts to coerce a value to the expected type
     */
    private coerceType(value: any, expectedType: string): any {
        switch (expectedType) {
            case 'boolean':
                if (typeof value === 'string') {
                    return value === 'true' || value === '1';
                }
                return !!value;

            case 'number':
                const num = Number(value);
                return isNaN(num) ? undefined : num;

            case 'string':
                return String(value);

            case 'array':
                if (typeof value === 'string') {
                    try {
                        const parsed = JSON.parse(value);
                        return Array.isArray(parsed) ? parsed : undefined;
                    } catch {
                        return undefined;
                    }
                }
                return undefined;

            case 'object':
                if (typeof value === 'string') {
                    try {
                        const parsed = JSON.parse(value);
                        return typeof parsed === 'object' ? parsed : undefined;
                    } catch {
                        return undefined;
                    }
                }
                return undefined;

            default:
                return undefined;
        }
    }

    /**
     * Collects all data-ref elements and maps them to the refs object
     * Converts kebab-case to camelCase for easier access
     * Handles both single and multiple elements with the same ref name
     */
    private collectRefs(): void {
        const refElements = this.element.querySelectorAll('[data-ref]');

        // Group elements by their data-ref value
        const refGroups: Record<string, Element[]> = {};

        refElements.forEach(element => {
            const refValue = element.getAttribute('data-ref');
            if (refValue) {
                // Convert kebab-case to camelCase
                const camelCaseKey = this.kebabToCamel(refValue);

                if (!refGroups[camelCaseKey]) {
                    refGroups[camelCaseKey] = [];
                }
                refGroups[camelCaseKey].push(element);
            }
        });

        // Populate refs object with single elements or arrays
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
    private kebabToCamel(str: string): string {
        return str.replace(/-([a-z])/g, (g) => g[1].toUpperCase());
    }

    /**
     * Helper method to get a single ref element with type casting
     * @param refName - The data-ref value (can be kebab-case or camelCase)
     * @returns The element or null
     */
    protected getRef<T extends Element = HTMLElement>(refName: string): T | null {
        const camelKey = this.kebabToCamel(refName);
        const ref = this.refs[camelKey];

        if (Array.isArray(ref)) {
            console.warn(`[${this.constructor.name}] Multiple elements found for ref "${refName}", returning first`);
            return ref[0] as T;
        }

        return ref as T | null;
    }

    /**
     * Helper method to get multiple ref elements with type casting
     * @param refName - The data-ref value (can be kebab-case or camelCase)
     * @returns Array of elements
     */
    protected getRefs<T extends Element = HTMLElement>(refName: string): T[] {
        const camelKey = this.kebabToCamel(refName);
        const ref = this.refs[camelKey];

        if (!ref) return [];

        return Array.isArray(ref) ? ref as T[] : [ref as T];
    }

    /**
     * Refreshes the refs collection (useful after DOM changes)
     */
    protected refreshRefs(): void {
        this.refs = {};
        this.collectRefs();
    }

    /**
     * Validates that all required refs are present
     * @returns Object with validation result and missing refs
     */
    protected validateRefs(): { valid: boolean; missing: string[]; warnings: string[] } {
        const missing: string[] = [];
        const warnings: string[] = [];

        for (const requirement of this.requiredRefs) {
            const camelKey = this.kebabToCamel(requirement.name);
            const ref = this.refs[camelKey];
            const isRequired = requirement.required !== false; // Default to true

            if (!ref) {
                if (isRequired) {
                    missing.push(requirement.name);
                } else {
                    warnings.push(`Optional ref "${requirement.name}" not found`);
                }
            } else if (requirement.multiple) {
                // Check if we expected multiple but got single
                if (!Array.isArray(ref)) {
                    warnings.push(`Expected multiple elements for ref "${requirement.name}", found single element`);
                }
            } else if (!requirement.multiple && Array.isArray(ref)) {
                // Check if we expected single but got multiple
                warnings.push(`Expected single element for ref "${requirement.name}", found ${ref.length} elements`);
            }
        }

        // Log warnings if any
        if (warnings.length > 0) {
            warnings.forEach(warning => {
                // console.warn(`[${this.constructor.name}] ${warning}`);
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
    protected getValidatedRefs<T extends Record<string, any>>(): T | null {
        const validation = this.validateRefs();

        if (!validation.valid) {
            console.error(
                `[${this.constructor.name}] Missing required refs:`,
                validation.missing.join(', ')
            );
            console.info(
                `[${this.constructor.name}] Available refs:`,
                Object.keys(this.refs).join(', ')
            );
            return null;
        }

        // Create a typed refs object
        const typedRefs: any = {};
        for (const requirement of this.requiredRefs) {
            const camelKey = this.kebabToCamel(requirement.name);
            typedRefs[camelKey] = this.refs[camelKey];
        }

        return typedRefs as T;
    }

    private tryInitialize(): void {
        if (typeof window !== 'undefined' && (window as any).Lucid) {
            // Validate refs before initialization
            const validation = this.validateRefs();

            if (!validation.valid) {
                console.error(
                    `[${this.constructor.name}] Missing required refs:`,
                    validation.missing.join(', ')
                );
                console.info(
                    `[${this.constructor.name}] Available refs in element:`,
                    Object.keys(this.refs).join(', ') || 'none'
                );
                console.warn(
                    `[${this.constructor.name}] Self-destructing due to missing required refs...`
                );
                // Self-destruct the module since required refs are missing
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

    protected init(): void {
        console.log(`[${this.constructor.name}] Base initialization complete. Override this method in your module.`);
    }

    protected log(...args: any[]): void {
        if (typeof window !== 'undefined' && (window as any).Lucid?.log) {
            (window as any).Lucid.log(`[${this.constructor.name}]`, ...args);
        }
    }

    protected subscribe(event: string, callback: Function): void {
        // Validate that callback is actually a function
        if (typeof callback !== 'function') {
            console.error(`[${this.constructor.name}] Invalid callback for event "${event}" - expected function, got ${typeof callback}`);
            return;
        }

        if (typeof window !== 'undefined' && (window as any).Lucid?.bus) {
            (window as any).Lucid.bus.subscribe(event, callback);
            this.eventSubscriptions.push({ event, callback });
        } else {
            console.warn(`[${this.constructor.name}] Cannot subscribe to event "${event}" - Lucid Framework not available`);
        }
    }

    protected publish(event: string, data: any = {}): void {
        if (typeof window !== 'undefined' && (window as any).Lucid?.bus) {
            (window as any).Lucid.bus.publish(event, data);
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
    protected observeResize(
        element: Element, 
        callback: (entry: ResizeObserverEntry) => void,
        options?: ResizeObserverOptions
    ): void {
        // Check if ResizeObserver is supported
        if (typeof ResizeObserver === 'undefined') {
            console.warn(`[${this.constructor.name}] ResizeObserver not supported in this browser`);
            return;
        }

        // Create ResizeObserver if it doesn't exist
        if (!this.resizeObserver) {
            this.resizeObserver = new ResizeObserver((entries) => {
                entries.forEach(entry => {
                    const callback = this.observedElements.get(entry.target);
                    if (callback) {
                        try {
                            callback(entry);
                        } catch (error) {
                            console.error(`[${this.constructor.name}] Error in ResizeObserver callback:`, error);
                        }
                    }
                });
            });
        }

        // Store the callback and start observing
        this.observedElements.set(element, callback);
        this.resizeObserver.observe(element, options);
    }

    /**
     * Stop observing an element for size changes
     * @param element - Element to stop observing
     */
    protected unobserveResize(element: Element): void {
        if (this.resizeObserver && this.observedElements.has(element)) {
            this.resizeObserver.unobserve(element);
            this.observedElements.delete(element);
        }
    }

    /**
     * Stop observing all elements for size changes
     */
    protected unobserveAllResize(): void {
        if (this.resizeObserver) {
            this.resizeObserver.disconnect();
            this.observedElements.clear();
        }
    }

    protected selfDestruct(): void {
        console.warn(`[${this.constructor.name}] Self-destructing module...`);
        
        // Clean up event subscriptions
        this.eventSubscriptions.forEach(({ event, callback }) => {
            if (typeof window !== 'undefined' && (window as any).Lucid?.bus) {
                (window as any).Lucid.bus.unsubscribe(event, callback);
            }
        });
        this.eventSubscriptions = [];

        // Clean up ResizeObserver
        this.unobserveAllResize();
        if (this.resizeObserver) {
            this.resizeObserver.disconnect();
            this.resizeObserver = null;
        }

        // Remove element from DOM
        if (this.element && this.element.parentNode) {
            this.element.remove();
        }
    }

    public destroy(): void {
        // Clean up event subscriptions
        this.eventSubscriptions.forEach(({ event, callback }) => {
            if (typeof window !== 'undefined' && (window as any).Lucid?.bus) {
                (window as any).Lucid.bus.unsubscribe(event, callback);
            }
        });
        this.eventSubscriptions = [];

        // Clean up ResizeObserver
        this.unobserveAllResize();
        if (this.resizeObserver) {
            this.resizeObserver.disconnect();
            this.resizeObserver = null;
        }

        console.log(`[${this.constructor.name}] Module destroyed`);
    }
}