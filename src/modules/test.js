// Simple test module for demonstration
import LucidModule from './LucidModule.js';

export default class TestModule extends LucidModule {
    constructor(element, options) {
        super(element, options);
    }

    init() {
        console.log('TestModule initialized on element:', this.element);
        
        // Create bound handler to allow proper cleanup
        this.handleClick = () => {
            console.log('TestModule clicked!');
            this.element.style.background = this.getRandomColor();
            
            // Publish click event
            this.publish('test:clicked', { 
                elementId: this.element.id,
                color: this.element.style.background 
            });
        };
        
        // Add event listener
        this.element.addEventListener('click', this.handleClick);

        // Set initial styling
        this.element.style.cursor = 'pointer';
        this.element.style.transition = 'background-color 0.3s ease';
        
        // Subscribe to framework events
        this.subscribe('test:reset', () => {
            this.element.style.background = '';
        });
    }

    getRandomColor() {
        const colors = ['#ff6b6b', '#4ecdc4', '#45b7d1', '#96ceb4', '#ffeaa7', '#dda0dd'];
        return colors[Math.floor(Math.random() * colors.length)];
    }

    destroy() {
        // Clean up event listeners
        if (this.handleClick) {
            this.element.removeEventListener('click', this.handleClick);
        }
        
        // Call parent destroy
        super.destroy();
    }
}