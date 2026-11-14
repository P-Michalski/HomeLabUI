import {Row, RowStatus, shortDateTime, WidgetContent} from '../shared/data-widget/widget-content';
import {formatBytes} from '../shared/format';

/** Scrutiny's flags: 1 failed the drive's own SMART check, 2 failed Scrutiny's thresholds. */
function statusLabel(status: number): string {
  if (status === 0) return 'Passed';
  if (status & 1) return 'Failed SMART';
  return 'Failed thresholds';
}

function diskStatus(disk: any): RowStatus {
  if (disk.status !== 0) return 'bad';
  return disk.temperature !== null && disk.temperature >= 60 ? 'warning' : 'good';
}

function hours(value: number | null | undefined): string | null {
  if (value === null || value === undefined) return null;
  return value >= 24 * 365 ? `${(value / (24 * 365)).toFixed(1)} years` : `${value} h`;
}

function diskRow(disk: any): Row {
  return {
    title: disk.name ?? `${disk.host} · ${disk.device}`,
    subtitle: [disk.model, disk.capacity ? formatBytes(disk.capacity) : null].filter(Boolean).join(' · ') || undefined,
    status: diskStatus(disk),
    meta: [statusLabel(disk.status), ...(disk.temperature !== null ? [`${disk.temperature} °C`] : [])],
    tooltip: [disk.serial, hours(disk.powerOnHours), disk.lastSeen ? `Checked ${shortDateTime(disk.lastSeen)}` : null].filter(Boolean).join(' · ') || undefined,
  };
}

export function presentScrutiny(view: string, data: any): WidgetContent {
  switch (view) {
    case 'overview':
      return {kind: 'tiles', minTileWidth: 110, tiles: [
        {label: 'Disks', value: String(data.disks), detail: `${data.hosts} ${data.hosts === 1 ? 'host' : 'hosts'}`},
        {label: 'Healthy', value: String(data.healthy)},
        {label: 'Failing', value: String(data.disks - data.healthy)},
        {label: 'Hottest', value: data.hottest === null ? '-' : `${data.hottest} °C`},
      ]};
    case 'disks':
      return {kind: 'rows', summary: `${data.filter((disk: any) => disk.status === 0).length} of ${data.length} healthy`,
        rows: data.map(diskRow), emptyText: 'No disks reported yet'};
    case 'details': {
      const disk = data.disk;
      if (!data.attributes.length) {
        return {kind: 'message', icon: disk.status === 0 ? 'pi-check-circle' : 'pi-exclamation-triangle', tone: disk.status === 0 ? 'good' : 'bad',
          text: `${disk.host} · ${disk.device}`, detail: [statusLabel(disk.status), disk.model, hours(disk.powerOnHours)].filter(Boolean).join(' · ')};
      }
      return {kind: 'rows', summary: `${disk.host} · ${disk.device} · ${statusLabel(disk.status)}`, emptyText: '',
        rows: data.attributes.map((attribute: any): Row => ({
          title: attribute.name,
          subtitle: attribute.critical ? 'Critical' : undefined,
          status: attribute.status === 0 ? 'good' : 'bad',
          meta: [`Raw ${attribute.raw}`, ...(attribute.value !== null ? [`${attribute.value} / ${attribute.threshold ?? '-'}`] : [])],
          tooltip: attribute.status === 0 ? undefined : 'Failing',
        }))};
    }
    default:
      return {kind: 'message', icon: 'pi-question-circle', tone: 'muted', text: 'Unknown widget'};
  }
}
