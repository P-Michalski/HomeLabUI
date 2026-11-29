/**
 * Repeating background tiles, drawn behind every page. The PNGs live in src/assets/backgrounds/ and are made
 * by scripts/generate-backgrounds.py; to add your own, drop a seamless PNG there and list it below.
 *
 * - `pattern`: only the file's transparency counts. The shapes are painted in the pattern colour, so one file
 *   suits every theme, light or dark. Draw them in any colour on a transparent background.
 * - `image`: the file is shown as it is. Transparent parts let the theme's background colour through;
 *   an opaque file (`opaque: true`) brings its own colour.
 */
export type BackgroundKind = 'pattern' | 'image';
export type BackgroundGroup = 'shapes' | 'dogs' | 'colour';

export interface AppBackground {
  id: string;
  file: string;
  kind: BackgroundKind;
  group: BackgroundGroup;
  /** Width of one tile on screen, in CSS pixels, at 100 % scale. The files are drawn a little larger, so they stay sharp. */
  size: number;
  /** The file has its own background colour. */
  opaque?: boolean;
}

const bg = (id: string, kind: BackgroundKind, group: BackgroundGroup, size: number, opaque = false): AppBackground =>
  ({id, file: `assets/backgrounds/${kind === 'pattern' ? 'pattern' : opaque ? 'tile' : 'color'}-${id}.png`, kind, group, size, opaque});

export const BACKGROUNDS: AppBackground[] = [
  bg('dots', 'pattern', 'shapes', 80),
  bg('grid', 'pattern', 'shapes', 80),
  bg('diagonal', 'pattern', 'shapes', 48),
  bg('hexagons', 'pattern', 'shapes', 110),
  bg('waves', 'pattern', 'shapes', 120),
  bg('triangles', 'pattern', 'shapes', 80),
  bg('circuit', 'pattern', 'shapes', 160),
  bg('sparkles', 'pattern', 'shapes', 130),
  bg('bones', 'pattern', 'dogs', 170),
  bg('paws', 'pattern', 'dogs', 160),
  bg('bowls', 'pattern', 'dogs', 190),
  bg('toys', 'pattern', 'dogs', 190),
  bg('dog-faces', 'pattern', 'dogs', 190),
  bg('dog-mix', 'pattern', 'dogs', 210),
  bg('bones', 'image', 'colour', 170),
  bg('paws', 'image', 'colour', 160),
  bg('toys', 'image', 'colour', 190),
  bg('dog-faces', 'image', 'colour', 190),
  bg('confetti', 'image', 'colour', 120),
  bg('dalmatian', 'image', 'colour', 200, true),
  bg('paws-cream', 'image', 'colour', 170, true),
  bg('faces-mint', 'image', 'colour', 190, true),
  bg('bowls-sky', 'image', 'colour', 190, true),
  bg('bones-peach', 'image', 'colour', 170, true),
  bg('paws-night', 'image', 'colour', 170, true)
];

/** Patterns and coloured images can share a name, so the key adds the kind: `pattern:bones`, `image:bones`. */
export function backgroundKey(background: AppBackground): string {
  return `${background.kind}:${background.id}`;
}

export function findBackground(key: string | null | undefined): AppBackground | undefined {
  return key ? BACKGROUNDS.find(background => backgroundKey(background) === key) : undefined;
}
