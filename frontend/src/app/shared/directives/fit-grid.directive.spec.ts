import {fitGrid} from './fit-grid.directive';

describe('fitGrid', () => {
  it('fits every tile without scrolling instead of cutting the last row off', () => {
    // The Pulse overview: 8 tiles that used to wrap into three rows and lose the last one.
    expect(fitGrid(8, 570, 181)).toEqual({columns: 4, rowHeight: 86});
    const narrow = fitGrid(8, 400, 181)!;
    const rows = Math.ceil(8 / narrow.columns);
    expect(rows * narrow.rowHeight + (rows - 1) * 8).toBeLessThanOrEqual(181);
  });

  it('uses one row when the widget is wide and short', () => {
    expect(fitGrid(4, 800, 70)).toEqual({columns: 4, rowHeight: 70});
  });

  it('caps the tile height so a few tiles in a big widget do not become giant', () => {
    expect(fitGrid(2, 400, 600)!.rowHeight).toBe(110);
  });

  it('gives up when even the smallest tiles do not fit', () => {
    expect(fitGrid(30, 200, 100)).toBeNull();
    expect(fitGrid(0, 200, 100)).toBeNull();
  });

  it('accepts larger minimums for charts', () => {
    const layout = fitGrid(4, 740, 140, {preferredWidth: 220, preferredHeight: 120, minWidth: 150, minHeight: 72, maxHeight: 400});
    expect(layout).toEqual({columns: 4, rowHeight: 140});
  });
});
