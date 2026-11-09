import {percentOf, Row, shortDateTime, WidgetContent} from '../shared/data-widget/widget-content';

function rankedRows(entries: any[]): Row[] {
  const highest = entries.reduce((max, entry) => Math.max(max, entry.hits), 0);
  return entries.map(entry => ({title: entry.name, meta: [entry.hits.toLocaleString('en-GB')], barPercent: percentOf(entry.hits, highest)}));
}

export function presentTechnitium(view: string, data: any): WidgetContent {
  switch (view) {
    case 'overview':
      return {kind: 'tiles', minTileWidth: 110, tiles: [
        {label: 'Queries', value: data.queries.toLocaleString('en-GB'), detail: 'Last hour'},
        {label: 'Blocked', value: data.blocked.toLocaleString('en-GB')},
        {label: 'Cached', value: data.cached.toLocaleString('en-GB')},
        {label: 'Failed', value: data.failed.toLocaleString('en-GB')},
        {label: 'Clients', value: String(data.clients)},
        {label: 'Zones', value: String(data.zones), detail: `Version ${data.version}`},
      ]};
    case 'top-domains':
      return {kind: 'rows', rows: rankedRows(data), emptyText: 'No queries yet'};
    case 'top-blocked':
      return {kind: 'rows', rows: rankedRows(data), emptyText: 'Nothing blocked yet'};
    case 'top-clients':
      return {kind: 'rows', rows: rankedRows(data), emptyText: 'No clients yet'};
    case 'zones':
      return {kind: 'rows', emptyText: 'No zones set up', rows: data.map((zone: any): Row => ({
        title: zone.name,
        subtitle: zone.type ?? undefined,
        status: zone.disabled ? 'idle' : 'good',
        meta: [zone.dnssec && zone.dnssec !== 'Unsigned' ? zone.dnssec : shortDateTime(zone.modified)],
      }))};
    case 'updates':
      if (data.updateAvailable) {
        return {kind: 'message', icon: 'pi-arrow-circle-up', tone: 'warning', text: `${data.latestVersion ?? 'A new version'} available`, detail: `Running ${data.version}`};
      }
      return {kind: 'message', icon: 'pi-check-circle', tone: 'good', text: 'Up to date', detail: data.version};
    default:
      return {kind: 'message', icon: 'pi-question-circle', tone: 'muted', text: 'Unknown widget'};
  }
}
