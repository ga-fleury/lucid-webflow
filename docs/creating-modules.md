# Creating Modules

Modules are the building blocks of the Lucid Framework. They are self-contained JavaScript/TypeScript files that add functionality to your Webflow pages.

## Module Structure

A basic module looks like this:

```typescript
// src/modules/myModule.ts

const myModule = {
  name: 'myModule',
  version: '1.0.0',

  // Called when the module is loaded
  register() {
    console.log('My module initialized!');
    this.setupEventListeners();
  },

  // Called when the module is unloaded (optional)
  unregister() {
    console.log('My module cleaned up!');
  },

  // Your module's methods
  setupEventListeners() {
    document.querySelectorAll('[data-my-action]').forEach(el => {
      el.addEventListener('click', this.handleClick.bind(this));
    });
  },

  handleClick(event) {
    console.log('Button clicked!', event.target);
  }
};

export default myModule;
```

## Using Modules in Webflow

Add the `data-module` attribute to any element to load a module:

```html
<!-- Load a single module -->
<div data-module="myModule"></div>

<!-- Load multiple modules -->
<div data-module="moduleA, moduleB, moduleC"></div>
```

The framework automatically scans your page for `data-module` attributes and bundles the required modules.

## Module Dependencies

Modules can depend on other modules or vendor libraries:

```typescript
// src/modules/advancedCarousel.ts

// Import vendor libraries (bundled separately)
import Swiper from 'swiper';

// Import other modules
import { animate } from './animationHelpers';

const advancedCarousel = {
  name: 'advancedCarousel',
  version: '1.0.0',

  register() {
    const swiperElements = document.querySelectorAll('.swiper');
    swiperElements.forEach(el => {
      new Swiper(el, {
        slidesPerView: 3,
        spaceBetween: 30,
        on: {
          slideChange: () => animate(el, 'fade')
        }
      });
    });
  }
};

export default advancedCarousel;
```

## Accessing Configuration

Use `window.LucidConfig` to access framework configuration:

```typescript
const testimonials = {
  name: 'testimonials',
  version: '1.0.0',

  async register() {
    const config = window.LucidConfig || {};
    const apiBase = config.apiBasePath || '/lucid/api';
    const collectionSlug = config.collections?.testimonials || 'testimonials';

    try {
      const response = await fetch(`${apiBase}/CMS/collection/${collectionSlug}`);
      const data = await response.json();
      this.render(data.items);
    } catch (error) {
      console.error('Failed to load testimonials:', error);
    }
  },

  render(items) {
    // Render testimonials...
  }
};

export default testimonials;
```

## Module Best Practices

### 1. Self-Contained Initialization

Modules should initialize themselves when `register()` is called:

```typescript
register() {
  // Find elements
  const elements = document.querySelectorAll('[data-my-widget]');

  // Initialize each one
  elements.forEach(el => this.initWidget(el));
}
```

### 2. Clean Up Resources

Always clean up in `unregister()`:

```typescript
private listeners: Array<() => void> = [];

register() {
  const handler = () => this.onScroll();
  window.addEventListener('scroll', handler);
  this.listeners.push(() => window.removeEventListener('scroll', handler));
}

unregister() {
  this.listeners.forEach(cleanup => cleanup());
  this.listeners = [];
}
```

### 3. Use Data Attributes

Configure modules via data attributes, not hardcoded values:

```html
<div data-module="slider" data-slides-per-view="3" data-autoplay="true"></div>
```

```typescript
register() {
  document.querySelectorAll('[data-module="slider"]').forEach(el => {
    const slidesPerView = parseInt(el.dataset.slidesPerView) || 1;
    const autoplay = el.dataset.autoplay === 'true';
    this.initSlider(el, { slidesPerView, autoplay });
  });
}
```

### 4. Handle Missing Elements Gracefully

```typescript
register() {
  const container = document.querySelector('#my-container');
  if (!container) {
    console.warn('[myModule] Container not found, skipping initialization');
    return;
  }
  // Continue initialization...
}
```

### 5. Use TypeScript for Better Maintainability

```typescript
interface SliderConfig {
  slidesPerView: number;
  autoplay: boolean;
  speed: number;
}

const slider = {
  name: 'slider',
  version: '1.0.0',

  defaultConfig: {
    slidesPerView: 1,
    autoplay: false,
    speed: 300
  } as SliderConfig,

  register() {
    // TypeScript helps catch errors
  }
};

export default slider;
```

## Creating a New Module

Use the module generator script:

```bash
npm run create-module -- myNewModule
```

This creates a new module file with the standard structure.

## Testing Modules Locally

1. Start the development server:
   ```bash
   npm run dev
   ```

2. Add `?dev=true` to your Webflow page URL to load from local server

3. Make changes to your module and refresh the page

## Module Loading Order

Modules are loaded in this order:

1. **Vendor bundle** - Third-party libraries (Swiper, GSAP, etc.)
2. **Global bundle** - Modules used on multiple pages
3. **Page bundle** - Modules specific to the current page

The framework handles dependency resolution automatically.
