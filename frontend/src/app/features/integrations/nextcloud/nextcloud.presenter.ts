import {formatBytes, formatPercent} from '../shared/format';
import {percentOf, Row, shortDateTime, WidgetContent} from '../shared/data-widget/widget-content';

function count(value: number): string {
  return value.toLocaleString('en-GB');
}

function accountRow(account: any): Row {
  const used = formatBytes(account.used);
  return {
    title: account.name ?? account.id,
    status: account.enabled ? 'good' : 'idle',
    meta: [account.quota === null ? `${used} · no limit` : `${used} / ${formatBytes(account.quota)}`],
    tooltip: account.lastLogin ? `Last login: ${shortDateTime(account.lastLogin)}` : 'Never logged in',
    barPercent: account.quota === null ? undefined : percentOf(account.used, account.quota),
  };
}

function updates(data: any): WidgetContent {
  const appRows: Row[] = data.appUpdates.map((app: any) => ({title: app.name, status: 'warning', meta: [`Update to ${app.version}`]}));
  if (data.availableVersion) {
    appRows.unshift({title: `Nextcloud ${data.availableVersion}`, status: 'warning', meta: [`Running ${data.version}`]});
  }

  if (appRows.length === 0) {
    return {kind: 'message', icon: 'pi-check-circle', tone: 'good', text: 'Up to date', detail: `Nextcloud ${data.version} · ${data.installedApps} apps`};
  }
  return {kind: 'rows', summary: `${appRows.length} updates available`, rows: appRows, emptyText: ''};
}

export function presentNextcloud(view: string, data: any): WidgetContent {
  switch (view) {
    case 'overview':
      return {kind: 'tiles', minTileWidth: 100, tiles: [
        {label: 'Version', value: data.version},
        {label: 'Users', value: count(data.users), detail: `${count(data.activeLastDay)} active today`},
        {label: 'Files', value: count(data.files)},
        {label: 'Shares', value: count(data.shares)},
        {label: 'Free space', value: formatBytes(data.freeSpace)},
      ]};
    case 'system': {
      const memoryUsed = data.memoryTotal - data.memoryFree;
      const swapUsed = data.swapTotal - data.swapFree;
      return {kind: 'tiles', minTileWidth: 170, tiles: [
        {label: 'Load', value: data.loadAverage[0]?.toFixed(2) ?? '-', detail: `${data.cpuCount} CPUs`},
        {label: 'Memory', value: formatPercent(percentOf(memoryUsed, data.memoryTotal)), detail: `${formatBytes(memoryUsed)} / ${formatBytes(data.memoryTotal)}`},
        {label: 'Swap', value: data.swapTotal > 0 ? formatPercent(percentOf(swapUsed, data.swapTotal)) : 'None', detail: data.swapTotal > 0 ? `of ${formatBytes(data.swapTotal)}` : ''},
        {label: 'PHP', value: data.phpVersion},
        {label: 'Database', value: data.database},
        {label: 'Web server', value: data.webServer},
      ]};
    }
    case 'activity':
      return {kind: 'tiles', minTileWidth: 70, tiles: [
        {label: '5 minutes', value: count(data.lastFiveMinutes)},
        {label: '1 hour', value: count(data.lastHour)},
        {label: '24 hours', value: count(data.lastDay)},
        {label: '7 days', value: count(data.lastWeek)},
        {label: '30 days', value: count(data.lastMonth)},
      ]};
    case 'storage':
      return {kind: 'tiles', minTileWidth: 170, tiles: [
        {label: 'Free space', value: formatBytes(data.freeSpace)},
        {label: 'Files', value: count(data.files)},
        {label: 'Users', value: count(data.users), detail: data.disabledUsers > 0 ? `${count(data.disabledUsers)} disabled` : ''},
        {label: 'User storages', value: count(data.homeStorages)},
        {label: 'External storages', value: count(data.otherStorages)},
        {label: 'Database', value: data.databaseSize > 0 ? formatBytes(data.databaseSize) : '-'},
      ]};
    case 'shares':
      return {kind: 'tiles', minTileWidth: 120, tiles: [
        {label: 'Total', value: count(data.total)},
        {label: 'Users', value: count(data.users)},
        {label: 'Groups', value: count(data.groups)},
        {label: 'Links', value: count(data.links), detail: data.linksWithoutPassword > 0 ? `${count(data.linksWithoutPassword)} no password` : ''},
        {label: 'Email', value: count(data.email)},
        {label: 'Federated', value: count(data.federatedSent + data.federatedReceived)},
      ]};
    case 'accounts':
      return {kind: 'rows', rows: data.map(accountRow), emptyText: 'No accounts'};
    case 'updates':
      return updates(data);
    case 'notifications':
      if (data.length === 0) {
        return {kind: 'message', icon: 'pi-check-circle', tone: 'good', text: 'No notifications'};
      }
      return {kind: 'rows', emptyText: '', rows: data.map((item: any): Row => ({
        title: item.subject,
        subtitle: item.app,
        meta: [shortDateTime(item.time)],
        tooltip: item.subject,
      }))};
    default:
      return {kind: 'message', icon: 'pi-question-circle', tone: 'muted', text: 'Unknown widget'};
  }
}
