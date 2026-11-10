import {Row, RowStatus, shortDateTime, WidgetContent} from '../shared/data-widget/widget-content';

const EXPIRY_WARNING_DAYS = 30;
const SECONDS_PER_DAY = 86_400;

function hostStatus(host: {enabled: boolean; online: boolean}): RowStatus {
  if (!host.enabled) {
    return 'idle';
  }
  return host.online ? 'good' : 'bad';
}

function hostState(host: {enabled: boolean; online: boolean}): string {
  if (!host.enabled) {
    return 'Disabled';
  }
  return host.online ? 'Online' : 'Offline';
}

function domainsTitle(domains: string[]): string {
  return domains[0] ?? '-';
}

function moreDomains(domains: string[]): string | undefined {
  return domains.length > 1 ? `+${domains.length - 1} more` : undefined;
}

function proxyHostRow(host: any): Row {
  const flags = [host.ssl ? (host.forceSsl ? 'HTTPS only' : 'HTTPS') : 'HTTP'];
  if (host.accessRestricted) {
    flags.push('Restricted');
  }
  return {
    title: domainsTitle(host.domains),
    subtitle: moreDomains(host.domains),
    status: hostStatus(host),
    meta: [host.target, ...flags, hostState(host)],
    tooltip: host.error ?? host.domains.join(', '),
  };
}

function certificateRow(certificate: any): Row {
  const days = certificate.expires === null ? null : Math.floor((certificate.expires - Date.now() / 1000) / SECONDS_PER_DAY);
  const status: RowStatus = days === null ? 'idle' : days < 0 ? 'bad' : days <= EXPIRY_WARNING_DAYS ? 'warning' : 'good';
  const expiry = days === null ? 'Unknown expiry' : days < 0 ? 'Expired' : days === 1 ? '1 day left' : `${days} days left`;
  return {
    title: certificate.name || domainsTitle(certificate.domains),
    subtitle: certificate.provider === 'letsencrypt' ? "Let's Encrypt" : 'Custom',
    status,
    meta: [expiry],
    tooltip: certificate.domains.join(', '),
  };
}

function plural(value: number, noun: string): string {
  return `${value} ${noun}${value === 1 ? '' : 's'}`;
}

function protocols(stream: any): string {
  return [stream.tcp ? 'TCP' : null, stream.udp ? 'UDP' : null].filter(Boolean).join(' + ');
}

export function presentNginxProxyManager(view: string, data: any): WidgetContent {
  switch (view) {
    case 'overview':
      return {kind: 'tiles', minTileWidth: 170, tiles: [
        {label: 'Proxy hosts', value: String(data.proxyHosts)},
        {label: 'Redirects', value: String(data.redirects)},
        {label: 'Streams', value: String(data.streams)},
        {label: '404 hosts', value: String(data.deadHosts)},
        {label: 'Certificates', value: String(data.certificates)},
        {label: 'Version', value: data.version},
      ]};
    case 'proxy-hosts':
      return {kind: 'rows', rows: data.map(proxyHostRow), emptyText: 'No proxy hosts'};
    case 'redirects':
      return {kind: 'rows', emptyText: 'No redirects', rows: data.map((host: any): Row => ({
        title: domainsTitle(host.domains),
        subtitle: moreDomains(host.domains),
        status: hostStatus(host),
        meta: [`${host.statusCode} to ${host.target}`, hostState(host)],
      }))};
    case 'streams':
      return {kind: 'rows', emptyText: 'No streams', rows: data.map((stream: any): Row => ({
        title: `Port ${stream.incomingPort}`,
        subtitle: protocols(stream),
        status: hostStatus(stream),
        meta: [stream.target, hostState(stream)],
      }))};
    case 'dead-hosts':
      return {kind: 'rows', emptyText: 'No 404 hosts', rows: data.map((host: any): Row => ({
        title: domainsTitle(host.domains),
        subtitle: moreDomains(host.domains),
        status: hostStatus(host),
        meta: [host.ssl ? 'HTTPS' : 'HTTP', hostState(host)],
      }))};
    case 'certificates':
      return {kind: 'rows', rows: data.map(certificateRow), emptyText: 'No certificates'};
    case 'access-lists':
      return {kind: 'rows', emptyText: 'No access lists', rows: data.map((list: any): Row => ({
        title: list.name,
        subtitle: list.satisfyAny ? 'any rule' : 'all rules',
        meta: [plural(list.users, 'user'), plural(list.rules, 'address rule'), plural(list.proxyHosts, 'host')],
      }))};
    case 'audit-log':
      return {kind: 'rows', emptyText: 'No activity', rows: data.map((entry: any): Row => ({
        title: entry.subject ?? entry.objectType,
        subtitle: entry.subject ? entry.objectType : undefined,
        meta: [entry.action, shortDateTime(entry.time)],
      }))};
    default:
      return {kind: 'message', icon: 'pi-question-circle', tone: 'muted', text: 'Unknown widget'};
  }
}
