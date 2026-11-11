import {Row, shortDateTime, WidgetContent} from '../shared/data-widget/widget-content';

function alertRow(alert: any): Row {
  return {
    title: alert.name,
    subtitle: alert.instance ?? alert.severity ?? undefined,
    status: alert.state !== 'active' ? 'idle' : alert.severity === 'critical' ? 'bad' : 'warning',
    meta: [shortDateTime(alert.since)],
    tooltip: alert.summary ?? '',
    actions: alert.state === 'active'
      ? [{label: 'Silence for 1 hour', icon: 'pi-volume-off', action: 'silence', params: {labels: alert.labels}, confirm: `Silence ${alert.name} for an hour?`}]
      : [],
  };
}

export function presentAlertmanager(view: string, data: any): WidgetContent {
  switch (view) {
    case 'overview':
      return {kind: 'tiles', minTileWidth: 110, tiles: [
        {label: 'Active', value: String(data.active)},
        {label: 'Suppressed', value: String(data.suppressed)},
        {label: 'Silences', value: String(data.silences)},
        {label: 'Receivers', value: String(data.receivers)},
        {label: 'Cluster', value: data.cluster ?? '-', detail: `Version ${data.version}`},
      ]};
    case 'alerts': {
      const active = data.filter((alert: any) => alert.state === 'active');
      if (active.length === 0) {
        return {kind: 'message', icon: 'pi-check-circle', tone: 'good', text: 'No active alerts'};
      }
      return {kind: 'rows', rows: active.map(alertRow), emptyText: ''};
    }
    case 'suppressed':
      return {kind: 'rows', rows: data.filter((alert: any) => alert.state === 'suppressed').map(alertRow), emptyText: 'No suppressed alerts'};
    case 'silences':
      return {kind: 'rows', emptyText: 'No silences', rows: data.map((silence: any): Row => ({
        title: silence.comment || silence.matchers,
        subtitle: silence.author ?? undefined,
        status: silence.state === 'active' ? 'good' : 'idle',
        meta: [`Ends ${shortDateTime(silence.ends)}`],
        tooltip: silence.matchers,
        actions: silence.state === 'active'
          ? [{label: 'Expire', icon: 'pi-times', action: 'expire', params: {silenceId: silence.id}, confirm: `End the silence "${silence.comment || silence.matchers}" now?`, danger: true}]
          : [],
      }))};
    default:
      return {kind: 'message', icon: 'pi-question-circle', tone: 'muted', text: 'Unknown widget'};
  }
}
