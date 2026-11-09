import {Row, RowStatus, shortDateTime, WidgetContent} from '../shared/data-widget/widget-content';

function targetRow(target: any): Row {
  return {
    title: target.instance,
    subtitle: target.job,
    status: target.health === 'up' ? 'good' : target.health === 'down' ? 'bad' : 'idle',
    meta: target.health === 'up' ? [`${Math.round(target.scrapeSeconds * 1000)} ms`] : [target.health],
    tooltip: target.lastError ?? '',
  };
}

function ruleStatus(rule: any): RowStatus {
  if (rule.health !== 'ok') {
    return rule.health === 'unknown' ? 'idle' : 'bad';
  }
  if (rule.state === 'firing') {
    return 'bad';
  }
  return rule.state === 'pending' ? 'warning' : 'good';
}

export function presentPrometheus(view: string, data: any): WidgetContent {
  switch (view) {
    case 'overview':
      return {kind: 'tiles', minTileWidth: 110, tiles: [
        {label: 'Targets up', value: `${data.targetsUp} / ${data.targetsTotal}`},
        {label: 'Firing', value: String(data.firingAlerts)},
        {label: 'Pending', value: String(data.pendingAlerts)},
        {label: 'Series', value: data.series.toLocaleString('en-GB')},
        {label: 'Retention', value: data.retention ?? '-'},
        {label: 'Config', value: data.configLoaded ? 'Loaded' : 'Failed', detail: `Prometheus ${data.version}`},
      ]};
    case 'targets':
      return {kind: 'rows', summary: `${data.length} ${data.length === 1 ? 'target' : 'targets'}`, rows: data.map(targetRow), emptyText: 'No targets configured'};
    case 'down-targets': {
      const down = data.filter((target: any) => target.health !== 'up');
      if (down.length === 0) {
        return {kind: 'message', icon: 'pi-check-circle', tone: 'good', text: 'All targets are up'};
      }
      return {kind: 'rows', rows: down.map(targetRow), emptyText: ''};
    }
    case 'alerts':
      if (data.length === 0) {
        return {kind: 'message', icon: 'pi-check-circle', tone: 'good', text: 'No active alerts'};
      }
      return {kind: 'rows', emptyText: '', rows: data.map((alert: any): Row => ({
        title: alert.name,
        subtitle: alert.severity ?? undefined,
        status: alert.state === 'firing' ? 'bad' : 'warning',
        meta: [alert.state, shortDateTime(alert.activeSince)],
        tooltip: alert.summary ?? '',
      }))};
    case 'rules':
      return {kind: 'rows', summary: `${data.length} ${data.length === 1 ? 'rule' : 'rules'}`, emptyText: 'No rules configured', rows: data.map((rule: any): Row => ({
        title: rule.name,
        subtitle: rule.group,
        status: ruleStatus(rule),
        meta: [rule.type === 'alerting' ? rule.state : 'recording'],
        tooltip: rule.lastError ?? '',
      }))};
    case 'top-metrics':
      return {kind: 'rows', emptyText: 'No metrics stored yet', rows: data.map((metric: any): Row => ({
        title: metric.name,
        meta: [`${metric.series.toLocaleString('en-GB')} series`],
      }))};
    default:
      return {kind: 'message', icon: 'pi-question-circle', tone: 'muted', text: 'Unknown widget'};
  }
}
