import {Row, shortDateTime, WidgetContent} from '../shared/data-widget/widget-content';

const EVENTS: Record<string, string> = {indexerQuery: 'Search', indexerRss: 'RSS', releaseGrabbed: 'Grab', indexerAuth: 'Sign-in', indexerInfo: 'Info'};

export function presentProwlarr(view: string, data: any): WidgetContent {
  switch (view) {
    case 'overview':
      return {kind: 'tiles', minTileWidth: 110, tiles: [
        {label: 'Indexers', value: String(data.indexers), detail: `${data.enabled} enabled`},
        {label: 'Queries', value: data.queries.toLocaleString('en-GB')},
        {label: 'Grabs', value: data.grabs.toLocaleString('en-GB')},
        {label: 'Failed', value: data.failed.toLocaleString('en-GB')},
        {label: 'Apps', value: String(data.applications)},
        {label: 'Health issues', value: String(data.healthIssues), detail: `Version ${data.version}`},
      ]};
    case 'indexers':
      return {kind: 'rows', summary: `${data.length} ${data.length === 1 ? 'indexer' : 'indexers'}`, emptyText: 'No indexers added yet', rows: data.map((indexer: any): Row => ({
        title: indexer.name,
        subtitle: [indexer.protocol, indexer.privacy].filter(Boolean).join(' · ') || undefined,
        status: !indexer.enabled ? 'idle' : indexer.failed > 0 ? 'warning' : 'good',
        meta: [`${indexer.queries} ${indexer.queries === 1 ? 'query' : 'queries'}`, `${indexer.grabs} ${indexer.grabs === 1 ? 'grab' : 'grabs'}`, ...(indexer.failed > 0 ? [`${indexer.failed} failed`] : [])],
        tooltip: indexer.responseMs > 0 ? `Average response ${indexer.responseMs} ms` : '',
      }))};
    case 'applications':
      return {kind: 'rows', emptyText: 'No applications connected', rows: data.map((application: any): Row => ({
        title: application.name,
        subtitle: application.type ?? undefined,
        meta: [application.syncLevel ?? '-'],
      }))};
    case 'history':
      return {kind: 'rows', emptyText: 'No activity yet', rows: data.map((entry: any): Row => ({
        title: entry.query || EVENTS[entry.event] || entry.event,
        subtitle: entry.indexer ?? undefined,
        status: entry.successful ? 'good' : 'bad',
        meta: [EVENTS[entry.event] ?? entry.event, shortDateTime(entry.date)],
      }))};
    case 'health':
      if (data.length === 0) {
        return {kind: 'message', icon: 'pi-check-circle', tone: 'good', text: 'No health issues'};
      }
      return {kind: 'rows', emptyText: '', rows: data.map((issue: any): Row => ({
        title: issue.message,
        status: issue.level === 'error' ? 'bad' : issue.level === 'warning' ? 'warning' : 'idle',
        tooltip: issue.message,
      }))};
    default:
      return {kind: 'message', icon: 'pi-question-circle', tone: 'muted', text: 'Unknown widget'};
  }
}
