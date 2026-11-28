import {Row, RowStatus, shortDateTime, WidgetContent} from '../shared/data-widget/widget-content';

const QUALITY: Record<string, string> = {excellent: 'Excellent connection', fair: 'Fair connection', poor: 'Poor connection', unusable: 'No connection'};

function cameraStatus(camera: any): RowStatus {
  if (!camera.online) return 'bad';
  return camera.quality === 'poor' ? 'warning' : 'good';
}

function capitalised(text: string | null | undefined): string {
  return text ? text.charAt(0).toUpperCase() + text.slice(1) : '';
}

export function presentFrigate(view: string, data: any): WidgetContent {
  switch (view) {
    case 'overview':
      return {kind: 'tiles', minTileWidth: 90,
        heading: [data.version ? `Frigate ${data.version}` : null, data.updateAvailable && data.latestVersion ? `Update to ${data.latestVersion}` : null]
          .filter(Boolean).join(' · ') || undefined,
        tiles: [
          {label: 'Cameras', value: `${data.camerasOnline}/${data.cameras}`, detail: 'With picture'},
          {label: 'Detections today', value: `${data.eventsToday}${data.eventsTodayCapped ? '+' : ''}`},
          {label: 'Detection', value: `${data.detectionFps} fps`},
          ...(data.inferenceMs !== null && data.inferenceMs !== undefined
            ? [{label: 'Inference', value: `${data.inferenceMs} ms`, detail: data.detector ?? undefined}] : []),
          ...(data.recordingsUsedPercent !== null && data.recordingsUsedPercent !== undefined
            ? [{label: 'Storage', value: `${Math.round(data.recordingsUsedPercent)}%`, detail: 'Used'}] : []),
        ]};
    case 'cameras':
      return {kind: 'rows', emptyText: 'No cameras', rows: data.map((camera: any): Row => ({
        title: camera.name,
        subtitle: camera.quality ? QUALITY[camera.quality] ?? camera.quality : undefined,
        status: cameraStatus(camera),
        meta: camera.online
          ? [`${camera.cameraFps}${camera.expectedFps ? '/' + camera.expectedFps : ''} fps`, camera.detectionEnabled ? `Detecting ${camera.detectionFps}/s` : 'Detection off']
          : ['No picture'],
        tooltip: camera.reconnectsLastHour ? `${camera.reconnectsLastHour} reconnects in the last hour` : undefined,
      }))};
    case 'events':
      return {kind: 'rows', emptyText: 'No detections yet', rows: data.map((event: any): Row => ({
        title: [capitalised(event.label), event.subLabel].filter(Boolean).join(' · '),
        subtitle: [event.camera, ...(event.zones ?? [])].join(' · '),
        status: 'idle',
        meta: [...(event.end === null || event.end === undefined ? ['In view'] : []), ...(event.score !== null && event.score !== undefined ? [`${event.score}%`] : []), ...(event.start ? [shortDateTime(event.start)] : [])],
      }))};
    default:
      return {kind: 'message', icon: 'pi-question-circle', tone: 'muted', text: 'Unknown widget'};
  }
}
