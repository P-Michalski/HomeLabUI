import {formatBytes, formatDuration, formatPercent} from '../shared/format';
import {Row, shortDateTime, WidgetContent} from '../shared/data-widget/widget-content';

export function presentAudiobookshelf(view: string, data: any): WidgetContent {
  switch (view) {
    case 'overview':
      return {kind: 'tiles', minTileWidth: 110, tiles: [
        {label: 'Listening', value: String(data.listening)},
        {label: 'Items', value: data.items.toLocaleString('en-GB'), detail: `${data.libraries} ${data.libraries === 1 ? 'library' : 'libraries'}`},
        {label: 'Authors', value: data.authors.toLocaleString('en-GB')},
        {label: 'Total length', value: formatDuration(data.durationSeconds)},
        {label: 'On disk', value: formatBytes(data.size), detail: `Version ${data.version}`},
      ]};
    case 'libraries':
      return {kind: 'rows', emptyText: 'No libraries set up', rows: data.map((library: any): Row => ({
        title: library.name,
        subtitle: library.type ?? undefined,
        meta: [`${library.items} ${library.items === 1 ? 'item' : 'items'}`, formatBytes(library.size)],
        tooltip: `Total length ${formatDuration(library.durationSeconds)}`,
      }))};
    case 'recently-added':
      return {kind: 'rows', emptyText: 'Nothing added yet', rows: data.map((item: any): Row => ({
        title: item.title,
        subtitle: item.author ?? undefined,
        meta: [shortDateTime(item.added)],
        tooltip: item.library,
      }))};
    case 'listening':
      if (data.length === 0) {
        return {kind: 'message', icon: 'pi-pause-circle', tone: 'muted', text: 'Nobody is listening'};
      }
      return {kind: 'rows', emptyText: '', rows: data.map((session: any): Row => ({
        title: session.title,
        subtitle: session.author ?? undefined,
        status: 'good',
        meta: [formatPercent(session.percent), ...(session.device ? [session.device] : [])],
        barPercent: session.percent,
      }))};
    default:
      return {kind: 'message', icon: 'pi-question-circle', tone: 'muted', text: 'Unknown widget'};
  }
}
