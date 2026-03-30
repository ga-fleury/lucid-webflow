var __defProp = Object.defineProperty;
var __defNormalProp = (obj, key, value) => key in obj ? __defProp(obj, key, { enumerable: true, configurable: true, writable: true, value }) : obj[key] = value;
var __publicField = (obj, key, value) => __defNormalProp(obj, typeof key !== "symbol" ? key + "" : key, value);
import LucidModule from "./LucidModule";
import gsap from "gsap";
import { LoadCloudVideo } from "@/utils/LoadVideo";
class PlayVideo extends LucidModule {
  constructor(element, options) {
    super(element, options);
    __publicField(this, "active", false);
  }
  // standardizing the access to references using data-ref custom attribute instead of class query selectors
  get requiredRefs() {
    return [
      { name: "video", type: "video", multiple: false, required: true },
      { name: "source", type: "source", multiple: false, required: true },
      { name: "play", type: "div", multiple: false, required: true },
      { name: "preview", type: "div", multiple: false, required: true }
    ];
  }
  init() {
    const link = this.refs.source.getAttribute("data-src");
    if (link) {
      this.load(link);
    }
    this.element.addEventListener("click", () => this.toggle());
  }
  async load(link) {
    await LoadCloudVideo(this.refs.video, link);
  }
  toggle() {
    if (this.active) {
      gsap.to([this.refs.preview, this.refs.play], {
        opacity: 1,
        duration: 0.3,
        pointerEvents: "auto"
      });
      this.refs.video.pause();
      this.refs.video.muted = true;
    } else {
      gsap.to([this.refs.preview, this.refs.play], {
        opacity: 0,
        duration: 0.3,
        pointerEvents: "none"
      });
      this.refs.video.currentTime = 0;
      this.refs.video.play();
      this.refs.video.muted = false;
    }
    this.active = !this.active;
  }
}
export {
  PlayVideo as default
};
