import {formatBytes, formatDuration, formatPercent, formatRate} from '../shared/format';
import {chartContent} from '../shared/data-widget/widget-content';
import {Row, RowStatus, WidgetContent} from '../shared/data-widget/widget-content';

function containerStatus(status: string): RowStatus {
  if (status === 'running' || status === 'healthy') {
    return 'good';
  }
  return status === 'unhealthy' ? 'bad' : 'idle';
}

export function presentGlances(view: string, data: any): WidgetContent {
  switch (view) {
    case 'overview':
      return {kind: 'tiles', heading: data.hostname, minTileWidth: 130, tiles: [
        {label: 'CPU', value: formatPercent(data.cpuPercent)},
        {label: 'Memory', value: formatPercent(data.memoryPercent), detail: `${formatBytes(data.memoryUsed)} / ${formatBytes(data.memoryTotal)}`},
        {label: 'Load', value: data.load.toFixed(2), detail: `${data.cores} cores`},
        {label: 'Uptime', value: data.uptimeSeconds === null ? '-' : formatDuration(data.uptimeSeconds), detail: `Glances ${data.version}`},
      ]};
    case 'filesystems':
      return {kind: 'rows', emptyText: 'No file systems reported', rows: data.map((fs: any): Row => ({
        title: fs.mount,
        subtitle: fs.type,
        meta: [`${formatBytes(fs.used)} / ${formatBytes(fs.total)}`, formatPercent(fs.percent)],
        barPercent: fs.percent,
        tooltip: fs.device,
      }))};
    case 'network':
      return {kind: 'rows', emptyText: 'No network interfaces reported', rows: data.map((network: any): Row => ({
        title: network.name,
        meta: [`↓ ${formatRate(network.receiveRate)}`, `↑ ${formatRate(network.sendRate)}`],
      }))};
    case 'containers':
      return {kind: 'rows', summary: `${data.length} ${data.length === 1 ? 'container' : 'containers'}`, emptyText: 'No containers reported', rows: data.map((container: any): Row => ({
        title: container.name,
        subtitle: container.image ?? undefined,
        status: containerStatus(container.status),
        meta: container.cpuPercent !== null
          ? [`${formatPercent(container.cpuPercent)} CPU`, formatBytes(container.memoryUsed ?? 0)]
          : [container.status],
        tooltip: container.uptime ? `Up ${container.uptime}` : '',
      }))};
    case 'processes':
      return {kind: 'rows', emptyText: 'No processes reported', rows: data.map((process: any): Row => ({
        title: process.name,
        subtitle: process.user ?? undefined,
        meta: [`${formatPercent(process.cpuPercent)} CPU`, `${formatPercent(process.memoryPercent)} RAM`],
        tooltip: `PID ${process.pid}`,
      }))};
    case 'sensors':
      return {kind: 'rows', emptyText: 'No sensors reported', rows: data.map((sensor: any): Row => ({
        title: sensor.name,
        meta: [`${sensor.value} ${sensor.unit ?? ''}`.trim()],
      }))};
    case 'history':
      return chartContent(data, 'CPU and memory', formatPercent, 100);
    default:
      return {kind: 'message', icon: 'pi-question-circle', tone: 'muted', text: 'Unknown widget'};
  }
}
