import {Vec} from './geometry';
import {EffectKind, EffectSink} from './dog-actor';

const SVG_NS = 'http://www.w3.org/2000/svg';

interface Live {
  node: SVGGElement;
  age: number;
  life: number;
  at: Vec;
  drift: Vec;
  kind: EffectKind;
  scale: number;
}

/** Draws the dog's little effects into whichever stage the dog is on, and animates them. */
export class EffectLayer implements EffectSink {
  private live: Live[] = [];
  private layer: SVGGElement | null = null;
  /** Pixels per dog unit, so effects grow with the dog. */
  scale = 1;

  constructor(private readonly barkText: () => string) {
  }

  attach(layer: SVGGElement) {
    this.clear();
    this.layer = layer;
  }

  emit(kind: EffectKind, at: Vec, facing: number) {
    if (!this.layer) return;
    const node = document.createElementNS(SVG_NS, 'g') as SVGGElement;
    node.setAttribute('pointer-events', 'none');
    const k = Math.max(0.6, Math.min(2.2, this.scale));
    let life = 1.2;
    let drift: Vec = [0, -30];
    let start: Vec = at;
    switch (kind) {
      case 'bark': {
        const text = this.barkText();
        const w = 10 + text.length * 8.2;
        const dir = facing >= 0 ? 1 : -1;
        node.innerHTML = `<g transform="translate(${dir * 14} -26)">
          <path d="M${-w / 2} -14h${w}a6 6 0 0 1 6 6v10a6 6 0 0 1 -6 6h${-w / 2 + 10}l${-dir * 9} 9l2 -9h${-w / 2 + 1}a6 6 0 0 1 -6 -6v-10a6 6 0 0 1 6 -6z"
            fill="#fff" stroke="#2b2118" stroke-width="1.6" transform="scale(${dir} 1)"/>
          <text y="3.5" text-anchor="middle" font-size="13" font-weight="800" fill="#2b2118"
            font-family="ui-rounded, 'Nunito', system-ui, sans-serif">${text}</text></g>`;
        life = 0.9;
        drift = [dir * 6, -10];
        break;
      }
      case 'heart':
        node.innerHTML = `<path d="M0 4C-7 -1 -9 -6 -6 -9C-3.5 -11.5 -0.8 -10 0 -7.5C0.8 -10 3.5 -11.5 6 -9C9 -6 7 -1 0 4Z"
          fill="#ff5d8f" stroke="#fff" stroke-width="1.4"/>`;
        life = 1.5;
        drift = [(Math.random() - 0.5) * 30, -55];
        break;
      case 'zzz':
        node.innerHTML = `<text font-size="15" font-weight="800" fill="#7c8db5" stroke="#fff" stroke-width="3" paint-order="stroke"
          font-family="ui-rounded, system-ui, sans-serif">z</text>`;
        life = 2.2;
        drift = [facing * 18, -40];
        break;
      case 'puff':
        node.innerHTML = [0, 1, 2, 3, 4].map(i => `<circle cx="${Math.cos(i * 1.3) * 6}" cy="${Math.sin(i * 1.3) * 4}" r="${3 + i % 3}"
          fill="#ffffff" fill-opacity=".85" stroke="#c9d3df" stroke-width=".8"/>`).join('');
        life = 0.7;
        drift = [facing * 22, -8];
        start = [at[0] + facing * 6, at[1]];
        break;
      case 'sparkle':
        node.innerHTML = `<path d="M0 -9L2 -2L9 0L2 2L0 9L-2 2L-9 0L-2 -2Z" fill="#ffd166" stroke="#fff" stroke-width="1.2"/>`;
        life = 0.55;
        drift = [0, -14];
        break;
      case 'note':
        node.innerHTML = `<text font-size="16" fill="#8b5cf6">♪</text>`;
        life = 1.2;
    }
    this.layer.appendChild(node);
    this.live.push({node, age: 0, life, at: start, drift, kind, scale: k});
    this.place(this.live[this.live.length - 1]);
  }

  private place(effect: Live) {
    const t = effect.age / effect.life;
    const x = effect.at[0] + effect.drift[0] * t * effect.scale;
    const y = effect.at[1] + effect.drift[1] * t * effect.scale;
    let s = effect.scale;
    if (effect.kind === 'bark' || effect.kind === 'sparkle') s *= t < 0.2 ? 0.6 + t * 2 : 1;
    if (effect.kind === 'puff') s *= 0.6 + t;
    if (effect.kind === 'zzz') s *= 0.7 + t * 0.8;
    const opacity = t > 0.7 ? (1 - t) / 0.3 : 1;
    effect.node.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${s.toFixed(3)})`);
    effect.node.setAttribute('opacity', opacity.toFixed(3));
  }

  update(dt: number) {
    for (const effect of this.live) {
      effect.age += dt;
      if (effect.age >= effect.life) effect.node.remove();
      else this.place(effect);
    }
    this.live = this.live.filter(effect => effect.age < effect.life);
  }

  clear() {
    this.live.forEach(effect => effect.node.remove());
    this.live = [];
  }
}
