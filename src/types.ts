/**
 * Shared TypeScript type definitions for the Lucid Framework
 */

/**
 * Generic CMS API response structure
 * Used by /api/CMS/collection endpoint
 */
export interface CMSResponse<T = any> {
    success: boolean;
    collection: string;
    items: T[];
    pagination: {
        offset: number;
        limit: number;
        total: number;
        hasMore: boolean;
    };
    cached: boolean;
    cacheAge?: number;
    error?: string;
}

export type HTMLContent = string;

export interface ScrollEventData {
    scrollY: number;
    direction: 'up' | 'down';
    delta: number;
    timestamp: Date;
}

export interface ResizeEventData {
    width: number;
    height: number;
    orientation: "landscape" | "portrait";
    devicePixelRatio: number;
    breakpoint: "mobile" | "tablet" | "desktop" | "widescreen" | "fullhd" | "ultrahd";
    timestamp: Date;
}


export interface Testimonial {
    id: string;
    name: string;
    slug: string;
    body: HTMLContent;
    date: Date;
    type?: string; // test-type field from CMS
    firstName?: string; // first-name field from CMS
    headshot?: string | { url: string; alt?: string }; // headshot field from CMS (can be URL string or image object)
}

/**
 * Biomarker Category fields from CMS
 */
export interface BiomarkerCategory {
    id: string;
    name: string;
    slug: string;
    factTitle?: string;
    factMiddle?: string;
    factBottom?: string;
    mainInfo?: string;
    svgIcon?: string;
    biomarkers?: string[];
    icon?: string;
}

/**
 * Biomarker fields from CMS
 */
export interface Biomarker {
    id: string;
    name: string;
    slug?: string;
    category?: string[];
    description?: string;
    pronunciation?: string;
    biomarkerCode?: string;
    testCode?: string;
    panel?: string;
    midYear?: boolean;
    averageDoctorVisit?: any;
    conditions?: HTMLContent;
    symptoms?: HTMLContent;
}

/**
 * Package fields from CMS
 */
export interface Package {
    id: string;
    name: string;
    slug: string;
    type: string;
    category?: string[];
    panels?: string[];
    biomarkers?: string[];
    packageType?: string;
    title?: string;
}

export interface Scientist {
    id: string;
    name: string;
    slug: string;
    title: string;
    bio: HTMLContent;
    quote?: HTMLContent;
    image?: { url: string };
    sortOrder?: number;
}
/**
 * Reference to a biomarker (populated from multi-reference field)
 */
export interface WCFBiomarkerReference {
    id: string;
    name: string;
    slug: string;
}

/**
 * Reference to a biomarker category (populated from reference field)
 */
export interface WCFBiomarkerCategoryLink {
    id: string;
    name: string;
    slug: string;
}

/**
 * Video testimonial reference (populated from multi-reference field)
 */
export interface WCFVideoTestimonial {
    id: string;
    name: string;
    slug: string;
    fullName?: string;           // "Full Name" field
    description?: string;        // "8 word description" field  
    videoUrl?: string;           // "Vercel Link (Video)" field
    thumbnail?: { url: string }; // "9x16 Thumbnail" field
    sortOrder?: number;
}

/**
 * WCF Biomarker item from the wcf-biomarkers collection
 * Used on the "Why Choose Function" page for the accordion slider
 */
export interface WCFBiomarker {
    id: string;
    name: string;
    slug: string;
    description?: HTMLContent;
    // References
    biomarkerReferencesButton?: WCFBiomarkerReference[];
    biomarkerCategoryLink?: WCFBiomarkerCategoryLink | null;
    videoTestimonialReference?: WCFVideoTestimonial[];
    // Stat Card 1
    stat1DescriptionTitle?: string;
    stat1DescriptionBody?: string;
    stat1DescriptionMiniText?: string;
    stat1Image?: { url: string };
    // Stat Card 2
    stat2Number?: HTMLContent;
    stat2Image?: { url: string };
    stat2DescriptionTitle?: string;
    stat2DescriptionBody?: string;
    stat2DescriptionMiniText?: string;
    // Testimonial
    testimonialTitle?: string;
    testimonialBody?: HTMLContent;
    testimonialImage?: { url: string };
    // Visibility switches
    bioCardVisibility?: boolean;
    videoCardVisibility?: boolean;
    statistics1CardVisibility?: boolean;
    statistics2CardVisibility?: boolean;
    testimonialCardVisibility?: boolean;
    // Order
    order?: number;
}

/**
 * Breakpoint configuration for sliders
 */
export interface SliderBreakpointConfig {
    spaceBetween: number;
    slidesOffsetBefore: number;
    slidesOffsetAfter: number;
}

/**
 * Map of breakpoints to their configurations
 */
export interface SliderBreakpoints {
    [key: number]: SliderBreakpointConfig;
}

/**
 * Drag state for touch/mouse slider interactions
 */
export interface SliderDragState {
    isDragging: boolean;
    startX: number;
    currentX: number;
    startTranslate: number;
    velocity: number;
    lastTime: number;
    lastX: number;
}

/**
 * Slider instance state
 */
export interface SliderInstance {
    wrapper: HTMLElement;
    slides: HTMLElement[];
    prevBtn: HTMLElement | null;
    nextBtn: HTMLElement | null;
    fadeRight: HTMLElement | null;
    currentTranslate: number;
    dragState: SliderDragState;
}