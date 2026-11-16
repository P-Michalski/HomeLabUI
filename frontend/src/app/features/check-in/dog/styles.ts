import {Label} from './breeds';

/**
 * How the dog is drawn. Every style is the same model (see dog-rig.ts) seen from the same angle, painted
 * differently, so a dog can switch style without losing anything. It is all flat SVG: outlines, gradients,
 * patterns and painted-on facets or fur strokes give the feeling of depth, with no 3D rendering.
 */
export type DogStyleId = 'sticker' | 'detailed' | 'realistic' | 'toon' | 'comic' | 'clay' | 'lowpoly' | 'papercut' | 'watercolor'
  | 'sketch' | 'pixel';

export interface DogStyle {
  id: DogStyleId;
  label: Label;
  description: Label;
  /** Looks three-dimensional (drawn in 2D). */
  depth?: boolean;
}

export const DOG_STYLES: DogStyle[] = [
  {id: 'sticker', label: {en: 'Sticker', pl: 'Naklejka'},
    description: {en: 'Flat colours and a white border, the classic look.', pl: 'Płaskie kolory i biała obwódka, klasyczny wygląd.'}},
  {id: 'detailed', label: {en: 'Detailed illustration', pl: 'Szczegółowa ilustracja'},
    description: {en: 'Soft shading, fur strokes and glossy eyes.', pl: 'Miękkie cieniowanie, kreski sierści i błyszczące oczy.'}},
  {id: 'realistic', depth: true, label: {en: 'Soft fur', pl: 'Miękkie futro'},
    description: {en: 'The most detailed: a bristly coat, deep shading, whiskers and lifelike eyes.',
      pl: 'Najbardziej szczegółowy: puszysta sierść, głębokie cienie, wąsy i żywe oczy.'}},
  {id: 'toon', depth: true, label: {en: 'Cartoon', pl: 'Kreskówka'},
    description: {en: 'Hard cel shading and ink outlines.', pl: 'Twarde cienie jak w kreskówce i czarny kontur.'}},
  {id: 'comic', label: {en: 'Comic book', pl: 'Komiks'},
    description: {en: 'Bold ink and halftone dots, straight from a printed page.', pl: 'Gruby tusz i raster z kropek, prosto z drukowanej strony.'}},
  {id: 'clay', depth: true, label: {en: 'Clay figure', pl: 'Plastelinowa figurka'},
    description: {en: 'Rounded, lit like a little figure of clay or vinyl.', pl: 'Zaokrąglona i oświetlona jak figurka z plasteliny lub winylu.'}},
  {id: 'lowpoly', depth: true, label: {en: 'Low-poly', pl: 'Low-poly'},
    description: {en: 'Faceted like the HomeLab UI logo.', pl: 'Fasetowany jak logo HomeLab UI.'}},
  {id: 'papercut', depth: true, label: {en: 'Paper cut-out', pl: 'Wycinanka'},
    description: {en: 'Layers of cut paper, each casting a little shadow.', pl: 'Warstwy wyciętego papieru, każda rzuca mały cień.'}},
  {id: 'watercolor', label: {en: 'Watercolour', pl: 'Akwarela'},
    description: {en: 'Soft washes of paint with darker edges.', pl: 'Miękkie plamy farby z ciemniejszymi brzegami.'}},
  {id: 'sketch', label: {en: 'Pencil sketch', pl: 'Szkic ołówkiem'},
    description: {en: 'Hand-drawn lines on paper with pencil hatching.', pl: 'Odręczne linie na papierze i kreskowanie ołówkiem.'}},
  {id: 'pixel', label: {en: 'Pixel art', pl: 'Pixel art'},
    description: {en: 'A retro game sprite.', pl: 'Sprite z retro gry.'}},
];

export const DOG_STYLE_IDS = DOG_STYLES.map(s => s.id);

/** Styles that existed before, mapped to the closest one now. */
const RENAMED: Record<string, DogStyleId> = {vinyl: 'clay'};

export function findStyle(id: string | undefined): DogStyle {
  const known = id && RENAMED[id] ? RENAMED[id] : id;
  return DOG_STYLES.find(s => s.id === known) ?? DOG_STYLES[0];
}

/**
 * SVG filters that give drawn toys (and other flat art next to the dog) the look of a style. Placed once per
 * stage SVG; referenced as url(#ci-style-<id>).
 */
export const STYLE_FILTERS = `
  <filter id="ci-style-detailed" x="-10%" y="-10%" width="120%" height="120%">
    <feMorphology in="SourceAlpha" operator="dilate" radius="0.7" result="grown"/>
    <feFlood flood-color="#3a2416" flood-opacity=".7"/><feComposite in2="grown" operator="in" result="line"/>
    <feMerge><feMergeNode in="line"/><feMergeNode in="SourceGraphic"/></feMerge>
  </filter>
  <filter id="ci-style-sketch" x="-10%" y="-10%" width="120%" height="120%">
    <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="3" result="noise"/>
    <feDisplacementMap in="SourceGraphic" in2="noise" scale="2.2" xChannelSelector="R" yChannelSelector="G" result="wobbly"/>
    <feColorMatrix in="wobbly" type="saturate" values="0.45" result="pale"/>
    <feMorphology in="SourceAlpha" operator="dilate" radius="0.9" result="grown"/>
    <feComposite in="grown" in2="SourceAlpha" operator="out" result="edge"/>
    <feDisplacementMap in="edge" in2="noise" scale="2.6" xChannelSelector="G" yChannelSelector="R" result="edgeWobble"/>
    <feFlood flood-color="#2b2b2b"/><feComposite in2="edgeWobble" operator="in" result="pencil"/>
    <feMerge><feMergeNode in="pale"/><feMergeNode in="pencil"/></feMerge>
  </filter>
  <filter id="ci-style-watercolor" x="-10%" y="-10%" width="120%" height="120%">
    <feTurbulence type="fractalNoise" baseFrequency="0.05" numOctaves="3" seed="7" result="noise"/>
    <feDisplacementMap in="SourceGraphic" in2="noise" scale="3" xChannelSelector="R" yChannelSelector="G" result="wash"/>
    <feGaussianBlur in="wash" stdDeviation="0.6" result="soft"/>
    <feMorphology in="SourceAlpha" operator="erode" radius="1" result="inner"/>
    <feComposite in="SourceAlpha" in2="inner" operator="out" result="rim"/>
    <feGaussianBlur in="rim" stdDeviation="0.7" result="rimSoft"/>
    <feFlood flood-color="#3a2a40" flood-opacity=".28"/><feComposite in2="rimSoft" operator="in" result="edge"/>
    <feComponentTransfer in="soft" result="light"><feFuncA type="linear" slope=".9"/></feComponentTransfer>
    <feMerge><feMergeNode in="light"/><feMergeNode in="edge"/></feMerge>
  </filter>
  <filter id="ci-style-plastic" x="-10%" y="-10%" width="120%" height="120%">
    <feGaussianBlur in="SourceAlpha" stdDeviation="1.6" result="bump"/>
    <feSpecularLighting in="bump" surfaceScale="3" specularConstant=".8" specularExponent="22" lighting-color="#ffffff" result="spec">
      <feDistantLight azimuth="225" elevation="45"/>
    </feSpecularLighting>
    <feComposite in="spec" in2="SourceAlpha" operator="in" result="shine"/>
    <feComposite in="SourceGraphic" in2="shine" operator="arithmetic" k1="0" k2="1" k3=".55" k4="0"/>
  </filter>
  <filter id="ci-style-toon" x="-10%" y="-10%" width="120%" height="120%">
    <feComponentTransfer in="SourceGraphic" result="flat">
      <feFuncR type="discrete" tableValues="0 .25 .5 .75 1"/><feFuncG type="discrete" tableValues="0 .25 .5 .75 1"/>
      <feFuncB type="discrete" tableValues="0 .25 .5 .75 1"/>
    </feComponentTransfer>
    <feMorphology in="SourceAlpha" operator="dilate" radius="1.1" result="grown"/>
    <feFlood flood-color="#111"/><feComposite in2="grown" operator="in" result="ink"/>
    <feMerge><feMergeNode in="ink"/><feMergeNode in="flat"/></feMerge>
  </filter>
  <filter id="ci-style-pixel" x="0" y="0" width="100%" height="100%">
    <feFlood x="1.5" y="1.5" width="1" height="1"/><feComposite width="4" height="4"/>
    <feTile result="grid"/><feComposite in="SourceGraphic" in2="grid" operator="in"/>
    <feMorphology operator="dilate" radius="2"/>
  </filter>`;

/** The filter a drawn toy gets in a style, if any. */
export function toyFilter(style: DogStyleId): string | null {
  switch (style) {
    case 'detailed':
    case 'realistic': return 'url(#ci-style-detailed)';
    case 'sketch': return 'url(#ci-style-sketch)';
    case 'watercolor': return 'url(#ci-style-watercolor)';
    case 'clay':
    case 'lowpoly': return 'url(#ci-style-plastic)';
    case 'toon':
    case 'comic': return 'url(#ci-style-toon)';
    case 'pixel': return 'url(#ci-style-pixel)';
    default: return null;
  }
}
