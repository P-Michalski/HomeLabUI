import {formatDuration, formatPercent, formatRate} from '../shared/format';
import {chartContent} from '../shared/data-widget/widget-content';
import {percentOf, Row, shortDateTime, WidgetContent} from '../shared/data-widget/widget-content';

function gib(value: number): string {
  return `${value.toFixed(1)} GiB`;
}

export function presentNetdata(view: string, data: any): WidgetContent {
  switch (view) {
    case 'overview':
      return {kind: 'tiles', heading: data.host ?? undefined, minTileWidth: 110, tiles: [
        {label: 'CPU', value: formatPercent(data.cpuPercent)},
        {label: 'Memory', value: formatPercent(data.memoryPercent), detail: `${gib(data.memoryUsedMib / 1024)} / ${gib(data.memoryTotalMib / 1024)}`},
        {label: 'Load', value: data.load.toFixed(2), detail: `${data.cores} cores`},
        {label: 'Uptime', value: formatDuration(data.uptimeSeconds)},
        {label: 'Warnings', value: String(data.warnings)},
        {label: 'Critical', value: String(data.critical), detail: `Netdata ${data.version}`},
      ]};
    case 'alarms':
      if (data.length === 0) {
        return {kind: 'message', icon: 'pi-check-circle', tone: 'good', text: 'No active alarms'};
      }
      return {kind: 'rows', emptyText: '', rows: data.map((alarm: any): Row => ({
        title: alarm.info ?? alarm.name,
        subtitle: alarm.chart ?? undefined,
        status: alarm.status === 'CRITICAL' ? 'bad' : 'warning',
        meta: [alarm.value ?? alarm.status, shortDateTime(alarm.since)],
        tooltip: alarm.name,
      }))};
    case 'throughput':
      return {kind: 'rows', emptyText: '', rows: [
        {title: 'Network', meta: [`↓ ${formatRate(data.networkReceive)}`, `↑ ${formatRate(data.networkSend)}`]},
        {title: 'Disks', meta: [`Read ${formatRate(data.diskRead)}`, `Write ${formatRate(data.diskWrite)}`]},
      ]};
    case 'disk-space':
      return {kind: 'rows', emptyText: 'No disks reported', rows: data.map((disk: any): Row => ({
        title: disk.mount,
        meta: [`${gib(disk.usedGib)} / ${gib(disk.totalGib)}`],
        barPercent: percentOf(disk.usedGib, disk.totalGib),
      }))};
    case 'history':
      return chartContent(data, 'CPU and memory', formatPercent, 100);
    default:
      return {kind: 'message', icon: 'pi-question-circle', tone: 'muted', text: 'Unknown widget'};
  }
}
