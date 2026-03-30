var __defProp = Object.defineProperty;
var __defNormalProp = (obj, key, value) => key in obj ? __defProp(obj, key, { enumerable: true, configurable: true, writable: true, value }) : obj[key] = value;
var __publicField = (obj, key, value) => __defNormalProp(obj, typeof key !== "symbol" ? key + "" : key, value);
import LucidModule from "./LucidModule";
import { horizontalLoop } from "../utils/HorizontalLoop";
import gsap from "gsap";
class Brands extends LucidModule {
  constructor(element, options) {
    super(element, options);
    __publicField(this, "move", 0);
    __publicField(this, "scrollDirection", 1);
    __publicField(this, "isPaused", false);
    __publicField(this, "quicks", []);
  }
  // standardizing the access to references using data-ref custom attribute instead of class query selectors
  get requiredRefs() {
    return [
      { name: "brands-arrow", type: "button", multiple: true, required: false },
      { name: "brands-wrapper", type: "div", multiple: true },
      { name: "pause-button", type: "button", required: false },
      { name: "paused-text", type: "div", required: false }
    ];
  }
  get optionDefinitions() {
    return [
      {
        name: "sliderType",
        type: "string",
        default: "slider",
        description: "Whether it's a slider or marquee"
      },
      {
        name: "speed",
        type: "number",
        default: 0.0255,
        description: "Animation speed for marquee (lower = slower, higher = faster)"
      },
      {
        name: "ignoreScrollDirection",
        type: "boolean",
        default: true,
        description: "If true, marquee always scrolls right regardless of page scroll direction"
      }
    ];
  }
  init() {
    switch (this.options.sliderType) {
      case "marquee":
        this.subscribe("framework:scroll", (data) => this.scroll(data));
        this.runMarquee();
        break;
      case "slider":
      default:
        this.runSlider();
        break;
    }
  }
  runSlider() {
    const wrappers = this.refs.brandsWrapper;
    const arrows = this.refs.brandsArrow;
    wrappers.forEach((wrapper, index) => {
      if (index !== 0) {
        wrapper.remove();
      } else {
        const list = wrapper.querySelector(".brands_list");
        let items = gsap.utils.toArray(list?.querySelectorAll(".brands_item") || []);
        const loop = horizontalLoop(items, { paused: true, draggable: false });
        arrows.forEach((arrow, index2) => {
          arrow.addEventListener("click", () => {
            if (index2 === 0) {
              loop.previous({ duration: 0.4, ease: "power1.inOut" });
            } else {
              loop.next({ duration: 0.4, ease: "power1.inOut" });
            }
          });
        });
      }
    });
  }
  runMarquee() {
    const pauseBtn = this.refs.pauseButton;
    const pauseText = this.refs.pausedText;
    window.requestAnimationFrame(() => this.tick());
    if (pauseBtn) {
      pauseBtn.addEventListener("click", () => {
        this.isPaused = !this.isPaused;
        if (this.isPaused) {
          pauseBtn.classList.add("paused");
          pauseText && (pauseText.textContent = "play motion");
        } else {
          pauseBtn.classList.remove("paused");
          pauseText && (pauseText.textContent = "pause motion");
        }
      });
    }
  }
  scroll(data) {
    this.scrollDirection = data.direction === "down" ? 1 : -1;
  }
  tick() {
    if (this.quicks.length === 0) {
      const wrappers = this.refs.brandsWrapper;
      this.quicks = wrappers.map((el) => gsap.quickSetter(el, "x", "%"));
    }
    this.update();
    requestAnimationFrame(() => this.tick());
  }
  update() {
    this.quicks.forEach((quick) => quick(this.move));
    const paused = this.isPaused ? 0 : 1;
    const direction = this.options.ignoreScrollDirection ? 1 : this.scrollDirection;
    this.move += this.options.speed * direction * paused;
    if (this.move > 100 || this.move < -100) this.move = 0;
  }
}
export {
  Brands as default
};
