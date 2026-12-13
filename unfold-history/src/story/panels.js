import zhangliang from './panels/zhangliang.webp';
import fankuai from './panels/fankuai.webp';
import xiangyu from './panels/xiangyu.webp';

// Only the turning points with matching scenery get an illustrated close-up.
// The live camera is still staged for each shot, including the 3D-only option.
const art = { zhangliang, fankuai, xiangyu };

export class StoryPanels {
  constructor() {
    this.el = document.createElement('div');
    this.el.className = 'story-panels';
    this.el.setAttribute('aria-hidden', 'true');
    this.images = new Map();
    for (const [key, source] of Object.entries(art)) {
      const image = new Image();
      image.alt = '';
      image.dataset.portrait = key;
      image.src = source;
      this.images.set(key, image);
      this.el.append(image);
    }
    // Only the atmosphere moves. Keep each brush drawing intact.
    this.weather = document.createElement('div');
    this.weather.className = 'panel-weather';
    for (let i = 0; i < 36; i++) {
      const mark = document.createElement('i');
      mark.style.left = ((i * 47) % 121) + '%';
      mark.style.animationDelay = -(i * .137) + 's';
      mark.style.setProperty('--speed', .62 + (i * 7 % 13) / 17);
      this.weather.append(mark);
    }
    this.el.append(this.weather);
  }

  show(key, enabled) {
    this.key = key;
    const image = enabled && this.images.get(key);
    // A slow or unsupported decoder must never interrupt a spoken line.
    if (!image?.complete || !image.naturalWidth) {
      delete this.el.dataset.speaker;
      return;
    }
    this.el.dataset.speaker = key;
    this.el.insertBefore(image, this.weather);
    for (const other of this.images.values()) other.classList.toggle('current', other === image);
  }
}
