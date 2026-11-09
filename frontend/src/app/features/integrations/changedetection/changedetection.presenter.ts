import {Row, RowStatus, shortDateTime, WidgetContent} from '../shared/data-widget/widget-content';

function watchStatus(watch: any): RowStatus {
  if (watch.error) {
    return 'bad';
  }
  if (watch.paused) {
    return 'idle';
  }
  return watch.unviewed ? 'warning' : 'good';
}

function watchRow(watch: any): Row {
  return {
    title: watch.name,
    status: watchStatus(watch),
    meta: [watch.lastChanged ? `Changed ${shortDateTime(watch.lastChanged)}` : watch.paused ? 'Paused' : `Checked ${shortDateTime(watch.lastChecked)}`],
    tooltip: watch.error ?? watch.url ?? '',
  };
}

export function presentChangedetection(view: string, data: any): WidgetContent {
  switch (view) {
    case 'overview':
      return {kind: 'tiles', minTileWidth: 110, tiles: [
        {label: 'Watches', value: String(data.watches)},
        {label: 'Unviewed', value: String(data.unviewed)},
        {label: 'Failing', value: String(data.failing)},
        {label: 'Paused', value: String(data.paused)},
        {label: 'Queued', value: String(data.queued), detail: data.updateAvailable ? 'Update available' : `Version ${data.version}`},
      ]};
    case 'changes': {
      const changed = data.filter((watch: any) => watch.unviewed);
      if (changed.length === 0) {
        return {kind: 'message', icon: 'pi-check-circle', tone: 'good', text: 'No new changes'};
      }
      return {kind: 'rows', rows: changed.map(watchRow), emptyText: ''};
    }
    case 'errors': {
      const failing = data.filter((watch: any) => watch.error);
      if (failing.length === 0) {
        return {kind: 'message', icon: 'pi-check-circle', tone: 'good', text: 'All sites are reachable'};
      }
      return {kind: 'rows', rows: failing.map(watchRow), emptyText: ''};
    }
    case 'watches':
      return {kind: 'rows', summary: `${data.length} ${data.length === 1 ? 'watch' : 'watches'}`, rows: data.map(watchRow), emptyText: 'Nothing is being watched'};
    default:
      return {kind: 'message', icon: 'pi-question-circle', tone: 'muted', text: 'Unknown widget'};
  }
}
