import {Label} from './breeds';

/**
 * How the dog is drawn. Every style uses the same skeleton, animations and look (breed, coat, markings, gear),
 * so a dog can switch style without losing anything. 2D styles draw the layered illustration in different ways;
 * 3D styles build a model from the same silhouettes and render it with three.js.
 */
export type DogStyleId = 'sticker' | 'detailed' | 'sketch' | 'watercolor' | 'lowpoly' | 'vinyl' | 'toon' | 'pixel';

export interface DogStyle {
  id: DogStyleId;
  label: Label;
  description: Label;
  kind: '2d' | '3d';
}

export const DOG_STYLES: DogStyle[] = [
  {id: 'sticker', kind: '2d', label: {en: 'Sticker', pl: 'Naklejka'},
    description: {en: 'Flat colours and a white outline, the classic look.', pl: 'Płaskie kolory i biały obrys, klasyczny wygląd.'}},
  {id: 'detailed', kind: '2d', label: {en: 'Detailed illustration', pl: 'Szczegółowa ilustracja'},
    description: {en: 'Soft shading, fur strokes and glossy eyes.', pl: 'Miękkie cieniowanie, kreski sierści i błyszczące oczy.'}},
  {id: 'sketch', kind: '2d', label: {en: 'Pencil sketch', pl: 'Szkic ołówkiem'},
    description: {en: 'Hand-drawn lines on paper with pencil hatching.', pl: 'Odręczne linie na papierze i kreskowanie ołówkiem.'}},
  {id: 'watercolor', kind: '2d', label: {en: 'Watercolour', pl: 'Akwarela'},
    description: {en: 'Soft washes of paint with darker edges.', pl: 'Miękkie plamy farby z ciemniejszymi brzegami.'}},
  {id: 'lowpoly', kind: '3d', label: {en: 'Low-poly 3D', pl: 'Low-poly 3D'},
    description: {en: 'A faceted 3D model, like the HomeLab UI logo.', pl: 'Fasetowany model 3D, jak logo HomeLab UI.'}},
  {id: 'vinyl', kind: '3d', label: {en: 'Vinyl toy 3D', pl: 'Winylowa figurka 3D'},
    description: {en: 'A smooth, glossy collectible figure.', pl: 'Gładka, błyszcząca figurka kolekcjonerska.'}},
  {id: 'toon', kind: '3d', label: {en: 'Cartoon 3D', pl: 'Kreskówka 3D'},
    description: {en: 'Cel-shaded 3D with ink outlines.', pl: 'Cieniowanie jak w kreskówce, z czarnym konturem.'}},
  {id: 'pixel', kind: '3d', label: {en: 'Pixel art', pl: 'Pixel art'},
    description: {en: 'A retro game sprite, rendered from the 3D model.', pl: 'Sprite z retro gry, renderowany z modelu 3D.'}},
];

export const DOG_STYLE_IDS = DOG_STYLES.map(s => s.id);

export function findStyle(id: string | undefined): DogStyle {
  return DOG_STYLES.find(s => s.id === id) ?? DOG_STYLES[0];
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
    case 'detailed': return 'url(#ci-style-detailed)';
    case 'sketch': return 'url(#ci-style-sketch)';
    case 'watercolor': return 'url(#ci-style-watercolor)';
    case 'vinyl':
    case 'lowpoly': return 'url(#ci-style-plastic)';
    case 'toon': return 'url(#ci-style-toon)';
    case 'pixel': return 'url(#ci-style-pixel)';
    default: return null;
  }
}
