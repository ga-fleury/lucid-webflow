import gsap from "gsap";
import LucidModule from "./LucidModule";
class Button extends LucidModule {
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
    const tl = gsap.timeline({ paused: true, defaults: { duration: 0.6, ease: "power3.out" } });
    tl.fromTo(firstItem, { yPercent: 0 }, { yPercent: -100 });
    tl.fromTo(secondItem, { yPercent: 0 }, { yPercent: -100 }, "<");
    this.element.addEventListener("mouseenter", () => tl.restart());
  }
}
export {
  Button as default
};
