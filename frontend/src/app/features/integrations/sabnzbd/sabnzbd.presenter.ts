import {formatBytes, formatPercent, formatRate} from '../shared/format';
import {Row, shortDateTime, WidgetContent} from '../shared/data-widget/widget-content';

export function presentSabnzbd(view: string, data: any): WidgetContent {
  switch (view) {
    case 'overview':
      return {kind: 'tiles', minTileWidth: 110, tiles: [
        {label: 'Status', value: data.status ?? '-'},
        {label: 'Speed', value: formatRate(data.speed)},
        {label: 'Queue', value: String(data.queued), detail: data.queued > 0 ? `${formatBytes(data.leftBytes)} left` : undefined},
        {label: 'Today', value: formatBytes(data.day), detail: `This month ${formatBytes(data.month)}`},
        {label: 'Free space', value: formatBytes(data.freeBytes), detail: `Version ${data.version}`},
      ]};
    case 'queue':
      return {kind: 'rows', emptyText: 'Nothing is queued', rows: data.map((item: any): Row => ({
        title: item.name,
        subtitle: item.category && item.category !== '*' ? item.category : undefined,
        status: item.status === 'Downloading' ? 'good' : item.status === 'Paused' ? 'idle' : 'warning',
        meta: [formatPercent(item.percent), item.timeLeft ?? item.status],
        barPercent: item.percent,
        tooltip: `${item.status} · ${formatBytes(item.sizeBytes)}`,
      }))};
    case 'history':
      return {kind: 'rows', emptyText: 'No downloads yet', rows: data.map((item: any): Row => ({
        title: item.name,
        subtitle: item.category && item.category !== '*' ? item.category : undefined,
        status: item.status === 'Completed' ? 'good' : item.status === 'Failed' ? 'bad' : 'warning',
        meta: [item.size > 0 ? formatBytes(item.size) : item.status, shortDateTime(item.completed)],
        tooltip: item.failure ?? '',
      }))};
    case 'warnings':
      if (data.length === 0) {
        return {kind: 'message', icon: 'pi-check-circle', tone: 'good', text: 'No warnings'};
      }
      return {kind: 'rows', emptyText: '', rows: data.map((warning: any): Row => ({
        title: warning.text,
        status: warning.level === 'ERROR' ? 'bad' : 'warning',
        meta: [shortDateTime(warning.time)],
        tooltip: warning.text,
      }))};
    default:
      return {kind: 'message', icon: 'pi-question-circle', tone: 'muted', text: 'Unknown widget'};
  }
}
