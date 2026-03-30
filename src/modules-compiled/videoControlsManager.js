var __defProp = Object.defineProperty;
var __defNormalProp = (obj, key, value) => key in obj ? __defProp(obj, key, { enumerable: true, configurable: true, writable: true, value }) : obj[key] = value;
var __publicField = (obj, key, value) => __defNormalProp(obj, typeof key !== "symbol" ? key + "" : key, value);
class VideoControlsManager {
  constructor() {
    __publicField(this, "instances", /* @__PURE__ */ new Set());
  }
  register(instance) {
    this.instances.add(instance);
    return () => this.unregister(instance);
  }
  unregister(instance) {
    this.instances.delete(instance);
  }
  requestActivation(instance) {
    this.instances.forEach((candidate) => {
      if (candidate !== instance && candidate.isActive()) {
        candidate.pauseFromManager();
      }
    });
  }
  playNext(current) {
    const orderedInstances = Array.from(this.instances);
    const currentIndex = orderedInstances.indexOf(current);
    if (currentIndex === -1) {
      return;
    }
    for (let index = currentIndex + 1; index < orderedInstances.length; index += 1) {
      const candidate = orderedInstances[index];
      if (candidate && candidate !== current) {
        candidate.playFromManager();
        return;
      }
    }
  }
}
const videoControlsManager = new VideoControlsManager();
export {
  videoControlsManager
};
