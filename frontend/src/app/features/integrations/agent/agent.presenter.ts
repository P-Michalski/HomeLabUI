import {formatBytes, formatDuration, formatPercent, formatRate} from '../shared/format';
import {chartContent, Row, RowStatus, shortDateTime, Tile, WidgetAction, WidgetContent} from '../shared/data-widget/widget-content';

/** Same limits as the problem log on the server (AgentReports): the bar turns yellow at 90% and red at 95%. */
function fullness(percent: number): RowStatus {
  if (percent >= 95) return 'bad';
  return percent >= 90 ? 'warning' : 'good';
}

function containerStatus(container: any): RowStatus {
  if (container.health === 'unhealthy' || container.state === 'dead') return 'bad';
  if (container.state === 'running') return container.health === 'starting' ? 'warning' : 'good';
  // Ended by itself with code 0: a job that finished. Any other code is a crash.
  return /Exited \((?!0\))\d+\)/.test(container.status ?? '') ? 'warning' : 'idle';
}

function controls(kind: 'container' | 'service', name: string, running: boolean): WidgetAction[] {
  const params = (command: string) => ({command, name});
  if (!running) {
    return [{label: 'Start', icon: 'pi-play', action: kind, params: params('start'), confirm: `Start ${name}?`}];
  }
  return [
    {label: 'Restart', icon: 'pi-refresh', action: kind, params: params('restart'), confirm: `Restart ${name}?`},
    {label: 'Stop', icon: 'pi-stop', action: kind, params: params('stop'), confirm: `Stop ${name}?`, danger: true},
  ];
}

function overview(data: any): WidgetContent {
  const tiles: Tile[] = [
    {label: 'CPU', value: data.cpuPercent === null ? '-' : formatPercent(data.cpuPercent), detail: `${data.cores} cores`},
    {label: 'Memory', value: data.memoryTotal ? formatPercent(data.memoryUsed / data.memoryTotal * 100) : '-',
      detail: `${formatBytes(data.memoryUsed)} / ${formatBytes(data.memoryTotal)}`},
    {label: 'Fullest disk', value: data.diskPercent === null ? '-' : formatPercent(data.diskPercent)},
    {label: 'Load', value: data.load?.length ? data.load[0].toFixed(2) : '-', detail: data.load?.length === 3 ? `${data.load[1].toFixed(2)} · ${data.load[2].toFixed(2)}` : undefined},
    {label: 'Uptime', value: formatDuration(data.uptimeSeconds), detail: data.os ?? undefined},
  ];
  if (data.containers !== null) {
    tiles.push({label: 'Containers', value: `${data.containersRunning} / ${data.containers}`, detail: 'running'});
  }
  if (data.updates !== null) {
    tiles.push({label: 'Updates', value: String(data.updates), detail: data.rebootRequired ? 'Reboot needed' : data.securityUpdates ? `${data.securityUpdates} security` : undefined});
  }
  if (data.temperature !== null) {
    tiles.push({label: 'Temperature', value: `${Math.round(data.temperature)} °C`});
  }
  if (data.failedServices > 0) {
    tiles.push({label: 'Failed services', value: String(data.failedServices)});
  }
  return {kind: 'tiles', heading: data.hostname, minTileWidth: 110, tiles};
}

function updates(data: any): WidgetContent {
  const actions: WidgetAction[] = [];
  if (data.canRefresh) {
    actions.push({label: 'Check for updates', icon: 'pi-refresh', action: 'refresh-updates', confirm: 'Refresh the package lists on this host?'});
  }
  if (data.canReboot) {
    actions.push({label: 'Reboot', icon: 'pi-power-off', action: 'reboot', confirm: 'Reboot this host? Everything on it stops for a while.', danger: true});
  }
  if (data.count === null) {
    return {kind: 'message', icon: 'pi-info-circle', tone: 'muted', text: 'This host has no apt', detail: 'Updates are counted on Debian and Ubuntu.', actions};
  }
  const tiles: Tile[] = [
    {label: 'Updates', value: String(data.count), detail: data.packages?.length ? data.packages.slice(0, 3).join(', ') : undefined},
    {label: 'Security', value: String(data.security), detail: `Checked ${shortDateTime(data.checkedAt)}`},
  ];
  if (data.rebootRequired) {
    tiles.push({label: 'Reboot needed', value: 'Yes'});
  }
  return {kind: 'tiles', minTileWidth: 100, actions, tiles};
}

function poolStatus(pool: any): RowStatus {
  if (pool.health !== 'ONLINE') return 'bad';
  if (pool.readErrors + pool.writeErrors + pool.checksumErrors > 0 || pool.capacity >= 80) return 'warning';
  return 'good';
}

function lastScan(pool: any): string | undefined {
  if (pool.scanRunning) return pool.scan === 'resilver' ? 'Resilver running' : 'Scrub running';
  if (!pool.scanEnd) return undefined;
  return pool.scan === 'resilver' ? `Last resilver ${shortDateTime(pool.scanEnd)}` : `Last scrub ${shortDateTime(pool.scanEnd)}`;
}

function proxmox(data: any): WidgetContent {
  if (!data?.version) {
    return {kind: 'message', icon: 'pi-server', tone: 'muted', text: 'This host is no Proxmox VE node'};
  }
  const running = data.services.filter((service: any) => !service.failed).length;
  const failed = data.services.filter((service: any) => service.failed).map((service: any) => service.name);
  const tiles: Tile[] = [
    {label: 'Version', value: data.version, detail: data.kernel ?? undefined},
    {label: 'Services running', value: `${running} / ${data.services.length}`, detail: failed.length ? failed.join(', ') : undefined},
  ];
  if (data.cluster) {
    const online = data.nodes.filter((node: any) => node.online).length;
    tiles.push({label: 'Quorum', value: data.quorate ? 'Yes' : 'No quorum', detail: data.cluster});
    tiles.push({label: 'Nodes online', value: `${online} / ${data.nodes.length}`,
      detail: data.nodes.filter((node: any) => !node.online).map((node: any) => node.name).join(', ') || undefined});
  } else {
    tiles.push({label: 'Cluster', value: 'Single node'});
  }
  return {kind: 'tiles', minTileWidth: 120, tiles};
}

function inventory(data: any): WidgetContent {
  if (data?.pending) {
    return {kind: 'message', icon: 'pi-list', tone: 'muted', text: 'The inventory comes within a few minutes'};
  }
  const rows: Row[] = [];
  const add = (label: string, value: string | null | undefined, meta: string[] = []) => {
    if (value) rows.push({title: value, subtitle: label, meta: meta.filter(Boolean)});
  };
  add('Hardware', [data.vendor, data.product].filter(Boolean).join(' '), data.board ? [data.board] : []);
  add('Processor', data.cpu, [`${data.cores} cores`]);
  add('Memory', data.memory ? formatBytes(data.memory) : null);
  add('BIOS', data.bios, data.biosDate ? [data.biosDate] : []);
  add('System', data.system, [data.kernel, data.arch, data.virtualization && data.virtualization !== 'none' ? data.virtualization : ''].filter(Boolean));
  for (const disk of data.disks ?? []) {
    add('Disk', disk.model || disk.name, [formatBytes(disk.size), disk.transport === 'nvme' ? 'NVMe' : disk.rotational ? 'HDD' : 'SSD', disk.name]);
  }
  for (const nic of data.interfaces ?? []) {
    add('Network card', nic.name, [nic.mac, nic.speedMbs > 0 ? `${nic.speedMbs} Mb/s` : '']);
  }
  if (data.packageManager) add('Packages', String(data.packages), [data.packageManager]);
  return {kind: 'rows', emptyText: 'Nothing reported', rows};
}

const SEVERITY_STATUS: Record<string, RowStatus> = {CRITICAL: 'bad', HIGH: 'bad', MEDIUM: 'warning', LOW: 'idle', NONE: 'idle', UNKNOWN: 'idle'};

function vulnerabilities(data: any): WidgetContent {
  if (data?.pending) {
    return {kind: 'message', icon: 'pi-shield', tone: 'muted', text: 'Not checked yet', detail: 'Packages are checked a few minutes after the inventory arrives.'};
  }
  if (!data.supported) {
    return {kind: 'message', icon: 'pi-shield', tone: 'muted', text: `Packages of ${data.ecosystem} are not checked`, detail: 'Debian and Ubuntu are supported.'};
  }
  if (!data.packages.length) {
    return {kind: 'message', icon: 'pi-shield', tone: 'good', text: 'No known vulnerabilities with a fix',
      detail: data.unfixed ? `${data.unfixed} without a fix yet` : undefined};
  }
  return {kind: 'rows', summary: `${data.packages.length} packages to update`, emptyText: '', rows: data.packages.map((pkg: any): Row => {
    const worst = pkg.findings[0];
    return {
      title: pkg.source,
      subtitle: `${pkg.version} → ${pkg.fixed}`,
      status: SEVERITY_STATUS[pkg.severity] ?? 'idle',
      meta: [worst?.score != null ? `${worst.cve} · ${worst.score}` : worst?.cve, pkg.findings.length > 1 ? `${pkg.findings.length} CVEs` : ''].filter(Boolean),
      tooltip: worst?.summary || undefined,
    };
  })};
}

export function presentAgent(view: string, data: any): WidgetContent {
  switch (view) {
    case 'overview':
      return overview(data);
    case 'disks':
      return {kind: 'rows', emptyText: 'No file systems reported', rows: data.map((disk: any): Row => ({
        title: disk.mount,
        subtitle: disk.fs,
        status: fullness(disk.percent),
        meta: [`${formatBytes(disk.used)} / ${formatBytes(disk.total)}`, formatPercent(disk.percent)],
        barPercent: disk.percent,
        tooltip: disk.device,
      }))};
    case 'network':
      return {kind: 'rows', emptyText: 'No network interfaces reported', rows: data.map((item: any): Row => ({
        title: item.name,
        subtitle: item.addresses?.length ? item.addresses.join(', ') : undefined,
        meta: [`↓ ${item.rxRate === null ? '-' : formatRate(item.rxRate)}`, `↑ ${item.txRate === null ? '-' : formatRate(item.txRate)}`],
      }))};
    case 'containers': {
      const running = data.filter((container: any) => container.state === 'running').length;
      return {kind: 'rows', summary: `${running} of ${data.length} running`, emptyText: 'No containers on this host', rows: data.map((container: any): Row => ({
        title: container.name,
        subtitle: container.image ?? undefined,
        status: containerStatus(container),
        meta: [container.status ?? container.state],
        actions: container.controllable ? controls('container', container.name, container.state === 'running') : undefined,
      }))};
    }
    case 'services':
      return {kind: 'rows', emptyText: 'No failed services', rows: data.map((service: any): Row => ({
        title: service.name,
        status: service.failed ? 'bad' : service.state === 'active' ? 'good' : 'idle',
        meta: [service.state ?? 'unknown'],
        actions: service.controllable ? controls('service', service.name, service.state === 'active') : undefined,
      }))};
    case 'updates':
      return updates(data);
    case 'history':
      return chartContent(data, 'CPU, memory and disk', formatPercent, 100);
    case 'zfs':
      return {kind: 'rows', emptyText: 'No ZFS pools on this host', rows: data.map((pool: any): Row => ({
        title: pool.name,
        subtitle: pool.health,
        status: poolStatus(pool),
        meta: [`${formatBytes(pool.allocated)} / ${formatBytes(pool.size)}`, formatPercent(pool.capacity),
          ...(pool.readErrors + pool.writeErrors + pool.checksumErrors > 0 ? [`${pool.readErrors}/${pool.writeErrors}/${pool.checksumErrors} errors`] : [])],
        barPercent: pool.capacity,
        tooltip: lastScan(pool),
      }))};
    case 'disk-health':
      return {kind: 'rows', emptyText: 'No disks SMART can read', rows: data.map((disk: any): Row => ({
        title: disk.device,
        subtitle: disk.model ?? undefined,
        status: disk.status,
        meta: [...(disk.issues.length ? disk.issues : ['Healthy']), ...(disk.temperature !== null ? [`${disk.temperature} °C`] : [])],
        tooltip: disk.powerOnHours !== null ? `Powered on ${Math.round(disk.powerOnHours / 24)} days` : undefined,
      }))};
    case 'proxmox':
      return proxmox(data);
    case 'inventory':
      return inventory(data);
    case 'vulnerabilities':
      return vulnerabilities(data);
    default:
      return {kind: 'message', icon: 'pi-question-circle', tone: 'muted', text: 'Unknown widget'};
  }
}
