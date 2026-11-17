import {Row, RowStatus, WidgetContent} from '../shared/data-widget/widget-content';
import {formatBytes, formatDuration} from '../shared/format';

const STATES: Record<number, {label: string; status: RowStatus}> = {
  0: {label: 'Offline', status: 'bad'},
  1: {label: 'Online', status: 'good'},
  2: {label: 'Waiting for adoption', status: 'warning'},
  4: {label: 'Upgrading', status: 'warning'},
  5: {label: 'Provisioning', status: 'warning'},
  6: {label: 'Heartbeat missed', status: 'bad'},
};
const SUBSYSTEMS: Record<string, string> = {wan: 'Internet (WAN)', www: 'Internet access', lan: 'Wired network', wlan: 'WiFi', vpn: 'VPN'};

function subsystemStatus(status: string): RowStatus {
  if (status === 'ok') return 'good';
  if (status === 'error') return 'bad';
  return status === 'warning' ? 'warning' : 'idle';
}

export function presentUnifi(view: string, data: any): WidgetContent {
  switch (view) {
    case 'overview': {
      if (!data.devices) {
        return {kind: 'rows', summary: data.version ? `Network ${data.version}` : undefined, emptyText: 'No devices adopted yet',
          rows: data.subsystems.map((subsystem: any): Row => ({
            title: SUBSYSTEMS[subsystem.name] ?? subsystem.name,
            status: subsystemStatus(subsystem.status),
            meta: [subsystem.status === 'unknown' ? 'No devices' : subsystem.status],
          }))};
      }
      return {kind: 'tiles', minTileWidth: 110, heading: [data.version ? `Network ${data.version}` : null, data.updateAvailable ? 'Update available' : null].filter(Boolean).join(' · '), tiles: [
        {label: 'Devices', value: `${data.devicesOnline}/${data.devices}`, detail: 'Online'},
        {label: 'Clients', value: String(data.clients), detail: `${data.wirelessClients} on WiFi`},
        ...data.subsystems.filter((subsystem: any) => subsystem.status !== 'unknown').map((subsystem: any) => ({
          label: SUBSYSTEMS[subsystem.name] ?? subsystem.name,
          value: subsystem.status === 'ok' ? 'OK' : subsystem.status,
          detail: subsystem.disconnected ? `${subsystem.disconnected} disconnected` : undefined,
        })),
      ]};
    }
    case 'devices':
      return {kind: 'rows', summary: data.length ? `${data.filter((d: any) => d.state === 1).length} of ${data.length} online` : undefined,
        emptyText: 'No devices adopted yet', rows: data.map((device: any): Row => {
          const state = STATES[device.state] ?? {label: `State ${device.state}`, status: 'idle' as RowStatus};
          return {
            title: device.name,
            subtitle: [device.model, device.ip].filter(Boolean).join(' · ') || undefined,
            status: state.status,
            meta: [state.label, ...(device.clients !== null && device.clients !== undefined ? [`${device.clients} clients`] : []), ...(device.upgradable ? ['Update available'] : [])],
            tooltip: [device.version ? `Firmware ${device.version}` : null, device.uptime ? `Up ${formatDuration(device.uptime)}` : null].filter(Boolean).join(' · ') || undefined,
            actions: device.state === 1 ? [{label: 'Restart', icon: 'pi-refresh', action: 'restart', params: {mac: device.mac}, confirm: `Restart ${device.name}?`, danger: true}] : [],
          };
        })};
    case 'clients':
      return {kind: 'rows', summary: `${data.length} clients`, emptyText: 'No clients connected', rows: data.map((client: any): Row => ({
        title: client.name,
        subtitle: [client.ip, client.connection === 'wired' ? 'Wired' : client.connection].filter(Boolean).join(' · '),
        status: client.signal !== null && client.signal !== undefined && client.signal < -75 ? 'warning' : 'good',
        meta: [...(client.signal !== null && client.signal !== undefined ? [`${client.signal} dBm`] : []), ...(client.uptime ? [formatDuration(client.uptime)] : [])],
        tooltip: client.received !== null && client.received !== undefined ? `↓ ${formatBytes(client.received)} · ↑ ${formatBytes(client.sent ?? 0)}` : undefined,
      }))};
    default:
      return {kind: 'message', icon: 'pi-question-circle', tone: 'muted', text: 'Unknown widget'};
  }
}
