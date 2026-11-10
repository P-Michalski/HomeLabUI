import {formatBytes, formatDuration, formatPercent} from '../shared/format';
import {Row, RowStatus, shortDateTime, WidgetContent} from '../shared/data-widget/widget-content';

const TYPE_LABELS: Record<string, string> = {
  agent: 'Host',
  vm: 'VM',
  'system-container': 'Container',
  'app-container': 'App container',
  'docker-host': 'Docker host',
  'docker-service': 'Docker service',
  storage: 'Storage',
  pbs: 'Backup server',
  pmg: 'Mail gateway',
  'k8s-cluster': 'Kubernetes cluster',
  'k8s-node': 'Kubernetes node',
  pod: 'Pod',
  'k8s-deployment': 'Deployment',
  physical_disk: 'Disk',
  ceph: 'Ceph',
};

function typeLabel(type: string): string {
  return TYPE_LABELS[type] ?? type;
}

function verdictStatus(verdict: string | null): RowStatus {
  if (verdict === 'ok') {
    return 'good';
  }
  if (verdict === 'critical') {
    return 'bad';
  }
  return verdict === 'attention' ? 'warning' : 'idle';
}

function percentText(label: string, value: number | null): string | null {
  return value === null ? null : `${label} ${formatPercent(value)}`;
}

function resourceRow(resource: any): Row {
  const readings = [percentText('CPU', resource.cpuPercent), percentText('RAM', resource.memoryPercent), percentText('Disk', resource.diskPercent)];
  return {
    title: resource.name,
    subtitle: typeLabel(resource.type),
    status: verdictStatus(resource.verdict),
    meta: [...readings.filter((text): text is string => text !== null), resource.status],
    tooltip: resource.uptimeSeconds > 0 ? `Up ${formatDuration(resource.uptimeSeconds)}` : '',
  };
}

function usageRows(resources: any[]): Row[] {
  return resources
    .filter(resource => resource.cpuPercent !== null)
    .sort((a, b) => b.cpuPercent - a.cpuPercent)
    .map(resource => ({
      title: resource.name,
      subtitle: typeLabel(resource.type),
      meta: [`${formatPercent(resource.cpuPercent)} CPU`, ...(resource.memoryPercent === null ? [] : [`${formatPercent(resource.memoryPercent)} RAM`])],
      barPercent: Math.min(resource.cpuPercent, 100),
    }));
}

function alertRow(alert: any): Row {
  return {
    title: alert.message ?? alert.resource ?? alert.id,
    subtitle: alert.acknowledged ? 'acknowledged' : undefined,
    status: alert.level === 'critical' ? 'bad' : 'warning',
    meta: [shortDateTime(alert.since)],
    tooltip: alert.message ?? '',
  };
}

export function presentPulse(view: string, data: any): WidgetContent {
  switch (view) {
    case 'overview':
      return {kind: 'tiles', minTileWidth: 170, tiles: [
        {label: 'Healthy', value: String(data.healthy)},
        {label: 'Attention', value: String(data.attention)},
        {label: 'Critical', value: String(data.critical)},
        {label: 'Not reporting', value: String(data.stale)},
        {label: 'Active alerts', value: String(data.activeAlerts)},
        {label: 'Nodes', value: String(data.nodes)},
        {label: 'VMs', value: String(data.vms)},
        {label: 'Containers', value: String(data.containers)},
      ]};
    case 'attention':
      if (data.length === 0) {
        return {kind: 'message', icon: 'pi-check-circle', tone: 'good', text: 'Nothing needs attention'};
      }
      return {kind: 'rows', emptyText: '', rows: data.map((item: any): Row => ({
        title: item.name,
        subtitle: typeLabel(item.type),
        status: verdictStatus(item.verdict),
        meta: [item.reason ?? item.verdict],
      }))};
    case 'resources':
      return {kind: 'rows', summary: `${data.length} ${data.length === 1 ? 'resource' : 'resources'}`, rows: data.map(resourceRow), emptyText: 'Nothing monitored yet'};
    case 'top-usage':
      return {kind: 'rows', rows: usageRows(data), emptyText: 'No usage readings yet'};
    case 'storage':
      return {kind: 'rows', emptyText: 'No storage reported', rows: data.map((storage: any): Row => ({
        title: storage.name,
        status: storage.status === 'online' ? 'good' : 'bad',
        meta: storage.used === null ? [storage.status] : [`${formatBytes(storage.used)} / ${formatBytes(storage.total)}`],
        barPercent: storage.percent ?? undefined,
      }))};
    case 'alerts':
      if (data.length === 0) {
        return {kind: 'message', icon: 'pi-check-circle', tone: 'good', text: 'No active alerts'};
      }
      return {kind: 'rows', rows: data.map(alertRow), emptyText: ''};
    case 'alert-history':
      return {kind: 'rows', rows: data.map(alertRow), emptyText: 'No past alerts'};
    case 'updates':
      if (data.updateAvailable) {
        return {kind: 'message', icon: 'pi-arrow-circle-up', tone: 'warning', text: `${data.latestVersion} available`, detail: `Running ${data.version}`};
      }
      return {
        kind: 'message',
        icon: 'pi-check-circle',
        tone: 'good',
        text: 'Pulse is up to date',
        detail: data.infrastructureUpdates > 0 ? `${data.version} · ${data.infrastructureUpdates} updates for monitored systems` : data.version,
      };
    default:
      return {kind: 'message', icon: 'pi-question-circle', tone: 'muted', text: 'Unknown widget'};
  }
}
