import {afterNextRender, DestroyRef, Directive, effect, ElementRef, inject, input, signal} from '@angular/core';

export interface FitGridLayout {
  columns: number;
  rowHeight: number;
}

const GAP = 8;

/** Sizes in pixels. The defaults suit stat tiles with a label, a value and a detail line. */
export interface FitGridSizes {
  preferredWidth: number;
  preferredHeight: number;
  minWidth: number;
  minHeight: number;
  /** Cells stop growing here, so a large widget with few tiles does not get giant boxes. */
  maxHeight: number;
}

export const TILE_SIZES: FitGridSizes = {preferredWidth: 120, preferredHeight: 60, minWidth: 72, minHeight: 44, maxHeight: 110};

/**
 * Picks how many columns `count` tiles need to fit `width` x `height` without scrolling, keeping the
 * tiles as close to the preferred size as possible. Returns null when even the smallest tiles do not fit,
 * so the caller can fall back to a scrolling grid.
 */
export function fitGrid(count: number, width: number, height: number, sizes: FitGridSizes = TILE_SIZES): FitGridLayout | null {
  if (count <= 0 || width <= 0 || height <= 0) return null;
  let best: FitGridLayout | null = null;
  let bestScore = -Infinity;
  for (let columns = 1; columns <= count; columns++) {
    const rows = Math.ceil(count / columns);
    const tileWidth = (width - (columns - 1) * GAP) / columns;
    const tileHeight = (height - (rows - 1) * GAP) / rows;
    if (tileWidth < sizes.minWidth || tileHeight < sizes.minHeight) continue;
    // Balanced tiles score best; the empty cells of a short last row cost a little.
    const empty = rows * columns - count;
    const score = Math.min(tileWidth / sizes.preferredWidth, tileHeight / sizes.preferredHeight) - empty * 0.05;
    if (score > bestScore) {
      bestScore = score;
      best = {columns, rowHeight: Math.min(Math.floor(tileHeight), sizes.maxHeight)};
    }
  }
  return best;
}

/**
 * Lays out a grid of tiles so they all fit the space the grid's parent leaves for it. The parent must
 * have a definite height (the widget body does). When the tiles cannot fit, the grid falls back to
 * wrapping columns and the parent scrolls.
 */
@Directive({
  selector: '[hlFitGrid]',
  standalone: true,
  host: {
    '[style.display]': '"grid"',
    '[style.gap.px]': 'gap',
    '[style.grid-template-columns]': 'columns()',
    '[style.grid-auto-rows]': 'rows()',
    '[class.hl-fit-grid--fitted]': 'fitted()',
  },
})
export class FitGridDirective {
  hlFitGrid = input.required<number>();
  /** Overrides for TILE_SIZES, for example larger cells for charts. */
  sizes = input<Partial<FitGridSizes>>({});

  readonly gap = GAP;
  columns = signal('repeat(auto-fit,minmax(120px,1fr))');
  rows = signal('auto');
  fitted = signal(false);

  private element = inject(ElementRef<HTMLElement>).nativeElement as HTMLElement;
  private size = signal<{width: number; height: number} | null>(null);
  private destroyRef = inject(DestroyRef);

  constructor() {
    afterNextRender(() => {
      const parent = this.element.parentElement;
      if (!parent || typeof ResizeObserver === 'undefined') return;
      const observer = new ResizeObserver(() => this.measure(parent));
      observer.observe(parent);
      this.measure(parent);
      this.destroyRef.onDestroy(() => observer.disconnect());
    });

    effect(() => {
      const size = this.size();
      const count = this.hlFitGrid();
      const sizes = {...TILE_SIZES, ...this.sizes()};
      const layout = size ? fitGrid(count, size.width, size.height, sizes) : null;
      this.fitted.set(layout !== null);
      this.columns.set(layout ? `repeat(${layout.columns},minmax(0,1fr))` : `repeat(auto-fit,minmax(${sizes.preferredWidth}px,1fr))`);
      this.rows.set(layout ? `${layout.rowHeight}px` : 'auto');
    });
  }

  /** The space the grid may use: the parent's content box minus its other children (the heading). */
  private measure(parent: HTMLElement) {
    const style = getComputedStyle(parent);
    const rowGap = parseFloat(style.rowGap) || 0;
    let height = parent.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom);
    for (const child of Array.from(parent.children)) {
      if (child !== this.element) height -= (child as HTMLElement).offsetHeight + rowGap;
    }
    const width = parent.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
    const previous = this.size();
    if (!previous || Math.abs(previous.width - width) > 1 || Math.abs(previous.height - height) > 1) {
      this.size.set({width, height});
    }
  }
}
