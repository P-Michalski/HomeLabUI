import {formatBytes, formatPercent} from '../shared/format';
import {percentOf, Presenter, Row, shortDateTime, WidgetContent} from '../shared/data-widget/widget-content';

function scheduledRow(item: any): Row {
  return {
    title: item.title,
    subtitle: item.detail ?? undefined,
    status: item.downloaded ? 'good' : undefined,
    meta: item.date ? [shortDateTime(item.date)] : [],
  };
}

function dateWithYear(epochSeconds: number): string {
  return new Date(epochSeconds * 1000).toLocaleDateString('en-GB', {day: '2-digit', month: 'short', year: 'numeric'});
}

function present(noun: string, nounPlural: string, view: string, data: any): WidgetContent {
  switch (view) {
    case 'overview':
      return {kind: 'tiles', minTileWidth: 120, tiles: [
        {label: nounPlural[0].toUpperCase() + nounPlural.slice(1), value: String(data.titles), detail: `${data.monitored} monitored`},
        {label: 'Missing', value: String(data.missing)},
        {label: 'Queue', value: String(data.queued)},
        {label: 'Health issues', value: String(data.healthIssues)},
        {label: 'On disk', value: formatBytes(data.sizeOnDisk), detail: `Version ${data.version}`},
      ]};
    case 'library':
      return {kind: 'rows', summary: `${data.total} ${data.total === 1 ? noun : nounPlural}`, emptyText: `No ${nounPlural} added yet`, rows: data.items.map((item: any): Row => ({
        title: item.title,
        subtitle: item.detail ?? undefined,
        status: item.percent >= 100 ? 'good' : item.monitored ? 'warning' : 'idle',
        meta: [formatPercent(item.percent), ...(item.size > 0 ? [formatBytes(item.size)] : [])],
      }))};
    case 'queue':
      return {kind: 'rows', emptyText: 'Nothing is downloading', rows: data.map((item: any): Row => ({
        title: item.title,
        subtitle: item.status ?? undefined,
        meta: [formatPercent(item.percent), ...(item.timeLeft ? [item.timeLeft] : [])],
        barPercent: item.percent,
      }))};
    case 'upcoming':
      return {kind: 'rows', rows: data.map(scheduledRow), emptyText: 'Nothing in the next 30 days'};
    case 'missing':
      if (data.total === 0) {
        return {kind: 'message', icon: 'pi-check-circle', tone: 'good', text: 'Nothing is missing'};
      }
      return {kind: 'rows', summary: `${data.total} missing`, rows: data.items.map((item: any): Row => ({...scheduledRow(item), meta: item.date ? [dateWithYear(item.date)] : []})), emptyText: ''};
    case 'health':
      if (data.length === 0) {
        return {kind: 'message', icon: 'pi-check-circle', tone: 'good', text: 'No health issues'};
      }
      return {kind: 'rows', emptyText: '', rows: data.map((issue: any): Row => ({
        title: issue.message,
        status: issue.level === 'error' ? 'bad' : issue.level === 'warning' ? 'warning' : 'idle',
        tooltip: issue.message,
      }))};
    case 'disks':
      return {kind: 'rows', emptyText: 'No disks reported', rows: data.map((disk: any): Row => {
        const used = disk.total - disk.free;
        return {title: disk.path, meta: [`${formatBytes(used)} / ${formatBytes(disk.total)}`], barPercent: percentOf(used, disk.total)};
      })};
    default:
      return {kind: 'message', icon: 'pi-question-circle', tone: 'muted', text: 'Unknown widget'};
  }
}

export const presentSonarr: Presenter = (view, data) => present('series', 'series', view, data);
export const presentRadarr: Presenter = (view, data) => present('movie', 'movies', view, data);
export const presentLidarr: Presenter = (view, data) => present('artist', 'artists', view, data);
