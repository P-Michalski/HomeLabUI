import {Vec} from './geometry';
import {EffectKind, EffectSink} from './dog-actor';

const SVG_NS = 'http://www.w3.org/2000/svg';

interface Live {
  node: SVGGElement;
  barks?: number;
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
    if (kind === 'bark' && this.extendBark(at, facing)) return;
    const node = document.createElementNS(SVG_NS, 'g') as SVGGElement;
    node.setAttribute('pointer-events', 'none');
    const k = Math.max(0.6, Math.min(kind === 'bark' ? 1.35 : 2.2, this.scale));
    let life = 1.2;
    let drift: Vec = [0, -30];
    let start: Vec = at;
    switch (kind) {
      case 'bark': {
        node.innerHTML = speechBubble(this.barkText(), facing);
        life = 1.1;
        drift = [facing * 4, -8];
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
    this.live.push({node, age: 0, life, at: start, drift, kind, scale: k, barks: kind === 'bark' ? 1 : undefined});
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

  /** A bark right after another adds to the same bubble ("Woof! Woof!") instead of piling bubbles up. */
  private extendBark(at: Vec, facing: number): boolean {
    const bubble = this.live.find(effect => effect.kind === 'bark' && effect.age < effect.life * 0.85);
    if (!bubble) return false;
    bubble.barks = Math.min(3, (bubble.barks ?? 1) + 1);
    bubble.node.innerHTML = speechBubble(Array.from({length: bubble.barks}, () => this.barkText()).join(' '), facing);
    bubble.age = Math.min(bubble.age, 0.15);
    bubble.at = at;
    return true;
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

/**
 * A speech bubble above and in front of the mouth: a rounded box with its tail pointing back down to the mouth,
 * text centred in the box. Built around the mouth at 0,0.
 */
function speechBubble(text: string, facing: number): string {
  const dir = facing >= 0 ? 1 : -1;
  const w = Math.max(34, text.length * 7.4 + 14), h = 22;
  // The box sits up and ahead of the mouth; the tail starts near the box's back corner.
  const left = dir > 0 ? 4 : -4 - w, top = -h - 16;
  const tailX = dir > 0 ? left + 10 : left + w - 10;
  return `<path d="M${left + 7} ${top}H${left + w - 7}Q${left + w} ${top} ${left + w} ${top + 7}V${top + h - 7}Q${left + w} ${top + h} ${left + w - 7} ${top + h}`
    + `H${tailX + 4}L${tailX - dir * 8} ${top + h + 10}L${tailX - 4} ${top + h}`
    + `H${left + 7}Q${left} ${top + h} ${left} ${top + h - 7}V${top + 7}Q${left} ${top} ${left + 7} ${top}Z"`
    + ` fill="#fff" stroke="#2b2118" stroke-width="1.6" stroke-linejoin="round"/>`
    + `<text x="${left + w / 2}" y="${top + h / 2 + 4.5}" text-anchor="middle" font-size="12.5" font-weight="800" fill="#2b2118"`
    + ` font-family="ui-rounded, 'Nunito', system-ui, sans-serif">${text}</text>`;
}
