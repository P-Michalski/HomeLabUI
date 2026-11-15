import {Row, RowStatus, shortDateTime, WidgetContent} from '../shared/data-widget/widget-content';

/** The same severity labels the backend counts as critical when it raises a problem. */
const CRITICAL = ['critical', 'high', 'error', 'page', 'p1'];

const STATE: Record<string, string> = {
  firing: 'Firing',
  pending: 'Pending',
  error: 'Cannot be evaluated',
  nodata: 'No data',
  inactive: 'Normal',
};

function alertStatus(rule: any): RowStatus {
  if (rule.state === 'firing') return CRITICAL.includes(String(rule.severity ?? '').toLowerCase()) ? 'bad' : 'warning';
  if (rule.state === 'error' || rule.state === 'pending') return 'warning';
  return rule.state === 'inactive' ? 'good' : 'idle';
}

export function presentGrafana(view: string, data: any): WidgetContent {
  switch (view) {
    case 'overview':
      return {kind: 'tiles', minTileWidth: 90,
        heading: [data.version ? `Grafana ${data.version}` : null, data.updateAvailable && data.latestVersion ? `Update to ${data.latestVersion}` : null]
          .filter(Boolean).join(' · ') || undefined,
        tiles: [
          {label: 'Firing', value: String(data.alertsFiring)},
          {label: 'Pending', value: String(data.alertsPending)},
          {label: 'Datasources', value: `${data.datasources - data.datasourcesFailing}/${data.datasources}`, detail: 'Working'},
          {label: 'Dashboards', value: String(data.dashboards)},
        ]};
    case 'alerts': {
      const firing = data.filter((rule: any) => rule.state === 'firing').length;
      return {kind: 'rows', summary: `${firing} of ${data.length} firing`, emptyText: 'No alert rules', rows: data.map((rule: any): Row => ({
        title: rule.name,
        subtitle: [rule.folder, rule.summary].filter(Boolean).join(' · ') || undefined,
        status: alertStatus(rule),
        meta: [STATE[rule.state] ?? rule.state, ...(rule.severity ? [rule.severity] : []), ...(rule.activeSince ? [shortDateTime(rule.activeSince)] : [])],
      }))};
    }
    case 'datasources':
      return {kind: 'rows', emptyText: 'No datasources', rows: data.map((source: any): Row => ({
        title: source.name,
        subtitle: [source.type, source.isDefault ? 'Default' : null].filter(Boolean).join(' · ') || undefined,
        status: source.healthy === true ? 'good' : source.healthy === false ? 'bad' : 'idle',
        meta: [source.healthy === true ? 'Working' : source.healthy === false ? 'Not working' : 'No health check'],
        tooltip: source.message ?? undefined,
      }))};
    case 'dashboards':
      return {kind: 'rows', summary: `${data.length} dashboards`, emptyText: 'No dashboards', rows: data.map((dashboard: any): Row => ({
        title: dashboard.title,
        subtitle: dashboard.folder,
        meta: dashboard.tags?.length ? dashboard.tags.slice(0, 3) : [],
        tooltip: dashboard.path ?? undefined,
      }))};
    default:
      return {kind: 'message', icon: 'pi-question-circle', tone: 'muted', text: 'Unknown widget'};
  }
}
