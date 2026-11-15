import {Row, RowStatus, shortDateTime, WidgetContent} from '../shared/data-widget/widget-content';

const STATUS: Record<string, string> = {INVITED: 'Invited', DISABLED: 'Disabled'};

/** An active account that opens with a password alone is worth a look; invited and disabled ones cannot sign in. */
function userStatus(user: any): RowStatus {
  if (user.status !== 'ACTIVE') return 'idle';
  return user.twoStep ? 'good' : 'warning';
}

export function presentVaultwarden(view: string, data: any): WidgetContent {
  switch (view) {
    case 'overview':
      return {kind: 'tiles', minTileWidth: 90, heading: data.version ? `Vaultwarden ${data.version}` : undefined, tiles: [
        {label: 'Users', value: String(data.users)},
        {label: 'Active users', value: String(data.active)},
        {label: 'Pending invitations', value: String(data.invited)},
        {label: 'With 2FA', value: `${data.withTwoStep}/${data.active}`, detail: 'Active accounts'},
        {label: 'Organizations', value: String(data.organizations)},
        ...(data.disabled ? [{label: 'Disabled', value: String(data.disabled)}] : []),
      ]};
    case 'users':
      return {kind: 'rows', emptyText: 'No users', rows: data.map((user: any): Row => ({
        title: user.email ?? user.name,
        subtitle: user.name && user.name !== user.email ? user.name : undefined,
        status: userStatus(user),
        meta: [user.status === 'ACTIVE' ? (user.twoStep ? 'Two-step login' : 'No two-step login') : STATUS[user.status] ?? user.status],
        tooltip: user.lastActive ? `Last active ${shortDateTime(user.lastActive)}` : undefined,
      }))};
    default:
      return {kind: 'message', icon: 'pi-question-circle', tone: 'muted', text: 'Unknown widget'};
  }
}
