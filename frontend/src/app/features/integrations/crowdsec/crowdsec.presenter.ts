import {Row, RowStatus, shortDateTime, WidgetAction, WidgetContent} from '../shared/data-widget/widget-content';
import {formatDuration} from '../shared/format';

/** Who made a decision: a local scenario, someone with cscli, or the community blocklist. */
const ORIGINS: Record<string, string> = {
  crowdsec: 'Detected',
  cscli: 'Added by hand',
  CAPI: 'Community list',
  lists: 'Community list',
  console: 'From the console',
};

/** "crowdsecurity/ssh-bf" reads as "ssh-bf"; hand-written reasons stay as they are. */
function scenario(name: string | null): string {
  return name ? name.replace(/^crowdsecurity\//, '') : '-';
}

function unban(decision: any): WidgetAction[] {
  return [{label: 'Unban', icon: 'pi-unlock', action: 'unban', params: {id: decision.id},
    confirm: 'Remove this decision? The address will be let in again.', danger: true}];
}

export function presentCrowdSec(view: string, data: any): WidgetContent {
  switch (view) {
    case 'overview':
      return {kind: 'tiles', minTileWidth: 100, tiles: [
        {label: 'Active decisions', value: String(data.activeDecisions)},
        {label: 'Blocked addresses', value: String(data.blockedAddresses)},
        {label: 'Alerts today', value: String(data.alerts24h)},
        {label: 'Most detected', value: data.topScenario ? scenario(data.topScenario) : '-'},
        {label: 'Last alert', value: data.lastAlertAt ? shortDateTime(data.lastAlertAt) : '-'},
      ]};
    case 'decisions':
      return {kind: 'rows', emptyText: 'Nobody is blocked', rows: data.map((decision: any): Row => ({
        title: decision.value,
        subtitle: scenario(decision.reason),
        status: decision.type === 'ban' ? 'bad' : 'warning',
        meta: [decision.type === 'ban' ? 'Ban' : decision.type, ORIGINS[decision.origin] ?? decision.origin,
          decision.expiresIn != null ? `${formatDuration(decision.expiresIn)} left` : null].filter(Boolean) as string[],
        tooltip: decision.scope,
        actions: unban(decision),
      }))};
    case 'alerts':
      return {kind: 'rows', emptyText: 'No alerts', rows: data.map((alert: any): Row => ({
        title: scenario(alert.scenario),
        subtitle: [alert.source, alert.country].filter(Boolean).join(' · '),
        status: (alert.origin === 'crowdsec' ? 'warning' : 'idle') as RowStatus,
        meta: [ORIGINS[alert.origin] ?? alert.origin, alert.events > 1 ? `${alert.events} events` : null,
          alert.at ? shortDateTime(alert.at) : null].filter(Boolean) as string[],
        tooltip: alert.network ?? undefined,
      }))};
    default:
      return {kind: 'message', icon: 'pi-question-circle', tone: 'muted', text: 'Unknown widget'};
  }
}
