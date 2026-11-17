import {Row, RowStatus, shortDateTime, WidgetContent} from '../shared/data-widget/widget-content';

const TASK_STATES: Record<string, {label: string; status: RowStatus}> = {
  SUCCESS: {label: 'Added', status: 'good'},
  FAILURE: {label: 'Failed', status: 'bad'},
  PENDING: {label: 'Waiting', status: 'idle'},
  STARTED: {label: 'Processing', status: 'warning'},
  REVOKED: {label: 'Cancelled', status: 'idle'},
};

function documentRow(document: any, inbox: boolean): Row {
  return {
    title: document.title,
    subtitle: [document.correspondent, document.documentType, document.created].filter(Boolean).join(' · ') || undefined,
    meta: [...document.tags.slice(0, 3).map((tag: any) => tag.name), ...(document.tags.length > 3 ? [`+${document.tags.length - 3} more`] : [])],
    tooltip: [document.added ? `Added ${shortDateTime(document.added)}` : null, document.pages ? `${document.pages} pages` : null].filter(Boolean).join(' · ') || undefined,
    actions: inbox ? [{label: 'Done', icon: 'pi-check', action: 'remove-from-inbox', params: {id: document.id}, confirm: `Take ${document.title} out of the inbox?`}] : [],
  };
}

export function presentPaperless(view: string, data: any): WidgetContent {
  switch (view) {
    case 'overview':
      return {kind: 'tiles', minTileWidth: 90, heading: data.version ? `Paperless-ngx ${data.version}` : undefined, tiles: [
        {label: 'Documents', value: String(data.documents)},
        {label: 'Inbox', value: String(data.inbox)},
        {label: 'Correspondents', value: String(data.correspondents)},
        {label: 'Tags', value: String(data.tags)},
        {label: 'Document types', value: String(data.documentTypes)},
      ]};
    case 'inbox':
      return {kind: 'rows', summary: data.length ? `${data.length} in the inbox` : undefined, emptyText: 'The inbox is empty',
        rows: data.map((document: any) => documentRow(document, true))};
    case 'recent':
      return {kind: 'rows', emptyText: 'No documents yet', rows: data.map((document: any) => documentRow(document, false))};
    case 'tasks':
      return {kind: 'rows', emptyText: 'No files to review', rows: data.map((task: any): Row => {
        const state = TASK_STATES[task.status] ?? {label: task.status, status: 'idle' as RowStatus};
        return {
          title: task.fileName ?? `Task ${task.id}`,
          subtitle: task.status === 'FAILURE' ? task.result ?? undefined : undefined,
          status: state.status,
          meta: [state.label, ...(task.created ? [shortDateTime(task.created)] : [])],
          tooltip: task.status === 'FAILURE' ? undefined : task.result ?? undefined,
          actions: [{label: 'Dismiss', icon: 'pi-eye-slash', action: 'dismiss-task', params: {id: task.id}, confirm: `Dismiss ${task.fileName ?? 'this task'} from the list?`}],
        };
      })};
    default:
      return {kind: 'message', icon: 'pi-question-circle', tone: 'muted', text: 'Unknown widget'};
  }
}
