import {money, presentHomebox} from './homebox.presenter';

describe('Homebox presenter', () => {
  it('shows the value in the inventory currency', () => {
    const content = presentHomebox('overview', {items: 7, locations: 3, totalValue: 12450.5, currency: 'pln', withWarranty: 4,
      warrantiesEnding: 1, maintenanceDue: 1, version: '0.27.1', latestVersion: '0.27.1', updateAvailable: false});

    if (content.kind === 'tiles') {
      expect(content.heading).toBe('Homebox 0.27.1');
      expect(content.tiles[1].value).toContain('12,451');
      expect(content.tiles[2]).toEqual({label: 'Warranties ending', value: '1', detail: '4 with warranty'});
    }
  });

  it('falls back to a plain number for an unknown currency', () => {
    expect(money(1200, 'not-a-currency')).toBe('1,200');
    expect(money(1200, null)).toBe('1,200');
  });

  it('marks warranties and maintenance by when they end or are due', () => {
    const warranties = presentHomebox('warranties', [
      {id: '2', name: 'olgierd', location: 'Rack', expires: '2026-12-13', daysLeft: 20, status: 'ENDING'},
      {id: '1', name: 'eredin', location: null, expires: '2025-06-01', daysLeft: -175, status: 'EXPIRED'},
      {id: '4', name: 'cable', location: null, expires: null, daysLeft: null, status: 'LIFETIME'},
    ]);
    const maintenance = presentHomebox('maintenance', [
      {id: 'b', item: 'NAS', name: 'Clean the filters', scheduled: '2026-11-01', daysLeft: -1, cost: null, status: 'OVERDUE'},
    ]);

    if (warranties.kind === 'rows') {
      expect(warranties.rows.map(row => row.status)).toEqual(['warning', 'idle', 'good']);
      expect(warranties.rows[0].meta).toEqual(['Ends soon', 'In 20 days']);
      expect(warranties.rows[1].meta).toEqual(['Expired', '175 days ago']);
      expect(warranties.rows[2].meta).toEqual(['Lifetime']);
    }
    if (maintenance.kind === 'rows') {
      expect(maintenance.rows[0]).toEqual(expect.objectContaining({title: 'Clean the filters', subtitle: 'NAS', status: 'bad', meta: ['Overdue', '1 day ago']}));
    }
  });

  it('shows how many of an item there are', () => {
    const content = presentHomebox('items', [{id: '1', name: 'Patch cable', location: 'Rack', manufacturer: null, price: 0, quantity: 6, purchased: null}]);

    if (content.kind === 'rows') {
      expect(content.rows[0].title).toBe('Patch cable × 6');
      expect(content.rows[0].meta).toEqual([]);
    }
  });
});
