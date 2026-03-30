var __defProp = Object.defineProperty;
var __defNormalProp = (obj, key, value) => key in obj ? __defProp(obj, key, { enumerable: true, configurable: true, writable: true, value }) : obj[key] = value;
var __publicField = (obj, key, value) => __defNormalProp(obj, typeof key !== "symbol" ? key + "" : key, value);
import LucidModule from "./LucidModule";
class TestModule extends LucidModule {
  constructor(element, options = {}) {
    super(element, options);
    // Private properties
    __publicField(this, "exampleElement", null);
  }
  // Define what refs this module requires
  get requiredRefs() {
    return [
      { name: "example-element", type: "button", required: false, multiple: true }
    ];
  }
  // Define what options this module accepts
  get optionDefinitions() {
    return [
      {
        name: "startOpen",
        type: "boolean",
        default: false,
        description: "Whether the accordion should be open on initialization"
      }
    ];
  }
  init() {
    const exampleElement = this.refs.exampleElement;
    this.subscribe("framework:resize", this.handleResize.bind(this));
    this.subscribe("framework:initialSize", this.handleResize.bind(this));
    this.setupEventListeners();
    this.publish("templateModule:ready", { moduleId: this.element.id });
  }
  setupEventListeners() {
    if (this.exampleElement) {
      this.exampleElement.addEventListener("click", this.handleClick.bind(this));
    }
  }
  handleClick(event) {
    console.log("Element clicked:", event.target);
  }
  handleResize(data) {
    const { width, height, breakpoint } = data;
    console.log(`Viewport: ${width}x${height} (${breakpoint})`);
  }
  destroy() {
    if (this.exampleElement) {
      this.exampleElement.removeEventListener("click", this.handleClick.bind(this));
    }
    super.destroy();
  }
}
export {
  TestModule as default
};
