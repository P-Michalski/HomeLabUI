/**
 * Checking a picture the person picked for their avatar, before it is cropped. Only raster formats every browser
 * can draw are accepted: PNG, JPEG, WebP and GIF (its first frame). SVG is refused, since it can carry scripts,
 * and so is anything whose first bytes are not one of those formats, whatever its name says.
 */

export const AVATAR_ACCEPT = 'image/png,image/jpeg,image/webp,image/gif';
export const AVATAR_MAX_FILE_BYTES = 10 * 1024 * 1024;
export const AVATAR_MIN_SIDE = 64;

export type AvatarFileProblem = 'TYPE' | 'TOO_LARGE' | 'TOO_SMALL' | 'BROKEN';

export class AvatarFileError extends Error {
  constructor(readonly problem: AvatarFileProblem) {
    super(problem);
  }
}

/** The format the file's first bytes show, or null for anything else. */
export function sniffImageType(bytes: Uint8Array): 'image/png' | 'image/jpeg' | 'image/webp' | 'image/gif' | null {
  const starts = (offset: number, ...values: number[]) => values.every((value, i) => bytes[offset + i] === value);
  const ascii = (offset: number, text: string) => starts(offset, ...[...text].map(c => c.charCodeAt(0)));
  if (starts(0, 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return 'image/png';
  if (starts(0, 0xff, 0xd8, 0xff)) return 'image/jpeg';
  if (ascii(0, 'RIFF') && ascii(8, 'WEBP')) return 'image/webp';
  if (ascii(0, 'GIF87a') || ascii(0, 'GIF89a')) return 'image/gif';
  return null;
}

/** Checks the file and loads it as an image for the cropper; rejects with an AvatarFileError. */
export async function loadAvatarFile(file: File): Promise<HTMLImageElement> {
  if (!AVATAR_ACCEPT.split(',').includes(file.type)) throw new AvatarFileError('TYPE');
  if (file.size > AVATAR_MAX_FILE_BYTES) throw new AvatarFileError('TOO_LARGE');
  const head = await readStart(file, 16);
  if (!sniffImageType(head)) throw new AvatarFileError('TYPE');
  const url = URL.createObjectURL(file);
  const image = new Image();
  try {
    image.src = url;
    await image.decode();
  } catch {
    URL.revokeObjectURL(url);
    throw new AvatarFileError('BROKEN');
  }
  if (Math.min(image.naturalWidth, image.naturalHeight) < AVATAR_MIN_SIDE) {
    URL.revokeObjectURL(url);
    throw new AvatarFileError('TOO_SMALL');
  }
  return image;
}

/** The first bytes of a file, through FileReader, which every browser has. */
function readStart(file: Blob, length: number): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(new Uint8Array(reader.result as ArrayBuffer));
    reader.onerror = () => reject(new AvatarFileError('BROKEN'));
    reader.readAsArrayBuffer(file.slice(0, length));
  });
}
