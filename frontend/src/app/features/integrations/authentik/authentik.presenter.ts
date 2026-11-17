import {Row, RowStatus, shortDateTime, WidgetContent} from '../shared/data-widget/widget-content';

const SIGN_IN: Record<string, {label: string; status: RowStatus}> = {
  login: {label: 'Signed in', status: 'good'},
  login_failed: {label: 'Failed sign-in', status: 'bad'},
  logout: {label: 'Signed out', status: 'idle'},
};

export function presentAuthentik(view: string, data: any): WidgetContent {
  switch (view) {
    case 'overview':
      return {kind: 'tiles', minTileWidth: 90,
        heading: [data.version ? `authentik ${data.version}` : null, data.outdated && data.latestVersion ? `Update to ${data.latestVersion}` : null].filter(Boolean).join(' · ') || undefined,
        tiles: [
          {label: 'Users', value: String(data.users)},
          {label: 'Applications', value: String(data.applications)},
          {label: 'Sessions', value: String(data.sessions)},
          {label: 'Failed sign-ins', value: String(data.failedSignIns24h), detail: 'Last 24 hours'},
          {label: 'Outposts', value: `${data.outposts - data.outpostsDown}/${data.outposts}`, detail: 'Connected'},
          ...(data.failedTasks !== null && data.failedTasks !== undefined ? [{label: 'Failed tasks', value: String(data.failedTasks)}] : []),
        ]};
    case 'sign-ins':
      return {kind: 'rows', emptyText: 'No sign-ins yet', rows: data.map((signIn: any): Row => {
        const state = SIGN_IN[signIn.action] ?? {label: signIn.action, status: 'idle' as RowStatus};
        return {
          title: signIn.user,
          subtitle: [signIn.ip, signIn.place].filter(Boolean).join(' · ') || undefined,
          status: state.status,
          meta: [state.label, ...(signIn.time ? [shortDateTime(signIn.time)] : [])],
        };
      })};
    case 'applications':
      return {kind: 'rows', summary: `${data.length} applications`, emptyText: 'No applications', rows: data.map((app: any): Row => ({
        title: app.name,
        subtitle: [app.providerType, app.provider].filter(Boolean).join(' · ') || undefined,
        status: app.provider ? 'good' : 'warning',
        meta: app.provider ? (app.group ? [app.group] : []) : ['No provider'],
        tooltip: app.launchUrl ?? undefined,
      }))};
    case 'outposts':
      return {kind: 'rows', emptyText: 'No outposts', rows: data.map((outpost: any): Row => ({
        title: outpost.name,
        subtitle: [outpost.type, `${outpost.providers} providers`].filter(Boolean).join(' · '),
        status: !outpost.connected ? 'bad' : outpost.outdated ? 'warning' : 'good',
        meta: [outpost.connected ? 'Connected' : 'Not connected', ...(outpost.version ? [outpost.outdated ? `${outpost.version} (outdated)` : outpost.version] : [])],
        tooltip: outpost.lastSeen ? `Last seen ${shortDateTime(outpost.lastSeen)}` : 'Never connected',
      }))};
    default:
      return {kind: 'message', icon: 'pi-question-circle', tone: 'muted', text: 'Unknown widget'};
  }
}
