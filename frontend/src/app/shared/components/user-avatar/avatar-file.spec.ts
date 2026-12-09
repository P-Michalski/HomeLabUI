import {AvatarFileError, loadAvatarFile, sniffImageType} from './avatar-file';

const bytes = (...values: (number | string)[]) =>
  new Uint8Array(values.flatMap(value => typeof value === 'string' ? [...value].map(c => c.charCodeAt(0)) : [value]));

describe('avatar files', () => {
  it('recognises PNG, JPEG, WebP and GIF by their first bytes', () => {
    expect(sniffImageType(bytes(0x89, 'PNG', 0x0d, 0x0a, 0x1a, 0x0a))).toBe('image/png');
    expect(sniffImageType(bytes(0xff, 0xd8, 0xff, 0xe0))).toBe('image/jpeg');
    expect(sniffImageType(bytes('RIFF', 0, 0, 0, 0, 'WEBP'))).toBe('image/webp');
    expect(sniffImageType(bytes('GIF89a'))).toBe('image/gif');
    expect(sniffImageType(bytes('<svg xmlns'))).toBeNull();
    expect(sniffImageType(bytes('%PDF-1.7'))).toBeNull();
  });

  it('refuses SVG, other types, files dressed up as pictures and files that are too large', async () => {
    const problem = (file: File) => loadAvatarFile(file).then(() => null, (error: AvatarFileError) => error.problem);
    expect(await problem(new File(['<svg/>'], 'a.svg', {type: 'image/svg+xml'}))).toBe('TYPE');
    expect(await problem(new File(['x'], 'a.bmp', {type: 'image/bmp'}))).toBe('TYPE');
    expect(await problem(new File(['<svg/>'], 'a.png', {type: 'image/png'}))).toBe('TYPE');
    const large = new File([new Uint8Array(10 * 1024 * 1024 + 1)], 'a.png', {type: 'image/png'});
    expect(await problem(large)).toBe('TOO_LARGE');
  });
});
