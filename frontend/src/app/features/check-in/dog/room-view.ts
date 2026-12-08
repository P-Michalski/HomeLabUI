import {bowlArt, decorationArt, RoomConfig, renderSurfaces} from './room';

const SVG_NS = 'http://www.w3.org/2000/svg';
let counter = 0;

export interface RoomSize {
  w: number;
  h: number;
  /** Where the dog stands. */
  ground: number;
  /** Where the wall meets the floor. */
  floorTop: number;
}

export type RoomHit = {kind: 'decoration'; index: number} | {kind: 'bowl'; bowl: 'food' | 'water'};

/**
 * Draws the room into the scene's SVG: the surfaces and everything standing behind the dog in `back`, things
 * standing in front of it (lower on the floor than its feet) in `front`.
 */
export class RoomView {
  readonly back: SVGGElement;
  readonly front: SVGGElement;
  private readonly uid = `room${++counter}`;
  private lastSurfaces = '';

  constructor(stage: SVGSVGElement, behindDog: Element, inFrontOfDog: Element) {
    this.back = document.createElementNS(SVG_NS, 'g') as SVGGElement;
    this.front = document.createElementNS(SVG_NS, 'g') as SVGGElement;
    this.back.classList.add('ci-room');
    stage.insertBefore(this.back, behindDog);
    stage.insertBefore(this.front, inFrontOfDog);
  }

  /** Room units to pixels: the scene is 200 units high. */
  static unit(size: RoomSize): number {
    return size.h / 200;
  }

  static floorTop(h: number, ground: number): number {
    return Math.min(ground - 18, Math.round(h * 0.6));
  }

  render(room: RoomConfig, size: RoomSize, levels: {food: number; water: number}, selected: number | null, editing: boolean) {
    const u = RoomView.unit(size);
    const surfaces = `${size.w}|${size.h}|${size.floorTop}|${JSON.stringify(room.floor)}|${JSON.stringify(room.wall)}`;
    let surfaceNode = this.back.querySelector(':scope > .ci-surfaces');
    if (!surfaceNode) {
      surfaceNode = document.createElementNS(SVG_NS, 'g');
      surfaceNode.classList.add('ci-surfaces');
      this.back.prepend(surfaceNode);
    }
    if (surfaces !== this.lastSurfaces) {
      surfaceNode.innerHTML = renderSurfaces(room, size.w, size.h, size.floorTop, this.uid, u);
      this.lastSurfaces = surfaces;
    }

    let back = '', front = '';
    // Further away (higher up) first, so nearer things cover them.
    const order = room.decorations.map((d, index) => ({d, index})).sort((a, b) => a.d.y - b.d.y);
    for (const {d, index} of order) {
      const x = d.x * size.w, y = d.y * size.h;
      const k = u * d.s;
      const svg = `<g class="ci-deco${editing ? ' ci-editable' : ''}${selected === index ? ' ci-selected' : ''}" data-index="${index}"
          transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${(d.flip ? -k : k).toFixed(3)} ${k.toFixed(3)})">${decorationArt(d.id)}</g>`;
      // Flat things on the floor (a rug) always lie under the dog.
      if (y > size.ground + 2 && d.id !== 'rug') front += svg;
      else back += svg;
    }
    for (const bowl of ['food', 'water'] as const) {
      const x = room.bowls[bowl] * size.w;
      const k = u * 1.15;
      back += `<g class="ci-bowl${editing ? ' ci-editable' : ''}" data-bowl="${bowl}" transform="translate(${x.toFixed(1)} ${(size.ground + 1).toFixed(1)}) scale(${k.toFixed(3)})">
        ${bowlArt(bowl, room.bowls.style, levels[bowl])}
        ${!editing && levels[bowl] < 0.12 ? `<g class="ci-bowl-hint" transform="translate(0 -22)"><circle r="6" fill="#fff" stroke="#e5484d" stroke-width="1.2"/>
          <text y="3.2" text-anchor="middle" font-size="9" font-weight="900" fill="#e5484d" font-family="system-ui">!</text></g>` : ''}</g>`;
    }
    const decorations = this.back.querySelector(':scope > .ci-items') ?? this.back.appendChild(Object.assign(
      document.createElementNS(SVG_NS, 'g'), {}) as SVGGElement);
    decorations.classList.add('ci-items');
    decorations.innerHTML = back;
    this.front.innerHTML = front;
  }

  /** What a pointer landed on. */
  hit(target: Element): RoomHit | null {
    const deco = target.closest('.ci-deco');
    if (deco) return {kind: 'decoration', index: Number(deco.getAttribute('data-index'))};
    const bowl = target.closest('.ci-bowl');
    if (bowl) return {kind: 'bowl', bowl: bowl.getAttribute('data-bowl') as 'food' | 'water'};
    return null;
  }
}
