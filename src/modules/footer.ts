import LucidModule from './LucidModule'
import type { RefRequirement } from './LucidModule'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'

gsap.registerPlugin(ScrollTrigger);


export default class Footer extends LucidModule
{
    private readonly OVERSHOOT: number;

    constructor(element: HTMLElement, options: object)
    {
        super(element, options);

        this.element = element;
        this.OVERSHOOT = 100;
    }

    // standardizing the access to references using data-ref custom attribute instead of class query selectors
    protected get requiredRefs(): RefRequirement[]
    {
        return [
            { name: 'footerbody', type: 'div', multiple: false, required: true },
            { name: 'titleblock', type: 'div', multiple: false, required: true },
        ]
    }
    

    protected init()
    {
        const footer = this.element as HTMLElement;
        const body = this.refs.footerbody as HTMLElement;
        
        // Wait for layout to be ready before calculating dimensions
        requestAnimationFrame(() => {
            // Create the tween with function that recalculates on invalidate
            const tween = gsap.to(body, {
                y: () => -this.moveAmount(body, footer),
                ease: "none"
            });
            
            // Create ScrollTrigger separately (works around bundling issues)
            ScrollTrigger.create({
                trigger: footer,
                start: "top top",
                end: () => {
                    const distance = this.moveAmount(body, footer);
                    return "+=" + Math.max(100, isNaN(distance) ? 500 : distance);
                },
                pin: true,
                scrub: 1,
                invalidateOnRefresh: true,
                animation: tween
            });
        });
    }

    moveAmount(body: HTMLElement, footer: HTMLElement) {
        // distance from FOOTER TOP to BODY BOTTOM (visual, includes padding/border)
        const bodyRect = body.getBoundingClientRect();
        const footerRect = footer.getBoundingClientRect();
        const footerTop_to_bodyBottom = bodyRect.bottom - footerRect.top;
        const vh = window.innerHeight;
      
        // how far the body must travel UP so its bottom reaches viewportBottom + overshoot
        // if already short, clamp to 0
        return Math.max(0, footerTop_to_bodyBottom - (vh + this.OVERSHOOT));
    }
      

}
