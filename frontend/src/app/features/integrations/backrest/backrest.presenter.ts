import {Row, RowStatus, shortDateTime, WidgetAction, WidgetContent} from '../shared/data-widget/widget-content';
import {formatBytes} from '../shared/format';

/** Backrest reports SUCCESS, WARNING, ERROR, RUNNING, CANCELLED, or NONE for a plan that never ran. */
const STATES: Record<string, {label: string; status: RowStatus}> = {
  SUCCESS: {label: 'Succeeded', status: 'good'},
  WARNING: {label: 'Finished with warnings', status: 'warning'},
  ERROR: {label: 'Failed', status: 'bad'},
  RUNNING: {label: 'Running', status: 'idle'},
  CANCELLED: {label: 'Cancelled', status: 'idle'},
  NONE: {label: 'Never ran', status: 'idle'},
};

const stateOf = (status: string) => STATES[status] ?? {label: status, status: 'idle' as RowStatus};
/** Backrest gives times in milliseconds; the widgets format seconds. */
const at = (millis: number | null | undefined) => millis ? shortDateTime(Math.floor(millis / 1000)) : null;

/** "0 3 * * *" stays a cron expression; "every 6h" reads as Every 6h; no schedule means only by hand. */
function schedule(plan: any): string {
  if (!plan.schedule) return 'Only by hand';
  return plan.schedule.startsWith('every ') ? `Every ${plan.schedule.slice(6)}` : plan.schedule;
}

function seconds(millis: number): string {
  return millis < 1000 ? '<1 s' : `${Math.round(millis / 1000)} s`;
}

function backUp(plan: any): WidgetAction[] {
  if (plan.status === 'RUNNING') return [];
  return [{label: 'Back up now', icon: 'pi-play', action: 'backup', params: {plan: plan.id}, confirm: 'Start a backup of this plan now?'}];
}

export function presentBackrest(view: string, data: any): WidgetContent {
  switch (view) {
    case 'overview': {
      const last = stateOf(data.lastStatus);
      return {kind: 'tiles', minTileWidth: 100, tiles: [
        {label: 'Plans', value: String(data.plans), detail: data.instance ?? undefined},
        {label: 'Failing', value: String(data.failingPlans)},
        {label: 'Last backup', value: at(data.lastBackupAt) ?? 'Never', detail: data.lastBackupAt ? last.label : undefined},
        {label: 'Next backup', value: at(data.nextBackupAt) ?? '-'},
        {label: 'Backups in 30 days', value: String(data.backups30Days), detail: data.failures30Days ? `${data.failures30Days} failed` : undefined},
        {label: 'Added in 30 days', value: formatBytes(data.protectedBytes)},
      ]};
    }
    case 'plans':
      return {kind: 'rows', emptyText: 'No backup plans', rows: data.map((plan: any): Row => {
        const state = stateOf(plan.status);
        return {
          title: plan.id,
          subtitle: schedule(plan),
          status: state.status,
          meta: [state.label, plan.lastBackupAt ? `Last ${at(plan.lastBackupAt)}` : null,
            plan.lastBytesAdded != null && plan.status !== 'NONE' ? `+${formatBytes(plan.lastBytesAdded)}` : null].filter(Boolean) as string[],
          tooltip: [`Repository ${plan.repo}`, plan.nextBackupAt ? `Next ${at(plan.nextBackupAt)}` : null,
            `30 days: ${plan.successes30Days} ok, ${plan.warnings30Days} warnings, ${plan.failures30Days} failed`].filter(Boolean).join(' · '),
          actions: backUp(plan),
        };
      })};
    case 'backups':
      return {kind: 'rows', emptyText: 'No backups yet', rows: data.map((backup: any): Row => {
        const state = stateOf(backup.status);
        return {
          title: backup.plan,
          subtitle: at(backup.at) ?? undefined,
          status: state.status,
          meta: [state.label, seconds(backup.durationMs), `+${formatBytes(backup.bytesAdded)}`],
          tooltip: backup.repo ? `Repository ${backup.repo}` : undefined,
        };
      })};
    default:
      return {kind: 'message', icon: 'pi-question-circle', tone: 'muted', text: 'Unknown widget'};
  }
}
