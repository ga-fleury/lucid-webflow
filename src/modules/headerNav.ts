import LucidModule from './LucidModule';
import gsap from 'gsap';
import type { RefRequirement, OptionDefinition } from './LucidModule'

/**
 * Header Navigation Module
 *
 * @description Manages header navigation appearance and scroll-based color changes
 * @author Lucid Framework
 * @version 1.0.0
 */
export default class HeaderNav extends LucidModule {
    // Private properties
    private navWrap: HTMLElement | null = null;
    private scrollThreshold: number = 0;
    private isScrolled: boolean = false;
    private footer: HTMLElement | null = null;

    constructor(element: HTMLElement, options: Record<string, any> = {}) {
        super(element, options);
    }

    // Define what refs this module requires
    protected get requiredRefs(): RefRequirement[] {
        return [
            { name: 'logo-svg', type: 'svg' },
            { name: 'links-container', type: 'container', required: false },
            { name: 'login-button', type: 'button' },
            { name: 'icons-container', type: 'container', required: false },
        ]
    }

    // Define what options this module accepts
    protected get optionDefinitions(): OptionDefinition[] {
        return [
            { name: 'scrollThreshold', type: 'number', default: null, description: 'threshold to when the classes are added' },
            { name: 'glassThreshold', type: 'number', default: 0.95, description: 'viewport height multiplier for glass-to-normal transition (0-1)' },
            { name: 'scrolledClass', type: 'string', default: 'is-scrolled', description: 'use different class for different changes' }
        ]
    }

    protected init(): void {
        // Get the nav wrapper element
        this.navWrap = this.refs.navWrap as HTMLElement | null;

        // Calculate hero height (100vh) or use custom threshold from options
        this.scrollThreshold = this.options.scrollThreshold || window.innerHeight;

        // Subscribe to framework scroll events
        this.subscribe('framework:scroll', this.handleScroll.bind(this));
        this.subscribe('framework:initialScroll', this.handleScroll.bind(this));

        // Subscribe to resize events to recalculate hero height
        this.subscribe('framework:resize', this.handleResize.bind(this));
        this.subscribe('framework:initialSize', this.handleResize.bind(this));

        // Check initial scroll position and header position
        this.checkScrollPosition(window.scrollY);
        this.updateHeaderPosition(window.scrollY);

        // Fire continuous resize events during initial open animation
        // This ensures smooth updates for all modules as the accordion opens
        const animationDuration = 2000
        const intervalTime = 10
        const numberOfEvents = Math.floor(animationDuration / intervalTime)

        setTimeout(() => {
            let eventCount = 0
            const resizeInterval = setInterval(() => {
                this.publish('framework:requestResize', {
                    source: 'headerNav',
                    reason: 'initial-opening',
                    delay: 0  // No additional delay needed
                })

                eventCount++
                if (eventCount >= numberOfEvents) {
                    clearInterval(resizeInterval)

                    // Fire one final event to ensure final position is captured
                    this.publish('framework:requestResize', {
                        source: 'headerNav',
                        reason: 'initial-open-complete',
                        delay: 0
                    })
                }
            }, intervalTime)
        }, 0) // Small delay to ensure DOM is ready
    }

    private handleScroll(data: any): void {
        const { scrollY } = data;
        this.checkScrollPosition(scrollY);
        this.updateHeaderPosition(scrollY);
    }

    private updateHeaderPosition(scrollY: number): void {
        // Find footer element in the document
        const footer = document.querySelector('footer');

        if (!footer) {
            return;
        }

        const footerTop = footer.offsetTop;
        const windowHeight = window.innerHeight;

        // Calculate how far down the page we've scrolled
        const scrollBottom = scrollY + this.element.offsetHeight;

       
    }

    private checkScrollPosition(scrollY: number): void {
        // Don't update state while scroll is locked (e.g., menu open)
        // position:fixed resets scrollY to 0, which would falsely trigger glass state
        if (document.body.classList.contains('scroll-locked')) return;

        const shouldBeScrolled = scrollY > window.innerHeight * this.options.glassThreshold;
        const isAtTop = scrollY <= (window.innerWidth > 992 ? 0 : 30);

        document.body.classList.toggle('page-top', isAtTop);

        // Check for banner and add top-w-banner class if conditions are met
        this.checkBannerState(isAtTop);

        // Only update if state has changed
        if (shouldBeScrolled !== this.isScrolled) {
            this.isScrolled = shouldBeScrolled;
            this.updateHeaderAppearance();
        }
    }

    private checkBannerState(isAtTop: boolean): void {
        // Check if banner exists and is not hidden
        const banner = document.querySelector('.banner');
        const hasVisibleBanner = banner && !banner.classList.contains('hidden');

        // Add or remove top-w-banner class based on conditions
        if (isAtTop && hasVisibleBanner) {
            document.body.classList.add('top-w-banner');
        } else {
            document.body.classList.remove('top-w-banner');
        }
    }

    private updateHeaderAppearance(): void {
        //don't adjust this unless we are using the glass variant of the header 
        if(this.element.getAttribute('data-wf--nav--variant') != 'glass') return

        const headerElements = [
            this.element,
            this.refs.logoSvg as HTMLElement | null,
            this.refs.linksContainer as HTMLElement | null,
            this.refs.loginButton as HTMLElement | null,
            this.refs.iconsContainer as HTMLElement | null,
        ].filter((element): element is HTMLElement => element instanceof HTMLElement)
        const scrolledClass = this.options.scrolledClass;
        const glassNavClass = 'glass-nav';
        const isGlassVariant = this.element.getAttribute('data-wf--nav--variant') === 'glass';

        if (this.isScrolled) {
            // Add scrolled class for CSS transitions
            headerElements.forEach(headerElement => {
                headerElement.classList.add(scrolledClass);
            })
            document.body.classList.add(scrolledClass);
            if (isGlassVariant) {
                document.body.classList.remove(glassNavClass);
            }
            this.publish('headerNav:changed', { isScrolled: true });
        } else {
            headerElements.forEach(headerElement => {
                headerElement.classList.remove(scrolledClass);
            })
            document.body.classList.remove(scrolledClass);
            if (isGlassVariant) {
                document.body.classList.add(glassNavClass);
            } else {
                document.body.classList.remove(glassNavClass);
            }
            // Publish event    
            this.publish('headerNav:changed', { isScrolled: false });
        }
    }

    private handleResize(data: any): void {
        const { height } = data;

        // Recalculate hero height if not using custom threshold
        if (!this.options.scrollThreshold) {
            this.scrollThreshold = height;
        }

        // Recheck scroll position and header position after resize
        this.checkScrollPosition(window.scrollY);
        this.updateHeaderPosition(window.scrollY);
    }

    destroy(): void {
        // Clean up any inline styles added by GSAP
        if (this.navWrap) {
            gsap.set(this.navWrap, { clearProps: 'all' });
        }
        gsap.set(this.element, { clearProps: 'all' });

        // Remove scrolled class
        const scrolledClass = this.options.scrolledClass || 'is-scrolled';
        if (this.navWrap) {
            this.navWrap.classList.remove(scrolledClass);
            document.body.classList.remove(scrolledClass);
        }
        this.element.classList.remove(scrolledClass);
        document.body.classList.remove(scrolledClass);
        document.body.classList.remove('glass-nav');
        document.body.classList.remove('page-top');
        document.body.classList.remove('top-w-banner');

        // IMPORTANT: Call parent destroy for framework cleanup
        super.destroy();
    }
}
