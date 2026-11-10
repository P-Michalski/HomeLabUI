import {formatBytes, formatPercent} from '../shared/format';
import {Row, shortDateTime, WidgetContent} from '../shared/data-widget/widget-content';

export function presentOllama(view: string, data: any): WidgetContent {
  switch (view) {
    case 'overview':
      return {kind: 'tiles', minTileWidth: 120, tiles: [
        {label: 'Models', value: String(data.models)},
        {label: 'Loaded', value: String(data.running)},
        {label: 'On disk', value: formatBytes(data.diskUsed), detail: `Ollama ${data.version}`},
      ]};
    case 'models':
      return {kind: 'rows', summary: `${data.length} ${data.length === 1 ? 'model' : 'models'}`, emptyText: 'No models downloaded yet', rows: data.map((model: any): Row => ({
        title: model.name,
        subtitle: [model.family, model.parameters].filter(Boolean).join(' · ') || undefined,
        meta: [formatBytes(model.size)],
        tooltip: model.quantization ?? '',
      }))};
    case 'running':
      if (data.length === 0) {
        return {kind: 'message', icon: 'pi-pause-circle', tone: 'muted', text: 'No model is loaded'};
      }
      return {kind: 'rows', emptyText: '', rows: data.map((model: any): Row => ({
        title: model.name,
        subtitle: model.family ?? undefined,
        status: 'good',
        meta: [formatBytes(model.size), model.gpuPercent > 0 ? `${formatPercent(model.gpuPercent)} GPU` : 'CPU'],
        tooltip: model.expires ? `Unloads ${shortDateTime(model.expires)}` : '',
      }))};
    default:
      return {kind: 'message', icon: 'pi-question-circle', tone: 'muted', text: 'Unknown widget'};
  }
}
