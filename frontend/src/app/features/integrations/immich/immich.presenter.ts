import {formatBytes, formatPercent} from '../shared/format';
import {percentOf, Row, shortDateTime, WidgetContent} from '../shared/data-widget/widget-content';

function count(value: number): string {
  return value.toLocaleString('en-GB');
}

function items(value: number): string {
  return `${count(value)} ${value === 1 ? 'item' : 'items'}`;
}

/** Queue names arrive in camelCase, such as thumbnailGeneration. */
function queueTitle(name: string): string {
  const words = name.replace(/([A-Z])/g, ' $1').toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

function queueRow(queue: any): Row {
  const meta: string[] = [];
  if (queue.paused) {
    meta.push('Paused');
  }
  if (queue.failed > 0) {
    meta.push(`${count(queue.failed)} failed`);
  }
  meta.push(queue.active + queue.waiting > 0 ? `${count(queue.active)} active · ${count(queue.waiting)} waiting` : 'Idle');
  return {
    title: queueTitle(queue.name),
    status: queue.failed > 0 ? 'bad' : queue.paused ? 'warning' : queue.active + queue.waiting > 0 ? 'good' : 'idle',
    meta,
  };
}

function userRow(user: any): Row {
  const usage = formatBytes(user.usage);
  return {
    title: user.name,
    subtitle: `${count(user.photos)} photos · ${count(user.videos)} videos`,
    meta: [user.quota === null ? `${usage} · no limit` : `${usage} / ${formatBytes(user.quota)}`],
    barPercent: user.quota === null ? undefined : percentOf(user.usage, user.quota),
  };
}

export function presentImmich(view: string, data: any): WidgetContent {
  switch (view) {
    case 'overview':
      return {kind: 'tiles', minTileWidth: 170, tiles: [
        {label: 'Photos', value: count(data.photos)},
        {label: 'Videos', value: count(data.videos)},
        {label: 'Library size', value: formatBytes(data.usage)},
        {label: 'Users', value: count(data.users)},
        {label: 'Disk used', value: formatPercent(data.diskPercent)},
        {label: 'Version', value: data.version},
      ]};
    case 'storage':
      return {kind: 'tiles', minTileWidth: 120, heading: `${formatPercent(data.diskPercent)} of the disk used`, tiles: [
        {label: 'Used', value: formatBytes(data.diskUsed), detail: `of ${formatBytes(data.diskTotal)}`},
        {label: 'Free', value: formatBytes(data.diskFree)},
        {label: 'Photos', value: formatBytes(data.photosSize)},
        {label: 'Videos', value: formatBytes(data.videosSize)},
      ]};
    case 'users':
      return {kind: 'rows', rows: data.map(userRow), emptyText: 'No users'};
    case 'queues': {
      const busy = data.filter((queue: any) => queue.active + queue.waiting > 0).length;
      return {kind: 'rows', summary: busy > 0 ? `${busy} of ${data.length} queues working` : 'All queues idle', rows: data.map(queueRow), emptyText: 'No queues'};
    }
    case 'version':
      return data.updateAvailable
        ? {kind: 'message', icon: 'pi-arrow-circle-up', tone: 'warning', text: `${data.latest} available`, detail: `Running ${data.current}`}
        : {kind: 'message', icon: 'pi-check-circle', tone: 'good', text: 'Up to date', detail: data.current};
    case 'albums':
      return {kind: 'rows', emptyText: 'No albums', rows: data.map((album: any): Row => ({
        title: album.name,
        subtitle: album.shared ? 'shared' : undefined,
        meta: [items(album.assets), shortDateTime(album.lastUpdated)],
      }))};
    case 'libraries':
      return {kind: 'rows', emptyText: 'No external libraries', rows: data.map((library: any): Row => ({
        title: library.name,
        subtitle: `${library.importPaths} ${library.importPaths === 1 ? 'path' : 'paths'}`,
        meta: [items(library.assets), library.refreshed ? `Scanned ${shortDateTime(library.refreshed)}` : 'Never scanned'],
      }))};
    case 'features':
      return {kind: 'rows', emptyText: 'No features reported', rows: data.features.map((feature: any): Row => ({
        title: feature.name,
        status: feature.enabled ? 'good' : 'idle',
        meta: [feature.enabled ? 'On' : 'Off'],
      }))};
    default:
      return {kind: 'message', icon: 'pi-question-circle', tone: 'muted', text: 'Unknown widget'};
  }
}
