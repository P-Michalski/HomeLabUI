import {Row, RowStatus, shortDateTime, WidgetAction, WidgetContent} from '../shared/data-widget/widget-content';

/** NetAlertX event types, with how they read and look. */
const EVENTS: Record<string, {label: string; status: RowStatus}> = {
  'Connected': {label: 'Connected', status: 'good'},
  'Disconnected': {label: 'Disconnected', status: 'idle'},
  'New Device': {label: 'New device', status: 'warning'},
  'Device Down': {label: 'Went offline', status: 'bad'},
  'Down Reconnected': {label: 'Back online', status: 'good'},
  'IP Changed': {label: 'Address changed', status: 'idle'},
};

/** A device's name, else its maker, else its address. */
function label(device: any): string {
  return device.name ?? device.vendor ?? device.ip ?? device.mac;
}

function statusOf(device: any): RowStatus {
  if (device.alertDown && !device.online) return 'bad';
  if (device.isNew) return 'warning';
  return device.online ? 'good' : 'idle';
}

function known(device: any): WidgetAction[] {
  return [{label: 'Known device', icon: 'pi-check', action: 'known', params: {mac: device.mac},
    confirm: 'Mark this device as known? It will no longer be listed as new.'}];
}

export function presentNetAlertX(view: string, data: any): WidgetContent {
  switch (view) {
    case 'overview':
      return {kind: 'tiles', minTileWidth: 90, tiles: [
        {label: 'Devices', value: String(data.devices)},
        {label: 'Online', value: String(data.online)},
        {label: 'Offline', value: String(data.offline), detail: data.down ? `${data.down} down` : undefined},
        {label: 'New', value: String(data.newDevices)},
        {label: 'Favorites', value: String(data.favorites)},
      ]};
    case 'devices':
      return {kind: 'rows', summary: `${data.filter((device: any) => device.online).length} of ${data.length} online`,
        emptyText: 'No devices', rows: data.map((device: any): Row => ({
          title: label(device),
          subtitle: device.name ? [device.ip, device.vendor].filter(Boolean).join(' · ') : device.ip,
          status: statusOf(device),
          meta: [device.online ? 'Online' : 'Offline', device.isNew ? 'New' : null,
            !device.online && device.lastSeen ? `Last seen ${shortDateTime(device.lastSeen)}` : null].filter(Boolean) as string[],
          tooltip: device.mac,
        }))};
    case 'new-devices':
      return {kind: 'rows', emptyText: 'No new devices', rows: data.map((device: any): Row => ({
        title: label(device),
        subtitle: [device.ip, device.name ? device.vendor : null].filter(Boolean).join(' · '),
        status: 'warning',
        meta: [device.online ? 'Online' : 'Offline', device.firstSeen ? `Seen ${shortDateTime(device.firstSeen)}` : null].filter(Boolean) as string[],
        tooltip: device.mac,
        actions: known(device),
      }))};
    case 'events':
      return {kind: 'rows', emptyText: 'No events', rows: data.map((event: any): Row => {
        const kind = EVENTS[event.type] ?? {label: event.type, status: 'idle' as RowStatus};
        return {
          title: event.device ?? event.ip ?? event.mac,
          subtitle: shortDateTime(event.at),
          status: kind.status,
          meta: [kind.label],
          tooltip: [event.ip, event.mac, event.info].filter(Boolean).join(' · ') || undefined,
        };
      })};
    default:
      return {kind: 'message', icon: 'pi-question-circle', tone: 'muted', text: 'Unknown widget'};
  }
}
