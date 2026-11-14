import {DogSpec} from './companion';
import {DogRig, DogView} from './dog-rig';
import {DogStyleId, findStyle} from './styles';

let module3d: Promise<typeof import('./dog3d')> | null = null;

/** Loads the 3D renderer (three.js) the first time a 3D style is used. */
export function load3d(): Promise<typeof import('./dog3d')> {
  module3d ??= import('./dog3d');
  return module3d;
}

/**
 * Makes the dog's drawing in a style. 2D styles are ready at once; 3D styles need the 3D renderer, loaded on
 * first use, and fall back to the 2D sticker if WebGL is not available.
 */
export async function createDogView(spec: DogSpec, style: DogStyleId): Promise<DogView> {
  if (findStyle(style).kind === '2d') return new DogRig(spec, style);
  try {
    const {Dog3D} = await load3d();
    return new Dog3D(spec, style);
  } catch {
    return new DogRig(spec, 'sticker');
  }
}
