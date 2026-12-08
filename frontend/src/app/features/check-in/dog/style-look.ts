import {DogStyleId} from './styles';
import {mix} from './geometry';

/**
 * What a style changes about the drawing. The dog is the same model in every style; a style picks its outline,
 * its shading and the extras painted on top (fur strokes, facets, halftone dots), all with cheap SVG paint.
 */
export interface StyleLook {
  /** A filter over the whole dog, for the few styles that cannot do without one. */
  filter: 'sketch' | 'watercolor' | 'pixel' | null;
  /** Recolours the coat (a pencil sketch is pale). */
  tint(color: string): string;
  /** A border round the whole dog, like a sticker's. */
  halo: {color: string; width: number} | null;
  /** The contour line; `color` null draws it in a darker shade of the coat. */
  line: {color: string | null; width: number; opacity: number} | null;
  /** A soft dark rim where one part lies over another, 0 for none. */
  contact: number;
  /** Gradient stops shading each part from top to bottom. */
  shade: string;
  /** Hard bands of shade from a share of the part's height down (halftone dots, pencil hatching). */
  bands: {from: number; fill: string; opacity: number}[];
  /** How dark the legs on the far side get. */
  far: number;
  /** Round highlights on the big forms, 0 for none. */
  gloss: number;
  /** Eyes with an iris and a pupil instead of a dark bead. */
  richEyes: boolean;
  /** Flat sides and facets (low-poly). */
  facets: boolean;
  /** Fur strokes on each form, 0 for none. */
  fur: number;
  /** A bristly edge all round. */
  fuzz: boolean;
  /** Each part casts a shadow on what is behind it (cut paper), 0 for none. */
  layerShadow: number;
  whiskers: boolean;
}

const stops = (list: [number, string, number][]) =>
  list.map(([offset, color, opacity]) => `<stop offset="${offset}" stop-color="${color}" stop-opacity="${opacity}"/>`).join('');

/** The look of a style on a coat of a given lightness (0 black, 1 white). */
export function styleLook(style: DogStyleId, lightness: number): StyleLook {
  // Shade that suits the coat: cool on white, plain black on dark, warm otherwise.
  const dark = lightness > 0.78 ? '#55668a' : lightness < 0.25 ? '#000000' : '#3a1f10';
  const lift = lightness < 0.25 ? 1.7 : 1;
  const soft = (top: number, bottom: number) => stops([[0, '#ffffff', top * lift], [0.4, '#ffffff', 0], [0.52, dark, 0], [1, dark, bottom]]);
  const look: StyleLook = {
    filter: null, tint: c => c, halo: null, line: null, contact: 0, shade: soft(0.14, 0.2), bands: [], far: 0.26, gloss: 0,
    richEyes: false, facets: false, fur: 0, fuzz: false, layerShadow: 0, whiskers: false,
  };
  switch (style) {
    case 'sticker':
      look.halo = {color: '#ffffff', width: 4.6};
      look.line = {color: null, width: 1.2, opacity: 0.5};
      break;
    case 'detailed':
      look.line = {color: null, width: 1, opacity: 0.75};
      look.shade = stops([[0, '#ffffff', 0.22 * lift], [0.38, '#ffffff', 0], [0.5, dark, 0], [0.9, dark, 0.32], [1, dark, 0.24]]);
      look.contact = 0.12;
      look.fur = 5;
      look.richEyes = true;
      look.gloss = 0.16;
      break;
    case 'realistic':
      look.shade = stops([[0, '#ffffff', 0.26 * lift], [0.36, '#ffffff', 0], [0.48, dark, 0], [0.88, dark, 0.4], [1, dark, 0.3]]);
      look.contact = 0.16;
      look.fur = 11;
      look.fuzz = true;
      look.richEyes = true;
      look.whiskers = true;
      look.gloss = 0.12;
      look.far = 0.32;
      break;
    case 'sketch':
      look.filter = 'sketch';
      look.tint = c => mix(c, '#f6f2e8', 0.66);
      look.line = {color: '#2f2f33', width: 1.25, opacity: 0.9};
      look.shade = '';
      look.bands = [{from: 0.56, fill: 'hatch', opacity: 0.55}, {from: 0.8, fill: 'hatch2', opacity: 0.5}];
      look.far = 0.1;
      break;
    case 'watercolor':
      look.filter = 'watercolor';
      look.tint = c => mix(c, '#ffffff', 0.1);
      look.line = {color: null, width: 0.8, opacity: 0.3};
      look.shade = soft(0.2, 0.26);
      break;
    case 'clay':
      look.shade = stops([[0, '#ffffff', 0.3 * lift], [0.34, '#ffffff', 0], [0.5, dark, 0], [1, dark, 0.42]]);
      look.gloss = 0.5;
      look.contact = 0.14;
      look.far = 0.3;
      break;
    case 'lowpoly':
      look.facets = true;
      look.shade = stops([[0, '#ffffff', 0.06], [0.5, dark, 0], [1, dark, 0.16]]);
      break;
    case 'toon':
      look.line = {color: '#17130f', width: 1.9, opacity: 1};
      look.shade = stops([[0, '#ffffff', 0.2 * lift], [0.16, '#ffffff', 0.2 * lift], [0.16, '#ffffff', 0], [0.62, dark, 0], [0.62, dark, 0.26], [1, dark, 0.26]]);
      look.richEyes = true;
      break;
    case 'comic':
      look.line = {color: '#101014', width: 2.2, opacity: 1};
      look.shade = '';
      look.tint = c => mix(c, '#ffd23f', 0.06);
      look.bands = [{from: 0.5, fill: 'dots', opacity: 0.55}, {from: 0.74, fill: 'dots2', opacity: 0.75}];
      look.richEyes = true;
      break;
    case 'papercut':
      look.layerShadow = 0.3;
      look.shade = stops([[0, '#ffffff', 0.1 * lift], [0.5, '#ffffff', 0], [1, dark, 0.1]]);
      look.far = 0.2;
      break;
    case 'pixel':
      look.filter = 'pixel';
      look.line = {color: '#1d1a17', width: 1.7, opacity: 1};
      look.shade = stops([[0.56, dark, 0], [0.56, dark, 0.2], [1, dark, 0.2]]);
      break;
  }
  return look;
}

const FILTERS: Record<string, string> = {
  sketch: `<filter id="ID" x="-12%" y="-12%" width="124%" height="124%">
    <feTurbulence type="fractalNoise" baseFrequency="0.07" numOctaves="2" seed="3" result="noise"/>
    <feDisplacementMap in="SourceGraphic" in2="noise" scale="2.4" xChannelSelector="R" yChannelSelector="G"/>
  </filter>`,
  watercolor: `<filter id="ID" x="-12%" y="-12%" width="124%" height="124%">
    <feTurbulence type="fractalNoise" baseFrequency="0.05" numOctaves="3" seed="7" result="noise"/>
    <feDisplacementMap in="SourceGraphic" in2="noise" scale="3" xChannelSelector="R" yChannelSelector="G" result="wash"/>
    <feGaussianBlur in="wash" stdDeviation="0.6" result="soft"/>
    <feMorphology in="SourceAlpha" operator="erode" radius="1" result="inner"/>
    <feComposite in="SourceAlpha" in2="inner" operator="out" result="rim"/>
    <feGaussianBlur in="rim" stdDeviation="0.7" result="rimSoft"/>
    <feFlood flood-color="#3a2a40" flood-opacity=".28"/><feComposite in2="rimSoft" operator="in" result="edge"/>
    <feComponentTransfer in="soft" result="light"><feFuncA type="linear" slope=".9"/></feComponentTransfer>
    <feMerge><feMergeNode in="light"/><feMergeNode in="edge"/></feMerge>
  </filter>`,
  pixel: `<filter id="ID" x="0" y="0" width="100%" height="100%">
    <feFlood x="1.5" y="1.5" width="1" height="1"/><feComposite width="4" height="4"/>
    <feTile result="grid"/><feComposite in="SourceGraphic" in2="grid" operator="in"/>
    <feMorphology operator="dilate" radius="2"/>
  </filter>`,
};

/** The gradients, patterns and filter a dog needs for its style; `uid` keeps them apart from other dogs'. */
export function styleDefs(uid: string, look: StyleLook): string {
  let defs = `<linearGradient id="${uid}-shade" x1="0.38" y1="0" x2="0.62" y2="1">${look.shade}</linearGradient>
    <radialGradient id="${uid}-gloss"><stop offset="0" stop-color="#fff" stop-opacity="${look.gloss}"/>
      <stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
    <radialGradient id="${uid}-iris" cx="0.5" cy="0.62" r="0.6"><stop offset="0" stop-color="#fff" stop-opacity=".45"/>
      <stop offset=".7" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".35"/></radialGradient>`;
  for (const band of look.bands) {
    switch (band.fill) {
      case 'hatch':
        defs += `<pattern id="${uid}-hatch" width="3.6" height="3.6" patternUnits="userSpaceOnUse" patternTransform="rotate(-38)">
          <path d="M0 1.8H3.6" stroke="#2f2f33" stroke-width=".55"/></pattern>`;
        break;
      case 'hatch2':
        defs += `<pattern id="${uid}-hatch2" width="3.6" height="3.6" patternUnits="userSpaceOnUse" patternTransform="rotate(40)">
          <path d="M0 1.8H3.6" stroke="#2f2f33" stroke-width=".55"/></pattern>`;
        break;
      case 'dots':
        defs += `<pattern id="${uid}-dots" width="3.4" height="3.4" patternUnits="userSpaceOnUse" patternTransform="rotate(28)">
          <circle cx="1.7" cy="1.7" r=".72" fill="#101014"/></pattern>`;
        break;
      case 'dots2':
        defs += `<pattern id="${uid}-dots2" width="3.4" height="3.4" patternUnits="userSpaceOnUse" patternTransform="rotate(28)">
          <circle cx="1.7" cy="1.7" r="1.12" fill="#101014"/></pattern>`;
        break;
    }
  }
  if (look.filter) defs += FILTERS[look.filter].replace('ID', `${uid}-${look.filter}`);
  return defs;
}
