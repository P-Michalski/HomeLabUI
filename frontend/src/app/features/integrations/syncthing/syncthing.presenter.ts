import {formatBytes, formatDuration} from '../shared/format';
import {Row, RowStatus, shortDateTime, WidgetContent} from '../shared/data-widget/widget-content';

const FOLDER_TYPES: Record<string, string> = {
  sendreceive: 'Send and receive',
  sendonly: 'Send only',
  receiveonly: 'Receive only',
  receiveencrypted: 'Receive encrypted',
};

function folderStatus(folder: any): RowStatus {
  if (folder.errors > 0 || folder.state === 'error') {
    return 'bad';
  }
  if (folder.paused || folder.state === 'unknown') {
    return 'idle';
  }
  return folder.needItems > 0 ? 'warning' : 'good';
}

function folderRow(folder: any): Row {
  const meta = [folder.state];
  if (folder.errors > 0) {
    meta.push(`${folder.errors} errors`);
  }
  meta.push(folder.needItems > 0 ? `${formatBytes(folder.needBytes)} to sync` : formatBytes(folder.globalBytes));
  return {title: folder.label, subtitle: FOLDER_TYPES[folder.type] ?? folder.type, status: folderStatus(folder), meta};
}

function deviceRow(device: any): Row {
  const lastSeen = device.lastSeen ? `Last seen ${shortDateTime(device.lastSeen)}` : 'Never seen';
  return {
    title: device.name,
    subtitle: device.connected ? device.clientVersion : undefined,
    status: device.paused ? 'idle' : device.connected ? 'good' : 'bad',
    meta: device.connected ? [`↓ ${formatBytes(device.received)} ↑ ${formatBytes(device.sent)}`] : [device.paused ? 'Paused' : lastSeen],
    tooltip: device.address ?? '',
  };
}

export function presentSyncthing(view: string, data: any): WidgetContent {
  switch (view) {
    case 'overview':
      return {kind: 'tiles', minTileWidth: 170, tiles: [
        {label: 'Devices', value: `${data.devicesConnected} / ${data.devicesTotal}`, detail: 'connected'},
        {label: 'Folders', value: String(data.folders)},
        {label: 'Uptime', value: formatDuration(data.uptimeSeconds)},
        {label: 'Received', value: formatBytes(data.received)},
        {label: 'Sent', value: formatBytes(data.sent)},
        {label: 'Version', value: data.version},
      ]};
    case 'folders':
      return {kind: 'rows', rows: data.map(folderRow), emptyText: 'No folders'};
    case 'devices':
      return {kind: 'rows', rows: data.map(deviceRow), emptyText: 'No other devices'};
    case 'network':
      return {kind: 'rows', emptyText: 'Nothing reported', rows: data.map((endpoint: any): Row => ({
        title: endpoint.name,
        subtitle: endpoint.kind,
        status: endpoint.error ? 'bad' : 'good',
        meta: [endpoint.error ? 'Error' : 'OK'],
        tooltip: endpoint.error ?? '',
      }))};
    case 'errors':
      if (data.length === 0) {
        return {kind: 'message', icon: 'pi-check-circle', tone: 'good', text: 'No errors'};
      }
      return {kind: 'rows', emptyText: '', rows: data.map((entry: any): Row => ({
        title: entry.message,
        status: 'bad',
        meta: [shortDateTime(entry.time)],
        tooltip: entry.message,
      }))};
    case 'update':
      if (data.managedExternally) {
        return {kind: 'message', icon: 'pi-box', tone: 'muted', text: data.running, detail: 'Updates come from the container image'};
      }
      return data.newer
        ? {kind: 'message', icon: 'pi-arrow-circle-up', tone: 'warning', text: `${data.latest} available`, detail: `Running ${data.running}`}
        : {kind: 'message', icon: 'pi-check-circle', tone: 'good', text: 'Up to date', detail: data.running};
    default:
      return {kind: 'message', icon: 'pi-question-circle', tone: 'muted', text: 'Unknown widget'};
  }
}
