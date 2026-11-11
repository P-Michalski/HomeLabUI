import {formatPercent} from '../shared/format';
import {formatDuration} from '../shared/format';
import {percentOf, Row, shortDateTime, WidgetContent} from '../shared/data-widget/widget-content';

function rankedRows(entries: any[]): Row[] {
  const highest = entries.reduce((max, entry) => Math.max(max, entry.count), 0);
  return entries.map(entry => ({title: entry.name, meta: [entry.count.toLocaleString('en-GB')], barPercent: percentOf(entry.count, highest)}));
}

export function presentPihole(view: string, data: any): WidgetContent {
  switch (view) {
    case 'overview':
      return {kind: 'tiles', minTileWidth: 110, tiles: [
        {label: 'Queries', value: data.queries.toLocaleString('en-GB')},
        {label: 'Blocked', value: data.blocked.toLocaleString('en-GB'), detail: formatPercent(data.percentBlocked)},
        {label: 'Cached', value: data.cached.toLocaleString('en-GB')},
        {label: 'Blocklist', value: data.blocklistDomains.toLocaleString('en-GB')},
        {label: 'Clients', value: String(data.clients)},
        {label: 'Blocking', value: data.blocking === 'enabled' ? 'On' : data.blocking === 'disabled' ? 'Off' : data.blocking},
      ]};
    case 'blocking':
      if (data.state === 'enabled') {
        return {kind: 'message', icon: 'pi-shield', tone: 'good', text: 'Blocking is on', actions: [
          {label: 'Off for 5 minutes', icon: 'pi-clock', action: 'set-blocking', params: {enabled: false, seconds: 300}, confirm: 'Turn blocking off for 5 minutes?', danger: true},
          {label: 'Turn off', icon: 'pi-power-off', action: 'set-blocking', params: {enabled: false}, confirm: 'Turn blocking off until it is turned back on?', danger: true},
        ]};
      }
      return {
        kind: 'message',
        icon: 'pi-exclamation-triangle',
        tone: 'warning',
        text: data.state === 'disabled' ? 'Blocking is off' : `Blocking is ${data.state ?? 'unknown'}`,
        detail: data.secondsLeft ? `Back on in ${formatDuration(data.secondsLeft)}` : undefined,
        actions: [{label: 'Turn on', icon: 'pi-shield', action: 'set-blocking', params: {enabled: true}, confirm: 'Turn blocking back on?'}],
      };
    case 'top-domains':
      return {kind: 'rows', rows: rankedRows(data), emptyText: 'No queries yet'};
    case 'top-blocked':
      return {kind: 'rows', rows: rankedRows(data), emptyText: 'Nothing blocked yet'};
    case 'top-clients':
      return {kind: 'rows', rows: rankedRows(data), emptyText: 'No clients yet'};
    case 'upstreams':
      return {kind: 'rows', emptyText: 'No upstream servers used yet', rows: data.map((upstream: any): Row => ({
        title: upstream.name,
        subtitle: upstream.name === upstream.address ? undefined : upstream.address,
        meta: [`${upstream.count.toLocaleString('en-GB')} queries`, `${Math.round(upstream.responseSeconds * 1000)} ms`],
      }))};
    case 'updates':
      return {kind: 'rows', emptyText: 'No version information', rows: data.map((component: any): Row => ({
        title: component.name,
        status: component.updateAvailable ? 'warning' : 'good',
        meta: component.updateAvailable ? [`${component.installed} → ${component.latest}`] : [component.installed ?? '-'],
      }))};
    case 'messages':
      if (data.length === 0) {
        return {kind: 'message', icon: 'pi-check-circle', tone: 'good', text: 'No diagnostic messages'};
      }
      return {kind: 'rows', emptyText: '', rows: data.map((message: any): Row => ({
        title: message.text ?? message.type,
        status: 'warning',
        meta: [shortDateTime(message.time)],
        tooltip: message.text ?? '',
      }))};
    default:
      return {kind: 'message', icon: 'pi-question-circle', tone: 'muted', text: 'Unknown widget'};
  }
}
