import LucidModule from './LucidModule';
import type { RefRequirement, OptionDefinition } from './LucidModule'

/**
 * [Module Name] Module
 *
 * @description Brief description of what this module does
 * @author Your Name
 * @version 1.0.0
 */
export default class TemplateModule extends LucidModule {
    // Private properties
    private exampleElement: HTMLElement | null = null;

    constructor(element: HTMLElement, options: Record<string, any> = {}) {
        super(element, options);
    }

    // Define what refs this module requires
    protected get requiredRefs(): RefRequirement[] {
        return [
            { name: 'example-element', type: 'button', required: false, multiple: true },
        ]
    }

    // Define what options this module accepts
    protected get optionDefinitions(): OptionDefinition[] {
        return [
            {
                name: 'startOpen',
                type: 'boolean',
                default: false,
                description: 'Whether the accordion should be open on initialization'
            },
        ]
    }

    protected init(): void {
        // elements with data-ref get turned into camelCase
        const exampleElement = this.refs.exampleElement as HTMLElement | null;

        // Subscribe to framework events
        this.subscribe('framework:resize', this.handleResize.bind(this));
        this.subscribe('framework:initialSize', this.handleResize.bind(this));

        

        // Initialize module functionality
        this.setupEventListeners();

        // Publish module ready event
        this.publish('templateModule:ready', { moduleId: this.element.id });
    }

    private setupEventListeners(): void {
        // Add your event listeners here
        if (this.exampleElement) {
            this.exampleElement.addEventListener('click', this.handleClick.bind(this));
        }
    }

    private handleClick(event: Event): void {
        // Handle click events
        // console.log('Element clicked:', event.target);
    }

    private handleResize(data: any): void {
        // Handle window resize
        const { width, height, breakpoint } = data;
        // console.log(`Viewport: ${width}x${height} (${breakpoint})`);
    }

    destroy(): void {
        // Module-specific cleanup
        if (this.exampleElement) {
            this.exampleElement.removeEventListener('click', this.handleClick.bind(this));
        }

        // IMPORTANT: Call parent destroy for framework cleanup
        super.destroy();
    }
}
