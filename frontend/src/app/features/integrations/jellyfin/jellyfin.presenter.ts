import {formatPercent} from '../shared/format';
import {chartContent} from '../shared/data-widget/widget-content';
import {Row, RowStatus, shortDateTime, WidgetContent} from '../shared/data-widget/widget-content';

function taskStatus(task: any): RowStatus {
  if (task.state !== 'Idle') {
    return 'warning';
  }
  if (task.lastResult === null) {
    return 'idle';
  }
  return task.lastResult === 'Completed' ? 'good' : 'bad';
}

function taskMeta(task: any): string[] {
  if (task.state !== 'Idle') {
    return task.percent === null ? [task.state] : [formatPercent(task.percent)];
  }
  return task.lastRun ? [shortDateTime(task.lastRun)] : ['Not run yet'];
}

export function presentJellyfin(view: string, data: any): WidgetContent {
  switch (view) {
    case 'overview':
      return {kind: 'tiles', heading: data.restartPending ? `${data.server} · restart needed` : data.server, minTileWidth: 110, tiles: [
        {label: 'Playing', value: String(data.playing)},
        {label: 'Movies', value: data.movies.toLocaleString('en-GB')},
        {label: 'Series', value: data.series.toLocaleString('en-GB')},
        {label: 'Episodes', value: data.episodes.toLocaleString('en-GB')},
        {label: 'Songs', value: data.songs.toLocaleString('en-GB'), detail: data.updateAvailable ? 'Update available' : `Version ${data.version}`},
      ]};
    case 'now-playing':
      if (data.length === 0) {
        return {kind: 'message', icon: 'pi-pause-circle', tone: 'muted', text: 'Nothing is playing'};
      }
      return {kind: 'rows', emptyText: '', rows: data.map((stream: any): Row => ({
        title: stream.title,
        subtitle: [stream.user, stream.device].filter(Boolean).join(' · ') || undefined,
        status: stream.paused ? 'idle' : 'good',
        meta: [stream.paused ? 'Paused' : stream.method ?? 'Playing', formatPercent(stream.percent)],
        barPercent: stream.percent,
      }))};
    case 'libraries':
      return {kind: 'rows', emptyText: 'No libraries set up', rows: data.map((library: any): Row => ({
        title: library.name,
        subtitle: library.type ?? undefined,
        meta: [`${library.locations.length} ${library.locations.length === 1 ? 'folder' : 'folders'}`],
        tooltip: library.locations.join(', '),
      }))};
    case 'recently-added':
      return {kind: 'rows', emptyText: 'Nothing added yet', rows: data.map((item: any): Row => ({
        title: item.title,
        subtitle: item.detail ? `${item.type} · ${item.detail}` : item.type,
        meta: [shortDateTime(item.added)],
      }))};
    case 'activity':
      return {kind: 'rows', emptyText: 'No activity yet', rows: data.map((entry: any): Row => ({
        title: entry.name,
        status: entry.severity === 'Error' || entry.severity === 'Critical' ? 'bad' : entry.severity === 'Warning' ? 'warning' : undefined,
        meta: [shortDateTime(entry.time)],
        tooltip: entry.name,
      }))};
    case 'tasks':
      return {kind: 'rows', emptyText: 'No scheduled tasks', rows: data.map((task: any): Row => ({
        title: task.name,
        subtitle: task.category ?? undefined,
        status: taskStatus(task),
        meta: taskMeta(task),
        tooltip: task.error ?? '',
      }))};
    case 'history':
      return chartContent(data, 'Active streams', (value: number) => String(Math.round(value)), null);
    default:
      return {kind: 'message', icon: 'pi-question-circle', tone: 'muted', text: 'Unknown widget'};
  }
}
