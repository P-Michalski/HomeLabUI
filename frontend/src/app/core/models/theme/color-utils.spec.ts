import {accentPalette, contrastRatio, mix, neutralPalette, normalizeHex, readableOn, surfacePalette} from './color-utils';

describe('color utils', () => {
  it('reads and writes hex colours', () => {
    expect(normalizeHex('#ABC', '#000000')).toBe('#aabbcc');
    expect(normalizeHex('nope', '#000000')).toBe('#000000');
  });

  it('mixes from one colour to the other', () => {
    expect(mix('#ff0000', '#0000ff', 0)).toBe('#ff0000');
    expect(mix('#ff0000', '#0000ff', 1)).toBe('#0000ff');
    expect(mix('#000000', '#ffffff', 0.5)).not.toBe('#000000');
  });

  it('puts the picked accent at 500 with lighter and darker steps around it', () => {
    const p = accentPalette('#3366cc');
    expect(p['500']).toBe('#3366cc');
    expect(p['0']).toBe('#ffffff');
    expect(contrastRatio(p['50'], '#ffffff')).toBeLessThan(contrastRatio(p['900'], '#ffffff'));
  });

  it('keeps a neutral scale gray when the tint is gray', () => {
    const p = neutralPalette('#808080');
    const [r, g, b] = [1, 3, 5].map(i => parseInt(p['500'].slice(i, i + 2), 16));
    expect(Math.max(r, g, b) - Math.min(r, g, b)).toBeLessThanOrEqual(1);
  });

  it('puts page, card and text on the steps the app reads', () => {
    const lightSteps = surfacePalette('light', '#eeeeee', '#ffffff', '#111111', '#888888');
    expect([lightSteps['100'], lightSteps['0'], lightSteps['900']]).toEqual(['#eeeeee', '#ffffff', '#111111']);
    const darkSteps = surfacePalette('dark', '#000000', '#101010', '#f0f0f0', '#888888');
    expect([darkSteps['950'], darkSteps['900'], darkSteps['50']]).toEqual(['#000000', '#101010', '#f0f0f0']);
  });

  it('picks readable text for a fill', () => {
    expect(readableOn('#ffee00')).toBe('#111111');
    expect(readableOn('#1d4ed8')).toBe('#ffffff');
  });
});
