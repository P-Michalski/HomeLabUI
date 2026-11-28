import {BOARD_COLUMNS, packWidgets, SERVICE_ICONS, serviceBoard, serviceBoardTypes} from './service-boards';
import {IntegrationType} from '../models/integrations/integration.model';
import {WIDGET_CATALOG} from './widget-catalog';

describe('ready-made service boards', () => {
  it('has a board for every service the app integrates with', () => {
    // Custom REST API is not a service, and plugins bring their own widgets at run time.
    const services = Object.values(IntegrationType).filter(type => type !== IntegrationType.CUSTOM && type !== IntegrationType.PLUGIN);
    const missing = services.filter(type => !serviceBoardTypes().includes(type));
    expect(missing).toEqual([]);
    expect(services.filter(type => !SERVICE_ICONS[type])).toEqual([]);
  });

  it('places widgets without overlaps inside the grid', () => {
    const placed = packWidgets([{width: 12, height: 6}, {width: 6, height: 3}, {width: 6, height: 3}, {width: 6, height: 3}, {width: 30, height: 2}]);

    // The small ones fill the space beside the big one before a new row starts.
    expect(placed.slice(0, 4).map(p => [p.x, p.y])).toEqual([[0, 0], [12, 0], [18, 0], [12, 3]]);
    expect(placed[4]).toEqual({x: 0, y: 6, width: 24, height: 2});
  });

  it('builds every board from its own widgets only, with no overlaps', () => {
    for (const type of serviceBoardTypes()) {
      const board = serviceBoard(type, type);
      expect(board.widgets.length).toBeGreaterThan(0);
      const cells = new Set<string>();
      for (const widget of board.widgets) {
        expect(widget.requiredIntegration).toBe(type);
        expect(WIDGET_CATALOG.find(item => item.type === widget.type)?.target).toBeUndefined();
        expect(widget.x + widget.width).toBeLessThanOrEqual(BOARD_COLUMNS);
        for (let x = widget.x; x < widget.x + widget.width; x++) {
          for (let y = widget.y; y < widget.y + widget.height; y++) {
            const cell = `${x}:${y}`;
            expect(cells.has(cell), `${type} ${widget.type} overlaps at ${cell}`).toBe(false);
            cells.add(cell);
          }
        }
      }
    }
  });
});
