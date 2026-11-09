import {formatBytes, formatDuration, formatPercent, formatRate} from '../shared/format';
import {Row, RowStatus, WidgetContent} from '../shared/data-widget/widget-content';

const GROUP_STATUS: Record<string, RowStatus> = {downloading: 'warning', seeding: 'good', problem: 'bad', stopped: 'idle'};

function torrentRow(torrent: any): Row {
  const active = torrent.downloadRate > 0 || torrent.uploadRate > 0;
  return {
    title: torrent.name,
    subtitle: torrent.labels.join(', ') || undefined,
    status: GROUP_STATUS[torrent.group],
    meta: [
      formatPercent(torrent.percent),
      ...(active ? [`↓ ${formatRate(torrent.downloadRate)}`, `↑ ${formatRate(torrent.uploadRate)}`] : [torrent.group]),
      ...(torrent.secondsLeft === null ? [] : [formatDuration(torrent.secondsLeft)]),
    ],
    barPercent: torrent.percent,
    tooltip: torrent.error ?? (torrent.size > 0 ? `${formatBytes(torrent.size)} · ratio ${torrent.ratio.toFixed(2)}` : ''),
  };
}

export function presentTransmission(view: string, data: any): WidgetContent {
  switch (view) {
    case 'overview':
      return {kind: 'tiles', minTileWidth: 110, tiles: [
        {label: 'Download', value: formatRate(data.downloadRate)},
        {label: 'Upload', value: formatRate(data.uploadRate)},
        {label: 'Torrents', value: String(data.torrents), detail: `${data.downloading} downloading`},
        {label: 'Seeding', value: String(data.seeding), detail: `${data.stopped} stopped`},
        {label: 'Problems', value: String(data.problems)},
        {label: 'Free space', value: data.freeSpace === null ? '-' : formatBytes(data.freeSpace), detail: `Version ${String(data.version).split(' ')[0]}`},
      ]};
    case 'torrents':
      return {kind: 'rows', summary: `${data.total} ${data.total === 1 ? 'torrent' : 'torrents'}`, rows: data.items.map(torrentRow), emptyText: 'No torrents added yet'};
    case 'active':
      return {kind: 'rows', rows: data.items.map(torrentRow), emptyText: 'Nothing is transferring'};
    case 'problems':
      if (data.total === 0) {
        return {kind: 'message', icon: 'pi-check-circle', tone: 'good', text: 'No torrents with errors'};
      }
      return {kind: 'rows', emptyText: '', rows: data.items.map(torrentRow)};
    case 'labels':
      return {kind: 'rows', emptyText: 'No torrents added yet', rows: data.map((label: any): Row => ({
        title: label.name,
        meta: [`${label.torrents} ${label.torrents === 1 ? 'torrent' : 'torrents'}`, ...(label.size > 0 ? [formatBytes(label.size)] : [])],
      }))};
    default:
      return {kind: 'message', icon: 'pi-question-circle', tone: 'muted', text: 'Unknown widget'};
  }
}
