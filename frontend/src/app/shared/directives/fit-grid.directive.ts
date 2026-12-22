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
 * Like fitGrid, for a grid that shares its space with an optional element (a heading) taking `optionalHeight`.
 * The element is dropped only when that is what makes the tiles fit.
 */
export function fitGridWithOptional(count: number, width: number, height: number, optionalHeight: number,
                                    sizes: FitGridSizes = TILE_SIZES): {layout: FitGridLayout | null; dropOptional: boolean} {
  const layout = fitGrid(count, width, height - optionalHeight, sizes);
  if (layout || optionalHeight <= 0) return {layout, dropOptional: false};
  const alone = fitGrid(count, width, height, sizes);
  return {layout: alone, dropOptional: alone !== null};
}

/**
 * Lays out a grid of tiles so they all fit the space the grid's parent leaves for it. The parent must
 * have a definite height (the widget body does). A sibling marked with `data-fit-optional` gives up its
 * space when the tiles need it: the host hides it while `optionalDropped()` is true, without display: none,
 * so its height can still be measured. When the tiles cannot fit even then, the grid falls back to
 * wrapping columns and the parent scrolls.
 */
@Directive({
  selector: '[hlFitGrid]',
  standalone: true,
  exportAs: 'hlFitGrid',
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
  /** The sibling marked with data-fit-optional has to make room for the tiles. */
  optionalDropped = signal(false);

  private element = inject(ElementRef<HTMLElement>).nativeElement as HTMLElement;
  private size = signal<{width: number; height: number; optionalHeight: number} | null>(null);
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
      const {layout, dropOptional} = size
        ? fitGridWithOptional(count, size.width, size.height, size.optionalHeight, sizes)
        : {layout: null, dropOptional: false};
      this.optionalDropped.set(dropOptional);
      this.fitted.set(layout !== null);
      this.columns.set(layout ? `repeat(${layout.columns},minmax(0,1fr))` : `repeat(auto-fit,minmax(${sizes.preferredWidth}px,1fr))`);
      this.rows.set(layout ? `${layout.rowHeight}px` : 'auto');
    });
  }

  /** The space the grid may use: the parent's content box minus its other children; optional ones are kept apart. */
  private measure(parent: HTMLElement) {
    const style = getComputedStyle(parent);
    const rowGap = parseFloat(style.rowGap) || 0;
    let height = parent.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom);
    let optionalHeight = 0;
    for (const child of Array.from(parent.children) as HTMLElement[]) {
      if (child === this.element) continue;
      if (child.hasAttribute('data-fit-optional')) optionalHeight += child.offsetHeight + rowGap;
      else height -= child.offsetHeight + rowGap;
    }
    const width = parent.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
    const previous = this.size();
    if (!previous || Math.abs(previous.width - width) > 1 || Math.abs(previous.height - height) > 1
      || Math.abs(previous.optionalHeight - optionalHeight) > 1) {
      this.size.set({width, height, optionalHeight});
    }
  }
}
