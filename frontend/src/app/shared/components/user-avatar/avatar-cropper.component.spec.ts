import {TestBed} from '@angular/core/testing';
import {AvatarCropperComponent} from './avatar-cropper.component';

/** An image element with a given size, without loading anything. */
function fakeImage(width: number, height: number): HTMLImageElement {
  const image = document.createElement('img');
  Object.defineProperty(image, 'naturalWidth', {value: width});
  Object.defineProperty(image, 'naturalHeight', {value: height});
  return image;
}

describe('AvatarCropperComponent', () => {
  async function create(width: number, height: number) {
    const fixture = TestBed.createComponent(AvatarCropperComponent);
    fixture.componentRef.setInput('image', fakeImage(width, height));
    await fixture.whenStable();
    return fixture.componentInstance;
  }

  it('starts with the middle square of the picture', async () => {
    const cropper = await create(800, 400);
    expect(cropper.cropArea()).toEqual({x: 200, y: 0, size: 400});
  });

  it('moves and zooms without ever leaving an empty edge', async () => {
    const cropper = await create(800, 400);
    cropper.key(new KeyboardEvent('keydown', {key: 'ArrowLeft', shiftKey: true}));
    expect(cropper.cropArea().x).toBeLessThan(200);

    cropper.setZoom(2);
    const zoomed = cropper.cropArea();
    expect(zoomed.size).toBe(200);
    expect(zoomed.x).toBeGreaterThanOrEqual(0);
    expect(zoomed.x + zoomed.size).toBeLessThanOrEqual(800);

    for (let i = 0; i < 100; i++) cropper.key(new KeyboardEvent('keydown', {key: 'ArrowDown', shiftKey: true}));
    const bottom = cropper.cropArea();
    expect(bottom.y + bottom.size).toBeCloseTo(400);
  });
});
