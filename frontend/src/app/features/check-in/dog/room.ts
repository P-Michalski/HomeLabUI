import {Label} from './breeds';
import {mix, shade} from './geometry';
import {dogHead, GOLD, renderMesh, rotation} from './mesh3d';

/**
 * The dog's room inside the widget: a floor, walls, decorations placed anywhere, and a food and a water bowl.
 * Decorations are drawn in room units, where the scene is 200 units high, anchored at the middle of their base.
 */

export type FloorId = 'wood' | 'tiles' | 'carpet' | 'concrete' | 'grass' | 'marble' | 'checker' | 'goldTiles';
export type WallId = 'paint' | 'stripes' | 'bricks' | 'panels' | 'bones' | 'nightSky' | 'serverRoom' | 'garden';
export type DecorationId = 'plant' | 'frame' | 'window' | 'lamp' | 'dogBed' | 'rug' | 'shelf' | 'clock'
  | 'serverRack' | 'neonSign' | 'aquarium' | 'trophyCabinet' | 'fireplace' | 'doghouse' | 'discoBall' | 'homelabPoster';
export type BowlStyle = 'classic' | 'steel' | 'gold';

export interface Surface<T extends string> {
  style: T;
  color: string;
}

export interface PlacedDecoration {
  id: DecorationId;
  /** Middle of the base, as a share of the scene's width and height. */
  x: number;
  y: number;
  /** Size multiplier. */
  s: number;
  flip?: boolean;
}

export interface RoomConfig {
  floor: Surface<FloorId>;
  wall: Surface<WallId>;
  decorations: PlacedDecoration[];
  bowls: {style: BowlStyle; food: number; water: number};
}

export interface RoomItem<T extends string> {
  id: T;
  label: Label;
  /** A reward: locked until its achievement is reached. */
  reward?: boolean;
  /** Default colour (surfaces) or where it goes when added (decorations: y share). */
  color?: string;
}

export const FLOORS: RoomItem<FloorId>[] = [
  {id: 'wood', label: {en: 'Wooden boards', pl: 'Deski'}, color: '#c08a55'},
  {id: 'tiles', label: {en: 'Tiles', pl: 'Płytki'}, color: '#d7dde4'},
  {id: 'carpet', label: {en: 'Carpet', pl: 'Wykładzina'}, color: '#8b7bb8'},
  {id: 'concrete', label: {en: 'Concrete', pl: 'Beton'}, color: '#a3a7ad'},
  {id: 'grass', label: {en: 'Grass', pl: 'Trawa'}, color: '#6fbf4f', reward: true},
  {id: 'marble', label: {en: 'Marble', pl: 'Marmur'}, color: '#f2efe9', reward: true},
  {id: 'checker', label: {en: 'Retro checker', pl: 'Retro szachownica'}, color: '#2b2b38', reward: true},
  {id: 'goldTiles', label: {en: 'Golden tiles', pl: 'Złote płytki'}, color: '#f5b42a', reward: true},
];

export const WALLS: RoomItem<WallId>[] = [
  {id: 'paint', label: {en: 'Paint', pl: 'Farba'}, color: '#e9e4f5'},
  {id: 'stripes', label: {en: 'Striped wallpaper', pl: 'Tapeta w paski'}, color: '#d6eadf'},
  {id: 'bricks', label: {en: 'Bricks', pl: 'Cegły'}, color: '#c9705a'},
  {id: 'panels', label: {en: 'Wood panels', pl: 'Boazeria'}, color: '#d9b48a'},
  {id: 'bones', label: {en: 'Bone wallpaper', pl: 'Tapeta w kostki'}, color: '#cfe3f7', reward: true},
  {id: 'nightSky', label: {en: 'Night sky', pl: 'Nocne niebo'}, color: '#1e2350', reward: true},
  {id: 'serverRoom', label: {en: 'Server room', pl: 'Serwerownia'}, color: '#20242c', reward: true},
  {id: 'garden', label: {en: 'Garden', pl: 'Ogród'}, color: '#9fd8f5', reward: true},
];

export const DECORATIONS: RoomItem<DecorationId>[] = [
  {id: 'plant', label: {en: 'Potted plant', pl: 'Roślina w doniczce'}},
  {id: 'frame', label: {en: 'Picture', pl: 'Obrazek'}},
  {id: 'window', label: {en: 'Window', pl: 'Okno'}},
  {id: 'lamp', label: {en: 'Floor lamp', pl: 'Lampa stojąca'}},
  {id: 'dogBed', label: {en: 'Dog bed', pl: 'Legowisko'}},
  {id: 'rug', label: {en: 'Rug', pl: 'Dywanik'}},
  {id: 'shelf', label: {en: 'Bookshelf', pl: 'Półka z książkami'}},
  {id: 'clock', label: {en: 'Wall clock', pl: 'Zegar'}},
  {id: 'serverRack', label: {en: 'Server rack', pl: 'Szafa serwerowa'}, reward: true},
  {id: 'neonSign', label: {en: 'HOMELAB neon', pl: 'Neon HOMELAB'}, reward: true},
  {id: 'aquarium', label: {en: 'Aquarium', pl: 'Akwarium'}, reward: true},
  {id: 'trophyCabinet', label: {en: 'Trophy cabinet', pl: 'Gablota z pucharami'}, reward: true},
  {id: 'fireplace', label: {en: 'Fireplace', pl: 'Kominek'}, reward: true},
  {id: 'doghouse', label: {en: 'Doghouse', pl: 'Buda'}, reward: true},
  {id: 'discoBall', label: {en: 'Disco ball', pl: 'Kula disco'}, reward: true},
  {id: 'homelabPoster', label: {en: 'Low-poly dog poster', pl: 'Plakat z psem low-poly'}, reward: true},
];

export const BOWL_STYLES: RoomItem<BowlStyle>[] = [
  {id: 'classic', label: {en: 'Classic bowls', pl: 'Klasyczne miski'}},
  {id: 'steel', label: {en: 'Steel bowls', pl: 'Stalowe miski'}, reward: true},
  {id: 'gold', label: {en: 'Golden bowls', pl: 'Złote miski'}, reward: true},
];

export function defaultRoom(): RoomConfig {
  return {
    floor: {style: 'wood', color: '#c08a55'},
    wall: {style: 'paint', color: '#e9e4f5'},
    decorations: [
      {id: 'window', x: 0.22, y: 0.42, s: 1},
      {id: 'plant', x: 0.08, y: 0.8, s: 1},
    ],
    bowls: {style: 'classic', food: 0.62, water: 0.74},
  };
}

/** Where a decoration goes when added: wall items up on the wall, the rest on the floor. */
export function defaultPlacement(id: DecorationId): PlacedDecoration {
  const onWall: Partial<Record<DecorationId, number>> = {
    frame: 0.36, window: 0.42, shelf: 0.36, clock: 0.3, neonSign: 0.3, discoBall: 0.22, homelabPoster: 0.4, aquarium: 0.62,
  };
  return {id, x: 0.3 + Math.random() * 0.4, y: onWall[id] ?? 0.8, s: 1};
}

/* ------------------------------------------------------------------ surfaces ------------------------------------- */

/**
 * The wall (0..floorTop) and floor (floorTop..h) of a stage w×h, as SVG with its own patterns. `uid` keeps
 * pattern ids apart between widgets.
 */
export function renderSurfaces(room: RoomConfig, w: number, h: number, floorTop: number, uid: string, u: number): string {
  const wallColor = room.wall.color, floorColor = room.floor.color;
  const wallId = `${uid}-wall`, floorId = `${uid}-floor`;
  const floorH = h - floorTop;
  const p = (id: string, pw: number, ph: number, body: string) =>
    `<pattern id="${id}" patternUnits="userSpaceOnUse" width="${pw.toFixed(2)}" height="${ph.toFixed(2)}">${body}</pattern>`;
  let wall: string;
  switch (room.wall.style) {
    case 'stripes':
      wall = p(wallId, 22 * u, 22 * u, `<rect width="${22 * u}" height="${22 * u}" fill="${wallColor}"/><rect width="${8 * u}" height="${22 * u}" fill="${shade(wallColor, -0.1)}"/>`);
      break;
    case 'bricks': {
      const bw = 24 * u, bh = 10 * u, mortar = mix(wallColor, '#f2e6dc', 0.7);
      wall = p(wallId, bw, bh * 2, `<rect width="${bw}" height="${bh * 2}" fill="${mortar}"/>
        <rect x="${u}" y="${u * 0.5}" width="${bw - 2 * u}" height="${bh - u}" rx="${u}" fill="${wallColor}"/>
        <rect x="${-bw / 2 + u}" y="${bh + u * 0.5}" width="${bw - 2 * u}" height="${bh - u}" rx="${u}" fill="${shade(wallColor, -0.06)}"/>
        <rect x="${bw / 2 + u}" y="${bh + u * 0.5}" width="${bw - 2 * u}" height="${bh - u}" rx="${u}" fill="${shade(wallColor, -0.06)}"/>`);
      break;
    }
    case 'panels':
      wall = p(wallId, 18 * u, 200 * u, `<rect width="${18 * u}" height="${200 * u}" fill="${wallColor}"/>
        <rect x="${17 * u}" width="${u}" height="${200 * u}" fill="${shade(wallColor, -0.2)}"/>
        <rect x="${u}" width="${2 * u}" height="${200 * u}" fill="${mix(wallColor, '#fff', 0.2)}"/>`);
      break;
    case 'bones':
      wall = p(wallId, 34 * u, 30 * u, `<rect width="${34 * u}" height="${30 * u}" fill="${wallColor}"/>
        <g fill="${mix(wallColor, '#ffffff', 0.55)}" transform="translate(${9 * u} ${8 * u}) rotate(-25) scale(${u * 0.45})">${BONE}</g>
        <g fill="${shade(wallColor, -0.08)}" transform="translate(${26 * u} ${23 * u}) rotate(25) scale(${u * 0.45})">${BONE}</g>`);
      break;
    case 'nightSky': {
      let stars = '';
      for (let i = 0; i < 14; i++) {
        const x = ((i * 37) % 60) * u, y = ((i * 53) % 46) * u, r = (0.35 + (i % 3) * 0.3) * u;
        stars += `<circle cx="${x}" cy="${y}" r="${r}" fill="#fff" opacity="${0.5 + (i % 2) * 0.4}"/>`;
      }
      wall = p(wallId, 60 * u, 46 * u, `<rect width="${60 * u}" height="${46 * u}" fill="${wallColor}"/>${stars}`);
      break;
    }
    case 'serverRoom': {
      const rw = 30 * u, rh = 60 * u;
      let leds = '';
      for (let row = 0; row < 8; row++) {
        leds += `<rect x="${3 * u}" y="${(4 + row * 7) * u}" width="${24 * u}" height="${5 * u}" rx="${u * 0.6}" fill="${shade(wallColor, 0.08)}"/>`
          + `<circle cx="${7 * u}" cy="${(6.5 + row * 7) * u}" r="${0.9 * u}" fill="${row % 3 === 0 ? '#22c55e' : row % 3 === 1 ? '#38bdf8' : '#f59e0b'}" class="room-blink" style="animation-delay:${(row * 0.37) % 2}s"/>`
          + `<rect x="${11 * u}" y="${(5.8 + row * 7) * u}" width="${12 * u}" height="${1.4 * u}" fill="${shade(wallColor, 0.2)}"/>`;
      }
      wall = p(wallId, rw, rh, `<rect width="${rw}" height="${rh}" fill="${wallColor}"/>${leds}`);
      break;
    }
    case 'garden':
      wall = p(wallId, 40 * u, 200 * u, `<rect width="${40 * u}" height="${200 * u}" fill="${wallColor}"/>`);
      break;
    default:
      wall = p(wallId, 10, 10, `<rect width="10" height="10" fill="${wallColor}"/>`);
  }
  let floor: string;
  switch (room.floor.style) {
    case 'tiles':
    case 'goldTiles': {
      const t = 22 * u, line = room.floor.style === 'goldTiles' ? '#b7791f' : shade(floorColor, -0.18);
      floor = p(floorId, t, t, `<rect width="${t}" height="${t}" fill="${floorColor}"/><path d="M0 0H${t}M0 0V${t}" stroke="${line}" stroke-width="${u * 0.8}"/>`
        + (room.floor.style === 'goldTiles' ? `<path d="M${t * 0.2} ${t * 0.25}L${t * 0.45} ${t * 0.15}" stroke="#fff6c8" stroke-width="${u}" stroke-linecap="round"/>` : ''));
      break;
    }
    case 'checker': {
      const t = 14 * u;
      floor = p(floorId, t * 2, t * 2, `<rect width="${t * 2}" height="${t * 2}" fill="${floorColor}"/><rect width="${t}" height="${t}" fill="#f4f1ea"/><rect x="${t}" y="${t}" width="${t}" height="${t}" fill="#f4f1ea"/>`);
      break;
    }
    case 'carpet':
      floor = p(floorId, 6 * u, 6 * u, `<rect width="${6 * u}" height="${6 * u}" fill="${floorColor}"/><circle cx="${2 * u}" cy="${2 * u}" r="${0.7 * u}" fill="${shade(floorColor, -0.08)}"/><circle cx="${5 * u}" cy="${4.5 * u}" r="${0.6 * u}" fill="${mix(floorColor, '#fff', 0.15)}"/>`);
      break;
    case 'concrete':
      floor = p(floorId, 40 * u, 30 * u, `<rect width="${40 * u}" height="${30 * u}" fill="${floorColor}"/><circle cx="${8 * u}" cy="${6 * u}" r="${u}" fill="${shade(floorColor, -0.1)}"/><circle cx="${28 * u}" cy="${19 * u}" r="${0.7 * u}" fill="${shade(floorColor, -0.12)}"/><circle cx="${18 * u}" cy="${25 * u}" r="${0.5 * u}" fill="${mix(floorColor, '#fff', 0.2)}"/>`);
      break;
    case 'grass': {
      let blades = '';
      for (let i = 0; i < 10; i++) {
        const x = (i * 4.1) * u, hgt = (3 + (i % 3)) * u;
        blades += `<path d="M${x} ${8 * u}l${u} ${-hgt}l${u} ${hgt}z" fill="${i % 2 ? shade(floorColor, -0.15) : mix(floorColor, '#fff', 0.15)}"/>`;
      }
      floor = p(floorId, 40 * u, 8 * u, `<rect width="${40 * u}" height="${8 * u}" fill="${floorColor}"/>${blades}`);
      break;
    }
    case 'marble':
      floor = p(floorId, 60 * u, 40 * u, `<rect width="${60 * u}" height="${40 * u}" fill="${floorColor}"/>
        <path d="M0 ${10 * u}C${15 * u} ${6 * u} ${25 * u} ${18 * u} ${60 * u} ${12 * u}M${10 * u} ${40 * u}C${20 * u} ${28 * u} ${40 * u} ${32 * u} ${55 * u} ${22 * u}" stroke="${shade(floorColor, -0.15)}" stroke-width="${u * 0.6}" fill="none"/>
        <path d="M${30 * u} 0V${40 * u}M0 ${20 * u}H${60 * u}" stroke="${shade(floorColor, -0.08)}" stroke-width="${u * 0.5}"/>`);
      break;
    default: {
      // Wooden boards.
      const bw = 50 * u, bh = 9 * u;
      floor = p(floorId, bw, bh * 2, `<rect width="${bw}" height="${bh * 2}" fill="${floorColor}"/>
        <rect y="${bh}" width="${bw}" height="${bh}" fill="${shade(floorColor, -0.06)}"/>
        <path d="M0 0H${bw}M0 ${bh}H${bw}M${bw * 0.6} 0V${bh}M${bw * 0.15} ${bh}V${bh * 2}" stroke="${shade(floorColor, -0.25)}" stroke-width="${u * 0.5}"/>`);
    }
  }
  const garden = room.wall.style === 'garden'
    ? `<path d="M0 ${floorTop * 0.75}C${w * 0.3} ${floorTop * 0.6} ${w * 0.6} ${floorTop * 0.85} ${w} ${floorTop * 0.7}L${w} ${floorTop}L0 ${floorTop}Z" fill="#7cc35b"/>
      ${Array.from({length: Math.ceil(w / (12 * u))}, (_, i) => `<path d="M${i * 12 * u + 2 * u} ${floorTop}V${floorTop - 26 * u}l${3 * u} ${-3 * u}l${3 * u} ${3 * u}V${floorTop}Z" fill="#f4ede1" stroke="#c9b8a0" stroke-width="${u * 0.4}"/>`).join('')}
      <rect y="${floorTop - 20 * u}" width="${w}" height="${2.5 * u}" fill="#e8dcc8"/><rect y="${floorTop - 10 * u}" width="${w}" height="${2.5 * u}" fill="#e8dcc8"/>
      <circle cx="${w * 0.82}" cy="${floorTop * 0.22}" r="${12 * u}" fill="#ffe27a"/>`
    : '';
  const skirting = room.wall.style === 'garden' ? '' : `<rect y="${floorTop - 4 * u}" width="${w}" height="${4 * u}" fill="${shade(wallColor, -0.25)}"/>`;
  return `<defs>${wall}${floor}</defs>
    <rect width="${w}" height="${floorTop}" fill="url(#${wallId})"/>${garden}${skirting}
    <rect y="${floorTop}" width="${w}" height="${floorH}" fill="url(#${floorId})"/>
    <rect y="${floorTop}" width="${w}" height="${floorH}" fill="url(#${uid}-floorShade)"/>
    <defs><linearGradient id="${uid}-floorShade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000" stop-opacity=".18"/><stop offset=".35" stop-color="#000" stop-opacity="0"/></linearGradient></defs>`;
}

const BONE = '<path d="M-8 -2.6L8 -2.6C8.5 -7 14 -8 15 -4C15.6 -2 14.2 -0.6 13.6 0C14.2 0.6 15.6 2 15 4C14 8 8.5 7 8 2.6L-8 2.6C-8.5 7 -14 8 -15 4C-15.6 2 -14.2 0.6 -13.6 0C-14.2 -0.6 -15.6 -2 -15 -4C-14 -8 -8.5 -7 -8 -2.6Z"/>';

/* ------------------------------------------------------------------ decorations ---------------------------------- */

const OUT = 'stroke="#2a1a12" stroke-opacity=".55" stroke-width="0.8" stroke-linejoin="round"';

/** A decoration's drawing in room units, the middle of its base at 0,0. */
export function decorationArt(id: DecorationId): string {
  switch (id) {
    case 'plant':
      return `<path d="M-9 0L-11 -18H11L9 0Z" fill="#d9774a" ${OUT}/><rect x="-12" y="-21" width="24" height="5" rx="2" fill="#e88b5c" ${OUT}/>
        <path d="M0 -21C-2 -32 -12 -38 -18 -36C-12 -32 -6 -28 0 -21Z" fill="#3f9d4b" ${OUT}/>
        <path d="M0 -21C2 -34 12 -42 19 -40C13 -34 7 -28 0 -21Z" fill="#52b85d" ${OUT}/>
        <path d="M0 -21C-1 -38 -2 -48 2 -56C5 -46 4 -34 0 -21Z" fill="#46a852" ${OUT}/>
        <path d="M0 -21C-6 -28 -16 -26 -20 -22C-13 -21 -7 -20 0 -21Z" fill="#368a42" ${OUT}/>`;
    case 'frame':
      return `<rect x="-17" y="-30" width="34" height="28" rx="1.5" fill="#a0642c" ${OUT}/><rect x="-14" y="-27" width="28" height="22" fill="#bfe3f5"/>
        <path d="M-14 -5L-6 -14L0 -9L6 -16L14 -7V-5Z" fill="#7cc35b"/>
        <circle cx="8" cy="-21" r="3" fill="#ffd166"/><path d="M-7 -12C-7 -16 -3 -17 -2 -14C0 -17 3 -15 2 -12L-1 -9Z" fill="#c8843f"/>`;
    case 'window':
      return `<rect x="-22" y="-48" width="44" height="48" rx="2" fill="#f4f1ea" ${OUT}/><rect x="-19" y="-45" width="38" height="42" fill="#9fd8f5"/>
        <circle cx="10" cy="-34" r="5" fill="#ffe27a"/><path d="M-19 -14C-10 -20 0 -12 19 -18V-3H-19Z" fill="#7cc35b"/>
        <path d="M-15 -36C-13 -39 -9 -39 -8 -37C-6 -39 -2 -38 -2 -35Z" fill="#fff"/>
        <path d="M0 -45V-3M-19 -24H19" stroke="#f4f1ea" stroke-width="3"/><rect x="-25" y="-3" width="50" height="4" rx="1" fill="#e5ded2" ${OUT}/>`;
    case 'lamp':
      return `<ellipse cy="-1" rx="10" ry="2.5" fill="#3b3b44" ${OUT}/><rect x="-1.5" y="-66" width="3" height="65" fill="#4b4b55"/>
        <path d="M-13 -64L-8 -82H8L13 -64Z" fill="#ffd38a" ${OUT}/><ellipse cy="-64" rx="13" ry="2" fill="#fff1c9"/>
        <path d="M-13 -64L-30 -10H30L13 -64Z" fill="#fff3c4" opacity=".18"/>`;
    case 'dogBed':
      return `<path d="M-32 0C-34 -6 -32 -14 -24 -16C-12 -19 12 -19 24 -16C32 -14 34 -6 32 0Z" fill="#8b5cf6" ${OUT}/>
        <path d="M-25 -4C-24 -10 -16 -12 0 -12C16 -12 24 -10 25 -4Z" fill="#c4b5fd"/>
        <path d="M-20 -14C-20 -17 20 -17 20 -14" stroke="#6d28d9" stroke-width="1.2" fill="none"/>`;
    case 'rug':
      return `<ellipse cy="-4" rx="42" ry="7" fill="#e5484d" ${OUT}/><ellipse cy="-4" rx="32" ry="4.8" fill="#ffd166"/><ellipse cy="-4" rx="20" ry="2.8" fill="#4cc9f0"/>`;
    case 'shelf':
      return `<rect x="-26" y="-4" width="52" height="4" fill="#a0642c" ${OUT}/>
        <rect x="-22" y="-24" width="6" height="20" fill="#e5484d" ${OUT}/><rect x="-15" y="-22" width="5" height="18" fill="#3a86ff" ${OUT}/>
        <rect x="-9" y="-25" width="7" height="21" fill="#22c55e" ${OUT}/><rect x="-1" y="-21" width="5" height="17" fill="#f59e0b" ${OUT}/>
        <path d="M6 -4L12 -22L17 -20L11 -4Z" fill="#8b5cf6" ${OUT}/><circle cx="20" cy="-9" r="5" fill="#d9e84b" ${OUT}/>`;
    case 'clock':
      return `<circle cy="-14" r="13" fill="#f4f1ea" ${OUT}/><circle cy="-14" r="10.5" fill="#fff" stroke="#e5484d" stroke-width="1.6"/>
        <path d="M0 -14V-21M0 -14L5 -11" stroke="#2a1a12" stroke-width="1.4" stroke-linecap="round" class="room-clock"/><circle cy="-14" r="1.2" fill="#2a1a12"/>`;
    case 'serverRack': {
      let units = '';
      for (let i = 0; i < 8; i++) {
        units += `<rect x="-14" y="${-76 + i * 9}" width="28" height="7" rx="1" fill="#2d3340"/>`
          + `<circle cx="-10" cy="${-72.5 + i * 9}" r="1.1" fill="${['#22c55e', '#38bdf8', '#f59e0b'][i % 3]}" class="room-blink" style="animation-delay:${(i * 0.31) % 1.6}s"/>`
          + `<rect x="-6" y="${-73.5 + i * 9}" width="16" height="2" fill="#4b5363"/>`;
      }
      return `<rect x="-18" y="-80" width="36" height="80" rx="2" fill="#1a1d24" ${OUT}/>${units}<rect x="-18" y="-80" width="36" height="3" fill="#3b4250"/>`;
    }
    case 'neonSign':
      return `<rect x="-38" y="-22" width="76" height="22" rx="5" fill="#1b1033" ${OUT}/>
        <text y="-6" text-anchor="middle" font-size="13" font-weight="900" letter-spacing="1.5" fill="#ffd6f7" stroke="#ff4fd8" stroke-width=".8"
          font-family="ui-rounded, system-ui, sans-serif" class="room-neon">HOMELAB</text>`;
    case 'aquarium':
      return `<rect x="-30" y="-6" width="60" height="6" fill="#4b4b55" ${OUT}/><rect x="-28" y="-42" width="56" height="36" rx="2" fill="#7dd3fc" fill-opacity=".75" ${OUT}/>
        <path d="M-28 -12C-20 -16 -10 -10 0 -13C10 -16 20 -11 28 -14V-6H-28Z" fill="#fcd9a8"/>
        <path d="M-20 -6C-21 -14 -18 -22 -16 -26M-12 -6C-11 -12 -13 -18 -10 -22" stroke="#22a35a" stroke-width="2" fill="none"/>
        <g class="room-fish"><path d="M6 -28C9 -31 14 -31 16 -28C14 -25 9 -25 6 -28ZM6 -28L2 -31L2 -25Z" fill="#f97316"/></g>
        <g class="room-fish room-fish-2"><path d="M-6 -20C-4 -22 0 -22 2 -20C0 -18 -4 -18 -6 -20ZM2 -20L5 -22L5 -18Z" fill="#facc15"/></g>
        <circle cx="16" cy="-36" r="1.2" fill="#fff" opacity=".8"/><circle cx="18" cy="-31" r=".8" fill="#fff" opacity=".8"/>`;
    case 'trophyCabinet':
      return `<rect x="-25" y="-70" width="50" height="70" rx="2" fill="#7a4a28" ${OUT}/><rect x="-21" y="-66" width="42" height="62" fill="#e8f4fb" fill-opacity=".6"/>
        <rect x="-21" y="-36" width="42" height="2.5" fill="#7a4a28"/>
        <g transform="translate(-9 -40)">${CUP('#f5b42a')}</g><g transform="translate(9 -40)">${CUP('#c9ced6')}</g><g transform="translate(0 -8)">${CUP('#c46a2b')}</g>`;
    case 'fireplace':
      return `<rect x="-36" y="-58" width="72" height="58" fill="#b45c48" ${OUT}/><rect x="-40" y="-62" width="80" height="6" fill="#8a4a3a" ${OUT}/>
        <path d="M-22 0V-30C-22 -42 22 -42 22 -30V0Z" fill="#2a1a12"/>
        <path d="M-14 0C-16 -10 -8 -14 -10 -24C-4 -18 -2 -12 0 -20C4 -12 8 -16 10 -26C14 -16 16 -8 14 0Z" fill="#f97316" class="room-flame"/>
        <path d="M-7 0C-8 -6 -3 -8 -4 -14C0 -10 2 -12 4 -17C7 -10 8 -5 7 0Z" fill="#ffd166" class="room-flame room-flame-2"/>
        <rect x="-18" y="-3" width="36" height="3" rx="1.5" fill="#6b3a22"/>`;
    case 'doghouse':
      return `<path d="M-32 0V-34L0 -58L32 -34V0Z" fill="#c4793a" ${OUT}/><path d="M-38 -32L0 -62L38 -32L34 -28L0 -54L-34 -28Z" fill="#e5484d" ${OUT}/>
        <path d="M-12 0V-18C-12 -28 12 -28 12 -18V0Z" fill="#3a2418"/>
        <rect x="-14" y="-44" width="28" height="8" rx="2" fill="#f4f1ea" ${OUT}/><text y="-38" text-anchor="middle" font-size="6" font-weight="800" fill="#7a3e25" font-family="system-ui">DOG</text>
        <path d="M-32 -12H32M-32 -24H32" stroke="#a0642c" stroke-width=".8"/>`;
    case 'discoBall': {
      let tiles = '';
      for (let i = 0; i < 16; i++) {
        const a = (i % 4) * 5.5 - 8, b = Math.floor(i / 4) * 5.5 - 8;
        tiles += `<rect x="${a}" y="${b - 10}" width="5" height="5" fill="${['#e5e7eb', '#a5b4fc', '#f9a8d4', '#fde68a'][(i * 3) % 4]}"/>`;
      }
      return `<path d="M0 -30V-60" stroke="#6b7280" stroke-width="0.8"/><g class="room-disco"><circle cy="-20" r="11" fill="#d1d5db" ${OUT}/>
        <g clip-path="circle(11px at 0 -10px)" transform="translate(0 -10)">${tiles}</g></g>
        <circle cx="-4" cy="-24" r="2" fill="#fff" class="room-blink"/>`;
    }
    case 'homelabPoster':
      return `<rect x="-20" y="-48" width="40" height="48" rx="1" fill="#2d1b4e" ${OUT}/>
        <g transform="translate(0 -26)">${renderMesh(dogHead(GOLD), rotation(-0.15, -0.5, 0), 1.05, '#2a0b05')}</g>
        <text y="-5" text-anchor="middle" font-size="5" font-weight="900" letter-spacing=".6" fill="#ffd23a" font-family="system-ui">HOMELAB UI</text>`;
  }
}

const CUP = (c: string) => `<path d="M-6 -16H6L4 -9C3 -6 -3 -6 -4 -9Z" fill="${c}" ${OUT}/><rect x="-1" y="-6" width="2" height="3" fill="${c}"/><rect x="-4" y="-3" width="8" height="3" fill="${c}" ${OUT}/>`;

/* ------------------------------------------------------------------ bowls ---------------------------------------- */

const BOWL_COLORS: Record<BowlStyle, {food: string; water: string; rim: string}> = {
  classic: {food: '#e5484d', water: '#3a86ff', rim: '#ffffff'},
  steel: {food: '#aab2bd', water: '#aab2bd', rim: '#e5e9ee'},
  gold: {food: '#f5b42a', water: '#f5b42a', rim: '#fff3c4'},
};

/** A bowl with what is left in it (0..1), base at 0,0, about 28 room units wide. */
export function bowlArt(kind: 'food' | 'water', style: BowlStyle, level: number): string {
  const c = BOWL_COLORS[style];
  const body = kind === 'food' ? c.food : c.water;
  const fill = Math.max(0, Math.min(1, level));
  let content = '';
  if (kind === 'food' && fill > 0.02) {
    const top = -6 - fill * 5;
    let kibble = '';
    for (let i = 0; i < Math.round(4 + fill * 10); i++) {
      const x = -9 + ((i * 7) % 19), y = top + 2 + ((i * 3) % 4) * 0.9;
      kibble += `<circle cx="${x}" cy="${y.toFixed(1)}" r="${(1.6 + (i % 2) * 0.5).toFixed(1)}" fill="${i % 3 ? '#a0642c' : '#c4793a'}"/>`;
    }
    content = `<path d="M-11 -6C-10 ${top} 10 ${top} 11 -6Z" fill="#8b5a2b"/>${kibble}`;
  } else if (kind === 'water' && fill > 0.02) {
    const top = -6 - fill * 3.5;
    content = `<ellipse cy="${top.toFixed(1)}" rx="${(9 + fill * 2).toFixed(1)}" ry="2.2" fill="#7dd3fc"/><ellipse cx="-3" cy="${top.toFixed(1)}" rx="3" ry=".8" fill="#fff" opacity=".7"/>`;
  }
  return `${content}<path d="M-14 -7H14L11 0H-11Z" fill="${body}" ${OUT}/><ellipse cy="-7" rx="14" ry="2.6" fill="none" stroke="${c.rim}" stroke-width="1.4"/>
    ${style === 'classic' ? `<path d="M-3 -4.5C-3 -5.5 -1.5 -5.8 -1 -4.8C-0.5 -5.8 1 -5.5 1 -4.5L-1 -2.8Z" fill="#fff" opacity=".85" transform="translate(1 0)"/>` : ''}
    ${style !== 'classic' ? `<path d="M-10 -5.5H-4" stroke="#fff" stroke-width="1" opacity=".7" stroke-linecap="round"/>` : ''}`;
}

/** Levels drop by these shares per hour; the server uses the same rates. */
export const BOWL_RATES = {food: 0.022, water: 0.035};
