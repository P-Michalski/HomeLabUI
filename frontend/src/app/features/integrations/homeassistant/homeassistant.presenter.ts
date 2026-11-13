import {Row, shortDateTime, WidgetContent} from '../shared/data-widget/widget-content';

export function presentHomeAssistant(view: string, data: any): WidgetContent {
  switch (view) {
    case 'overview':
      return {kind: 'tiles', minTileWidth: 110, heading: data.locationName ?? undefined, tiles: [
        {label: 'Entities', value: String(data.entities)},
        {label: 'Automations', value: `${data.automationsOn}/${data.automations}`, detail: 'turned on'},
        {label: 'Unavailable', value: String(data.unavailable)},
        {label: 'Updates', value: String(data.updates)},
        {label: 'Version', value: data.version ?? '-', detail: data.state === 'RUNNING' ? 'Running' : data.state ?? ''},
      ]};
    case 'unavailable':
      if (data.length === 0) {
        return {kind: 'message', icon: 'pi-check-circle', tone: 'good', text: 'Every entity is available'};
      }
      return {kind: 'rows', emptyText: '', rows: data.map((entity: any): Row => ({
        title: entity.name,
        subtitle: entity.entityId,
        status: 'bad',
        meta: entity.since ? [`since ${shortDateTime(entity.since)}`] : [],
      }))};
    case 'updates':
      if (data.length === 0) {
        return {kind: 'message', icon: 'pi-check-circle', tone: 'good', text: 'Everything is up to date'};
      }
      return {kind: 'rows', emptyText: '', rows: data.map((update: any): Row => ({
        title: update.name,
        subtitle: update.entityId,
        status: update.installing ? 'idle' : 'warning',
        meta: [update.installing ? 'installing' : `${update.installed ?? '?'} → ${update.latest ?? '?'}`],
      }))};
    case 'automations':
      return {kind: 'rows', emptyText: 'No automations yet', rows: data.map((automation: any): Row => ({
        title: automation.name,
        subtitle: automation.enabled ? 'on' : 'off',
        status: automation.enabled ? 'good' : 'idle',
        meta: [automation.lastTriggered ? `ran ${shortDateTime(automation.lastTriggered)}` : 'never ran'],
        actions: automation.enabled
          ? [
            {label: 'Run now', icon: 'pi-play', action: 'run', params: {entityId: automation.entityId}, confirm: `Run "${automation.name}" now?`},
            {label: 'Turn off', icon: 'pi-power-off', action: 'disable', params: {entityId: automation.entityId}, confirm: `Turn off "${automation.name}"? It will not run until turned on again.`, danger: true},
          ]
          : [{label: 'Turn on', icon: 'pi-power-off', action: 'enable', params: {entityId: automation.entityId}, confirm: `Turn on "${automation.name}"?`}],
      }))};
    case 'activity':
      return {kind: 'rows', emptyText: 'Nothing happened in the last 24 hours', rows: data.map((entry: any): Row => ({
        title: entry.name ?? entry.entityId ?? '-',
        subtitle: entry.message ?? undefined,
        meta: [shortDateTime(entry.when)],
      }))};
    default:
      return {kind: 'message', icon: 'pi-question-circle', tone: 'muted', text: 'Unknown widget'};
  }
}
