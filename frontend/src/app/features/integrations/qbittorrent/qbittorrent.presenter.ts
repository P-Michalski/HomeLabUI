import {formatBytes, formatDuration, formatPercent, formatRate} from '../shared/format';
import {chartContent} from '../shared/data-widget/widget-content';
import {Row, RowStatus, WidgetContent} from '../shared/data-widget/widget-content';

const GROUP_STATUS: Record<string, RowStatus> = {downloading: 'warning', seeding: 'good', problem: 'bad', stopped: 'idle'};

function torrentRow(torrent: any): Row {
  const active = torrent.downloadRate > 0 || torrent.uploadRate > 0;
  return {
    title: torrent.name,
    subtitle: torrent.category || undefined,
    status: GROUP_STATUS[torrent.group],
    meta: [
      formatPercent(torrent.percent),
      ...(active ? [`↓ ${formatRate(torrent.downloadRate)}`, `↑ ${formatRate(torrent.uploadRate)}`] : [torrent.state]),
      ...(torrent.secondsLeft === null ? [] : [formatDuration(torrent.secondsLeft)]),
    ],
    barPercent: torrent.percent,
    actions: [torrent.group === 'stopped'
      ? {label: 'Resume', icon: 'pi-play', action: 'resume', params: {hash: torrent.hash}, confirm: `Resume ${torrent.name}?`}
      : {label: 'Pause', icon: 'pi-pause', action: 'pause', params: {hash: torrent.hash}, confirm: `Pause ${torrent.name}?`, danger: true}],
    tooltip: torrent.size > 0 ? `${formatBytes(torrent.size)} · ratio ${torrent.ratio.toFixed(2)}` : '',
  };
}

export function presentQbittorrent(view: string, data: any): WidgetContent {
  switch (view) {
    case 'overview':
      return {kind: 'tiles', minTileWidth: 110, tiles: [
        {label: 'Download', value: formatRate(data.downloadRate)},
        {label: 'Upload', value: formatRate(data.uploadRate)},
        {label: 'Torrents', value: String(data.torrents), detail: `${data.downloading} downloading`},
        {label: 'Seeding', value: String(data.seeding), detail: `${data.stopped} stopped`},
        {label: 'Problems', value: String(data.problems)},
        {label: 'Free space', value: formatBytes(data.freeSpace), detail: `${data.version} · ${data.connection}`},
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
    case 'categories':
      return {kind: 'rows', emptyText: 'No torrents added yet', rows: data.map((category: any): Row => ({
        title: category.name,
        meta: [`${category.torrents} ${category.torrents === 1 ? 'torrent' : 'torrents'}`, ...(category.size > 0 ? [formatBytes(category.size)] : [])],
      }))};
    case 'history':
      return chartContent(data, 'Transfer speed', formatRate, null);
    default:
      return {kind: 'message', icon: 'pi-question-circle', tone: 'muted', text: 'Unknown widget'};
  }
}
