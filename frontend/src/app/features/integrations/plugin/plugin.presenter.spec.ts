import {presentPlugin} from './plugin.presenter';
import {pluginWidgetDefinitions, PluginInfo} from '../../../core/services/plugins/plugin.service';

describe('Plugin presenter', () => {
  it('shows the tiles the server built', () => {
    const content = presentPlugin('overview', {kind: 'tiles', heading: 'Homebox 0.27.1', tiles: [{label: 'Items', value: '7', detail: null}]});

    expect(content).toEqual({kind: 'tiles', heading: 'Homebox 0.27.1', minTileWidth: 90, tiles: [{label: 'Items', value: '7', detail: undefined}]});
  });

  it('shows rows and drops a status it does not know', () => {
    const content = presentPlugin('items', {kind: 'rows', summary: '2 items', emptyText: 'No items', rows: [
      {title: 'switch', subtitle: 'Rack', status: 'good', meta: ['TP-Link']},
      {title: 'cable', subtitle: null, status: 'pink', meta: []},
    ]});

    expect(content.kind).toBe('rows');
    if (content.kind === 'rows') {
      expect(content.rows[0]).toEqual({title: 'switch', subtitle: 'Rack', status: 'good', meta: ['TP-Link']});
      expect(content.rows[1]).toEqual({title: 'cable', subtitle: undefined, status: undefined, meta: undefined});
    }
  });

  it('says so when the answer has an unknown shape', () => {
    expect(presentPlugin('x', {kind: 'chart'}).kind).toBe('message');
    expect(presentPlugin('x', null).kind).toBe('message');
  });

  it('turns plugin widgets into catalog entries', () => {
    const plugin = {id: 'homebox-lite', widgets: [{key: 'items', name: 'Items', category: 'Inventory', description: null, width: 8, height: 5}]} as unknown as PluginInfo;

    expect(pluginWidgetDefinitions([plugin])).toEqual([expect.objectContaining({
      type: 'PLUGIN', integrationType: 'PLUGIN', name: 'Items', dataView: 'items', plugin: 'homebox-lite', pluginWidget: 'items', defaultHeight: 5,
    })]);
  });
});
