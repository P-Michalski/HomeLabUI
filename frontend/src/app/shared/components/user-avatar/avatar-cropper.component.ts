import {Component, computed, effect, ElementRef, input, OnDestroy, output, signal, untracked, viewChild} from '@angular/core';
import {TranslatePipe} from '@ngx-translate/core';
import {ButtonModule} from 'primeng/button';
import {SliderModule} from 'primeng/slider';
import {FormsModule} from '@angular/forms';

/** The square side of the picture that is sent to the server, in pixels. */
export const AVATAR_OUTPUT_SIZE = 256;
/** The side of the editing area, in CSS pixels. */
const VIEW = 240;
const MAX_ZOOM = 4;

/**
 * Lets the person place their picture in the round avatar before it is saved: drag it (or use the arrow keys) to
 * move it, and zoom with the slider, the mouse wheel or + and −. The darkened corners are what the circle cuts
 * off; the small circles show the result at the sizes the app uses. "Use this picture" crops it in the browser to
 * a 256 × 256 image, so the original file never leaves the device.
 */
@Component({
  selector: 'app-avatar-cropper',
  standalone: true,
  imports: [TranslatePipe, ButtonModule, SliderModule, FormsModule],
  template: `
    <div class="flex flex-col gap-3 rounded-lg border border-surface-200 p-3" data-testid="avatar-cropper">
      <p class="m-0 text-sm text-color-secondary">{{ 'APP.PROFILE.AVATAR_CROP_HINT' | translate }}</p>
      <div class="flex flex-wrap items-center gap-4">
        <div #stage class="crop-stage" tabindex="0" role="application" [attr.aria-label]="'APP.PROFILE.AVATAR_CROP_AREA' | translate"
             [style.width.px]="view" [style.height.px]="view"
             (pointerdown)="startDrag($event)" (pointermove)="drag($event)" (pointerup)="endDrag($event)" (pointercancel)="endDrag($event)"
             (wheel)="wheel($event)" (keydown)="key($event)">
          <img [src]="src()" alt="" draggable="false" class="crop-image"
               [style.width.px]="imageWidth()" [style.height.px]="imageHeight()"
               [style.transform]="'translate(' + x() + 'px, ' + y() + 'px)'"/>
          <div class="crop-mask" aria-hidden="true"></div>
        </div>
        <div class="flex flex-col items-center gap-2">
          <span class="text-xs font-semibold uppercase tracking-wide text-color-secondary">{{ 'APP.PROFILE.AVATAR_PREVIEW' | translate }}</span>
          <div class="flex items-end gap-3">
            @for (size of previewSizes; track size) {
              <div class="crop-preview" [style.width.px]="size" [style.height.px]="size">
                <img [src]="src()" alt="" draggable="false" class="crop-image"
                     [style.width.px]="imageWidth() * size / view" [style.height.px]="imageHeight() * size / view"
                     [style.transform]="'translate(' + (x() * size / view) + 'px, ' + (y() * size / view) + 'px)'"/>
              </div>
            }
          </div>
        </div>
      </div>
      <div class="flex max-w-[15rem] items-center gap-3">
        <i class="pi pi-minus text-xs text-color-secondary" aria-hidden="true"></i>
        <p-slider class="flex-1" [min]="1" [max]="maxZoom" [step]="0.01" [ngModel]="zoom()" (ngModelChange)="setZoom($event)"
                  [ariaLabel]="'APP.PROFILE.AVATAR_ZOOM' | translate"></p-slider>
        <i class="pi pi-plus text-xs text-color-secondary" aria-hidden="true"></i>
      </div>
      <div class="flex flex-wrap justify-end gap-2">
        <p-button [label]="'APP.COMMON.CANCEL' | translate" severity="secondary" [text]="true" (onClick)="cancelled.emit()"/>
        <p-button [label]="'APP.PROFILE.AVATAR_USE' | translate" icon="pi pi-check" [loading]="working()" (onClick)="apply()"
                  data-testid="avatar-crop-apply"/>
      </div>
    </div>
  `,
  styles: `
    .crop-stage {
      position: relative;
      flex-shrink: 0;
      overflow: hidden;
      cursor: grab;
      touch-action: none;
      user-select: none;
      border-radius: 0.5rem;
      background: repeating-conic-gradient(#e5e7eb 0 25%, #f9fafb 0 50%) 0 0 / 16px 16px;

      &:active {
        cursor: grabbing;
      }

      &:focus-visible {
        outline: 2px solid var(--p-primary-color);
        outline-offset: 2px;
      }
    }

    .crop-image {
      position: absolute;
      top: 0;
      left: 0;
      max-width: none;
      pointer-events: none;
      transform-origin: 0 0;
    }

    /* Darkens what the round avatar leaves out. */
    .crop-mask {
      position: absolute;
      inset: 0;
      pointer-events: none;
      border-radius: 999px;
      box-shadow: 0 0 0 200px rgb(0 0 0 / 0.55);
      outline: 2px solid rgb(255 255 255 / 0.9);
    }

    .crop-preview {
      position: relative;
      overflow: hidden;
      border-radius: 999px;
      background: var(--p-content-hover-background);
      box-shadow: 0 0 0 1px var(--p-content-border-color);
    }
  `,
})
export class AvatarCropperComponent implements OnDestroy {
  /** The picture, already checked and loaded. */
  image = input.required<HTMLImageElement>();
  /** Emits the cropped square picture. */
  cropped = output<Blob>();
  cancelled = output<void>();

  readonly view = VIEW;
  readonly maxZoom = MAX_ZOOM;
  readonly previewSizes = [64, 40, 28];
  private stage = viewChild<ElementRef<HTMLElement>>('stage');

  zoom = signal(1);
  x = signal(0);
  y = signal(0);
  working = signal(false);
  private dragFrom: {pointer: number; x: number; y: number; startX: number; startY: number} | null = null;
  private initialised: HTMLImageElement | null = null;

  src = computed(() => this.image().src);
  /** Scale from the picture's pixels to the editing area: at zoom 1 the picture just covers the square. */
  scale = computed(() => {
    const image = this.image();
    return VIEW / Math.min(image.naturalWidth, image.naturalHeight) * this.zoom();
  });
  imageWidth = computed(() => this.image().naturalWidth * this.scale());
  imageHeight = computed(() => this.image().naturalHeight * this.scale());

  constructor() {
    // Centre each new picture.
    effect(() => {
      this.image();
      untracked(() => this.centre());
    });
  }

  ngOnDestroy() {
    this.dragFrom = null;
  }

  private centre() {
    const image = this.image();
    if (this.initialised === image) return;
    this.initialised = image;
    this.zoom.set(1);
    this.x.set((VIEW - this.imageWidth()) / 2);
    this.y.set((VIEW - this.imageHeight()) / 2);
  }

  /** Keeps the picture covering the whole square, so the avatar never shows an empty edge. */
  private moveTo(x: number, y: number) {
    this.x.set(Math.min(0, Math.max(VIEW - this.imageWidth(), x)));
    this.y.set(Math.min(0, Math.max(VIEW - this.imageHeight(), y)));
  }

  /** Zooms around the middle of the circle, so what is in the middle stays there. */
  setZoom(value: number) {
    const zoom = Math.min(MAX_ZOOM, Math.max(1, Number(value) || 1));
    const before = this.scale();
    const centreX = (VIEW / 2 - this.x()) / before;
    const centreY = (VIEW / 2 - this.y()) / before;
    this.zoom.set(zoom);
    const after = this.scale();
    this.moveTo(VIEW / 2 - centreX * after, VIEW / 2 - centreY * after);
  }

  startDrag(event: PointerEvent) {
    this.centre();
    this.dragFrom = {pointer: event.pointerId, x: event.clientX, y: event.clientY, startX: this.x(), startY: this.y()};
    (event.currentTarget as HTMLElement).setPointerCapture?.(event.pointerId);
    this.stage()?.nativeElement.focus();
    event.preventDefault();
  }

  drag(event: PointerEvent) {
    const from = this.dragFrom;
    if (!from || from.pointer !== event.pointerId) return;
    this.moveTo(from.startX + event.clientX - from.x, from.startY + event.clientY - from.y);
  }

  endDrag(event: PointerEvent) {
    if (this.dragFrom?.pointer === event.pointerId) this.dragFrom = null;
  }

  wheel(event: WheelEvent) {
    event.preventDefault();
    this.setZoom(this.zoom() * (event.deltaY < 0 ? 1.08 : 1 / 1.08));
  }

  key(event: KeyboardEvent) {
    const step = event.shiftKey ? 30 : 8;
    const moves: Record<string, [number, number]> = {ArrowLeft: [step, 0], ArrowRight: [-step, 0], ArrowUp: [0, step], ArrowDown: [0, -step]};
    if (moves[event.key]) {
      this.moveTo(this.x() + moves[event.key][0], this.y() + moves[event.key][1]);
    } else if (event.key === '+' || event.key === '=') {
      this.setZoom(this.zoom() * 1.1);
    } else if (event.key === '-') {
      this.setZoom(this.zoom() / 1.1);
    } else {
      return;
    }
    event.preventDefault();
  }

  /** The part of the picture inside the square, in the picture's own pixels. */
  cropArea(): {x: number; y: number; size: number} {
    const scale = this.scale();
    // Adding 0 turns -0 into 0.
    return {x: -this.x() / scale + 0, y: -this.y() / scale + 0, size: VIEW / scale};
  }

  async apply() {
    this.working.set(true);
    try {
      const blob = await cropToBlob(this.image(), this.cropArea());
      this.cropped.emit(blob);
    } finally {
      this.working.set(false);
    }
  }
}

/**
 * Draws the area into a 256 × 256 canvas and encodes it as WebP. Browsers that cannot write WebP (they quietly
 * write PNG instead) get a JPEG on a white background, which stays small enough for any photo.
 */
export async function cropToBlob(image: CanvasImageSource, area: {x: number; y: number; size: number}): Promise<Blob> {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = AVATAR_OUTPUT_SIZE;
  const context = canvas.getContext('2d')!;
  context.imageSmoothingQuality = 'high';
  const draw = () => context.drawImage(image, area.x, area.y, area.size, area.size, 0, 0, AVATAR_OUTPUT_SIZE, AVATAR_OUTPUT_SIZE);
  draw();
  const webp = await toBlob(canvas, 'image/webp', 0.9);
  if (webp?.type === 'image/webp') return webp;
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, AVATAR_OUTPUT_SIZE, AVATAR_OUTPUT_SIZE);
  draw();
  const jpeg = await toBlob(canvas, 'image/jpeg', 0.9);
  if (!jpeg) throw new Error('The picture could not be encoded.');
  return jpeg;
}

function toBlob(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob | null> {
  return new Promise(resolve => canvas.toBlob(resolve, type, quality));
}
