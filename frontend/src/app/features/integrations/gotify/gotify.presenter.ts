import {Row, RowStatus, shortDateTime, WidgetContent} from '../shared/data-widget/widget-content';

const HIGH_PRIORITY = 8;
const MEDIUM_PRIORITY = 4;

function priorityStatus(priority: number): RowStatus | undefined {
  if (priority >= HIGH_PRIORITY) {
    return 'bad';
  }
  return priority >= MEDIUM_PRIORITY ? 'warning' : undefined;
}

function messageRow(message: any): Row {
  return {
    title: message.title || message.text,
    subtitle: message.application ?? undefined,
    status: priorityStatus(message.priority),
    meta: [shortDateTime(message.date)],
    tooltip: message.text ?? '',
  };
}

export function presentGotify(view: string, data: any): WidgetContent {
  switch (view) {
    case 'overview':
      return {kind: 'tiles', minTileWidth: 110, tiles: [
        {label: 'Messages', value: String(data.messages)},
        {label: 'High priority', value: String(data.highPriority)},
        {label: 'Applications', value: String(data.applications)},
        {label: 'Clients', value: String(data.clients)},
        {label: 'Health', value: data.health === 'green' ? 'Good' : data.health ?? '-', detail: `Version ${data.version}`},
      ]};
    case 'messages':
      return {kind: 'rows', rows: data.map(messageRow), emptyText: 'No messages'};
    case 'high-priority': {
      const urgent = data.filter((message: any) => message.priority >= HIGH_PRIORITY);
      if (urgent.length === 0) {
        return {kind: 'message', icon: 'pi-check-circle', tone: 'good', text: 'No high priority messages'};
      }
      return {kind: 'rows', rows: urgent.map(messageRow), emptyText: ''};
    }
    case 'applications':
      return {kind: 'rows', emptyText: 'No applications set up', rows: data.map((application: any): Row => ({
        title: application.name,
        subtitle: application.description || undefined,
        meta: [`${application.messages} ${application.messages === 1 ? 'message' : 'messages'}`, shortDateTime(application.lastUsed)],
      }))};
    default:
      return {kind: 'message', icon: 'pi-question-circle', tone: 'muted', text: 'Unknown widget'};
  }
}
