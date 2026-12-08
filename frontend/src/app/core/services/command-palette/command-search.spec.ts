import {actionSynonyms, CommandItem, normalize, scoreItem, searchItems} from './command-search';

function item(label: string, extra: Partial<CommandItem> = {}): CommandItem {
  return {id: label, group: 'page', icon: 'pi-circle', label, run: () => undefined, ...extra};
}

describe('Command search', () => {
  it('ignores case and accents, Polish ł included', () => {
    expect(normalize('  Włącz Usługę ')).toBe('wlacz usluge');
  });

  it('needs every typed word somewhere in the item', () => {
    const restart = item('Restart jellyfin', {detail: 'Docker · Media'});
    expect(scoreItem(restart, 'restart jelly')).toBeGreaterThan(0);
    expect(scoreItem(restart, 'restart plex')).toBe(0);
  });

  it('finds items by their keywords and synonyms', () => {
    const restart = item('Restart jellyfin', {keywords: actionSynonyms('Restart')});
    expect(scoreItem(restart, 'uruchom ponownie jellyfin')).toBeGreaterThan(0);
    expect(scoreItem(restart, 'reboot jel')).toBeGreaterThan(0);
    expect(scoreItem(item('Map', {keywords: ['topologia']}), 'topol')).toBeGreaterThan(0);
  });

  it('ranks matches in the name above matches in the keywords, and the start of the name first', () => {
    const items = [
      item('Timeline', {keywords: ['map of events']}),
      item('Homelab map'),
      item('Map'),
    ];
    expect(searchItems(items, 'map').map(found => found.item.label)).toEqual(['Map', 'Homelab map', 'Timeline']);
  });

  it('accepts letters typed in order as a last resort', () => {
    expect(scoreItem(item('Jellyfin'), 'jlf')).toBeGreaterThan(0);
    expect(scoreItem(item('Jellyfin'), 'jx')).toBe(0);
  });

  it('keeps the given order while nothing is typed', () => {
    const items = [item('B'), item('A')];
    expect(searchItems(items, '').map(found => found.item.label)).toEqual(['B', 'A']);
  });

  it('knows other words for what actions do', () => {
    expect(actionSynonyms('Stop')).toContain('zatrzymaj');
    expect(actionSynonyms('Wake')).toContain('wol');
    expect(actionSynonyms('Something else')).toEqual([]);
  });
});
