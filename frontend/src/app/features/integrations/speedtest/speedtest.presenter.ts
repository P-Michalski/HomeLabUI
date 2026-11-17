import {chartContent, Row, RowStatus, shortDateTime, WidgetContent} from '../shared/data-widget/widget-content';

/** "938 Mb/s", or "1.2 Gb/s" above a gigabit. */
export function formatBits(bits: number | null | undefined): string {
  if (bits === null || bits === undefined) return '-';
  return bits >= 1e9 ? `${(bits / 1e9).toFixed(2)} Gb/s` : `${Math.round(bits / 1e6)} Mb/s`;
}

/** A test uses the connection fully for about half a minute, so it always asks first. */
const RUN = [{label: 'Run test', icon: 'pi-play', action: 'run', confirm: 'Run a speed test now?'}];

/** Tiles are narrow: the number goes in the tile, the unit under it. */
function speedTile(bits: number | null | undefined): {value: string; detail: string} {
  if (bits === null || bits === undefined) return {value: '-', detail: ''};
  return bits >= 1e9 ? {value: (bits / 1e9).toFixed(2), detail: 'Gb/s'} : {value: String(Math.round(bits / 1e6)), detail: 'Mb/s'};
}

function formatPing(ms: number | null | undefined): string {
  return ms === null || ms === undefined ? '-' : `${ms < 10 ? ms.toFixed(1) : Math.round(ms)} ms`;
}

function resultStatus(result: any): RowStatus {
  if (result.status === 'failed') return 'bad';
  if (result.healthy === false) return 'warning';
  return result.status === 'completed' ? 'good' : 'idle';
}

function resultRow(result: any): Row {
  return {
    title: result.status === 'completed' ? `${formatBits(result.downloadBits)} ↓ · ${formatBits(result.uploadBits)} ↑` : result.status,
    subtitle: result.server ?? undefined,
    status: resultStatus(result),
    meta: [formatPing(result.ping), shortDateTime(result.time)],
    tooltip: [result.isp, result.healthy === false ? 'Below the thresholds' : null].filter(Boolean).join(' · ') || undefined,
  };
}

export function presentSpeedtest(view: string, data: any): WidgetContent {
  switch (view) {
    case 'latest':
      if (data.status === 'failed') {
        return {kind: 'message', icon: 'pi-times-circle', tone: 'bad', text: 'Speed test failed', detail: shortDateTime(data.time),
          actions: RUN};
      }
      return {kind: 'tiles', minTileWidth: 110, heading: [data.server, shortDateTime(data.time)].filter(Boolean).join(' · '), actions: RUN, tiles: [
        {label: 'Download', ...speedTile(data.downloadBits), ...(data.healthy === false ? {detail: 'Below the thresholds'} : {})},
        {label: 'Upload', ...speedTile(data.uploadBits)},
        {label: 'Ping', value: formatPing(data.ping)},
        {label: 'Jitter', value: formatPing(data.jitter)},
        {label: 'Packet loss', value: data.packetLoss === null || data.packetLoss === undefined ? '-' : `${data.packetLoss}%`},
      ]};
    case 'history':
      return chartContent(data, 'Download and upload', (value: number) => `${Math.round(value)} Mb/s`, null);
    case 'stats':
      if (!data.tests) {
        return {kind: 'message', icon: 'pi-info-circle', tone: 'muted', text: 'No tests in this period'};
      }
      return {kind: 'tiles', minTileWidth: 130, heading: `${data.tests} tests`, tiles: [
        {label: 'Average download', value: formatBits(data.downloadAvg), detail: `${formatBits(data.downloadMin)} – ${formatBits(data.downloadMax)}`},
        {label: 'Average upload', value: formatBits(data.uploadAvg), detail: `${formatBits(data.uploadMin)} – ${formatBits(data.uploadMax)}`},
        {label: 'Average ping', value: formatPing(data.pingAvg), detail: `${formatPing(data.pingMin)} – ${formatPing(data.pingMax)}`},
      ]};
    case 'results':
      return {kind: 'rows', rows: data.map(resultRow), emptyText: 'No tests yet'};
    default:
      return {kind: 'message', icon: 'pi-question-circle', tone: 'muted', text: 'Unknown widget'};
  }
}
