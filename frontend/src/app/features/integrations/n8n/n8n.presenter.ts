import {Row, RowStatus, shortDateTime, WidgetContent} from '../shared/data-widget/widget-content';

const FAILED = ['error', 'crashed'];

function executionStatus(status: string): RowStatus {
  if (FAILED.includes(status)) {
    return 'bad';
  }
  if (status === 'success') {
    return 'good';
  }
  return status === 'running' || status === 'waiting' || status === 'new' ? 'warning' : 'idle';
}

function executionRow(execution: any): Row {
  return {
    title: execution.workflow ?? 'Deleted workflow',
    subtitle: execution.mode ?? undefined,
    status: executionStatus(execution.status),
    meta: [...(execution.seconds === null ? [execution.status] : [`${execution.seconds.toFixed(1)} s`]), shortDateTime(execution.started)],
    tooltip: execution.status,
  };
}

export function presentN8n(view: string, data: any): WidgetContent {
  switch (view) {
    case 'overview':
      return {kind: 'tiles', minTileWidth: 120, tiles: [
        {label: 'Workflows', value: String(data.workflows)},
        {label: 'Active', value: String(data.active)},
        {label: 'Recent runs', value: String(data.recentRuns)},
        {label: 'Failures', value: String(data.recentFailures), detail: 'In recent runs'},
      ]};
    case 'workflows':
      return {kind: 'rows', summary: `${data.length} ${data.length === 1 ? 'workflow' : 'workflows'}`, emptyText: 'No workflows yet', rows: data.map((workflow: any): Row => ({
        title: workflow.name,
        status: workflow.active ? 'good' : 'idle',
        meta: [workflow.active ? 'Active' : 'Inactive'],
        tooltip: `Updated ${shortDateTime(workflow.updated)}`,
      }))};
    case 'executions':
      return {kind: 'rows', rows: data.map(executionRow), emptyText: 'No runs yet'};
    case 'failed-executions': {
      const failed = data.filter((execution: any) => FAILED.includes(execution.status));
      if (failed.length === 0) {
        return {kind: 'message', icon: 'pi-check-circle', tone: 'good', text: 'No failed runs'};
      }
      return {kind: 'rows', rows: failed.map(executionRow), emptyText: ''};
    }
    default:
      return {kind: 'message', icon: 'pi-question-circle', tone: 'muted', text: 'Unknown widget'};
  }
}
