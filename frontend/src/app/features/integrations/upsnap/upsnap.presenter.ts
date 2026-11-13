import {MessageTone, Row, RowStatus, WidgetAction, WidgetContent} from '../shared/data-widget/widget-content';

const STATUS: Record<string, {label: string; row: RowStatus; tone: MessageTone; icon: string}> = {
  online: {label: 'Online', row: 'good', tone: 'good', icon: 'pi-desktop'},
  offline: {label: 'Offline', row: 'idle', tone: 'muted', icon: 'pi-power-off'},
  pending: {label: 'Switching on or off', row: 'warning', tone: 'warning', icon: 'pi-spin pi-spinner'},
};

function statusOf(device: any) {
  return STATUS[device.status] ?? STATUS['offline'];
}

/**
 * What can be done depends on the state: an offline device can be woken, an online one shut down, put to sleep or
 * restarted, but only if UpSnap has a shutdown command or Sleep-on-LAN set up for it. A device that is already
 * switching gets no buttons.
 */
export function deviceActions(device: any, params: Record<string, unknown> = {deviceId: device.id}): WidgetAction[] {
  if (device.status === 'offline') {
    return [{label: 'Wake', icon: 'pi-power-off', action: 'wake', params, confirm: `Wake ${device.name}?`}];
  }
  if (device.status !== 'online') {
    return [];
  }
  const actions: WidgetAction[] = [];
  if (device.canShutdown) {
    actions.push({label: 'Reboot', icon: 'pi-refresh', action: 'reboot', params, confirm: `Reboot ${device.name}?`, danger: true});
  }
  if (device.canSleep) {
    actions.push({label: 'Sleep', icon: 'pi-moon', action: 'sleep', params, confirm: `Put ${device.name} to sleep?`, danger: true});
  }
  if (device.canShutdown) {
    actions.push({label: 'Shut down', icon: 'pi-stop-circle', action: 'shutdown', params, confirm: `Shut down ${device.name}?`, danger: true});
  }
  return actions;
}

function portsText(device: any): string | null {
  if (!device.ports?.length) {
    return null;
  }
  return device.ports.map((port: any) => `${port.name || port.number} ${port.open ? 'open' : 'closed'}`).join(' · ');
}

function deviceRow(device: any): Row {
  const status = statusOf(device);
  const openPorts = (device.ports ?? []).filter((port: any) => port.open).length;
  return {
    title: device.name,
    subtitle: [device.ip, ...(device.groups ?? [])].filter(Boolean).join(' · ') || undefined,
    status: status.row,
    meta: [status.label, ...(device.ports?.length ? [`${openPorts}/${device.ports.length} ports`] : [])],
    tooltip: [device.mac, portsText(device)].filter(Boolean).join(' · ') || undefined,
    actions: deviceActions(device),
  };
}

export function presentUpSnap(view: string, data: any): WidgetContent {
  switch (view) {
    case 'overview':
      return {kind: 'tiles', minTileWidth: 110, tiles: [
        {label: 'Devices', value: String(data.devices)},
        {label: 'Online', value: String(data.online)},
        {label: 'Offline', value: String(data.offline)},
        ...(data.pending > 0 ? [{label: 'Switching', value: String(data.pending), detail: 'Switching on or off'}] : []),
      ]};
    case 'devices': {
      const online = data.filter((device: any) => device.status === 'online').length;
      return {kind: 'rows', summary: `${online} of ${data.length} online`, emptyText: 'No devices in UpSnap', rows: data.map(deviceRow)};
    }
    case 'device': {
      const status = statusOf(data);
      return {
        kind: 'message',
        icon: status.icon,
        tone: status.tone,
        text: data.name,
        detail: [status.label, data.ip, portsText(data)].filter(Boolean).join(' · '),
        // The widget acts on the device chosen in its settings, so the action needs no parameters.
        actions: deviceActions(data, {}),
      };
    }
    default:
      return {kind: 'message', icon: 'pi-question-circle', tone: 'muted', text: 'Unknown widget'};
  }
}
