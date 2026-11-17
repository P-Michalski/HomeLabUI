import {Row, RowStatus, shortDateTime, WidgetAction, WidgetContent} from '../shared/data-widget/widget-content';

/** The request's own state first; once approved, what happened to the title. */
export function requestState(request: any): {label: string; status: RowStatus} {
  switch (request.status) {
    case 1: return {label: 'Waiting for approval', status: 'warning'};
    case 3: return {label: 'Declined', status: 'idle'};
    case 4: return {label: 'Failed', status: 'bad'};
  }
  switch (request.mediaStatus) {
    case 5: return {label: 'Available', status: 'good'};
    case 4: return {label: 'Partly available', status: 'good'};
    case 3: return {label: 'Processing', status: 'idle'};
    default: return {label: 'Approved', status: 'good'};
  }
}

function kind(request: any): string {
  if (request.type !== 'tv') return request.is4k ? 'Movie, 4K' : 'Movie';
  const seasons = request.seasons.length ? (request.seasons.length === 1 ? `Season ${request.seasons[0]}` : `Seasons ${request.seasons.join(', ')}`) : 'Series';
  return request.is4k ? `${seasons}, 4K` : seasons;
}

function actions(request: any): WidgetAction[] {
  if (request.status !== 1) return [];
  return [
    {label: 'Approve', icon: 'pi-check', action: 'approve', params: {id: request.id}, confirm: `Approve ${request.title}?`},
    {label: 'Decline', icon: 'pi-times', action: 'decline', params: {id: request.id}, confirm: `Decline ${request.title}?`, danger: true},
  ];
}

function requestRows(data: any[], emptyText: string): WidgetContent {
  return {kind: 'rows', emptyText, rows: data.map((request: any): Row => {
    const state = requestState(request);
    return {
      title: request.year ? `${request.title} (${request.year})` : request.title,
      subtitle: `${kind(request)} · ${request.requestedBy}`,
      status: state.status,
      meta: [state.label, ...(request.created ? [shortDateTime(request.created)] : [])],
      actions: actions(request),
    };
  })};
}

export function presentSeerr(view: string, data: any): WidgetContent {
  switch (view) {
    case 'overview':
      return {kind: 'tiles', minTileWidth: 90,
        heading: [data.version ? `Version ${data.version}` : null, data.updateAvailable ? 'Update available' : null].filter(Boolean).join(' · ') || undefined,
        tiles: [
          {label: 'Waiting', value: String(data.pending), detail: 'For approval'},
          {label: 'Processing', value: String(data.processing)},
          {label: 'Available', value: String(data.available)},
          {label: 'Declined', value: String(data.declined)},
          {label: 'Requests', value: String(data.total), detail: `${data.movies} movies · ${data.series} series`},
          ...(data.openIssues ? [{label: 'Open issues', value: String(data.openIssues)}] : []),
        ]};
    case 'requests':
      return requestRows(data, 'No requests yet');
    case 'pending':
      return requestRows(data, 'Nothing waits for approval');
    default:
      return {kind: 'message', icon: 'pi-question-circle', tone: 'muted', text: 'Unknown widget'};
  }
}
