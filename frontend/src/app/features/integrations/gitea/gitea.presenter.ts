import {Row, shortDateTime, WidgetContent} from '../shared/data-widget/widget-content';

function repositoryLabels(repository: any): string {
  return [repository.isPrivate ? 'private' : null, repository.fork ? 'fork' : null, repository.mirror ? 'mirror' : null, repository.archived ? 'archived' : null]
    .filter(label => label !== null)
    .join(' · ');
}

function workItemRow(item: any): Row {
  return {
    title: item.title,
    subtitle: `${item.repository} #${item.number}`,
    meta: [item.author ?? '', shortDateTime(item.updated)].filter(text => text !== ''),
    tooltip: item.comments > 0 ? `${item.comments} comments` : '',
  };
}

export function presentGitea(view: string, data: any): WidgetContent {
  switch (view) {
    case 'overview':
      return {kind: 'tiles', minTileWidth: 120, tiles: [
        {label: 'Repositories', value: String(data.repositories), detail: `${data.privateRepositories} private`},
        {label: 'Open issues', value: String(data.openIssues)},
        {label: 'Open PRs', value: String(data.openPullRequests)},
        {label: 'Unread', value: String(data.unreadNotifications), detail: `Gitea ${data.version}`},
      ]};
    case 'repositories':
      return {kind: 'rows', summary: `${data.length} ${data.length === 1 ? 'repository' : 'repositories'}`, emptyText: 'No repositories yet', rows: data.map((repository: any): Row => ({
        title: repository.name,
        subtitle: repositoryLabels(repository) || undefined,
        meta: [`${repository.openIssues} ${repository.openIssues === 1 ? 'issue' : 'issues'}`, `${repository.openPullRequests} ${repository.openPullRequests === 1 ? 'PR' : 'PRs'}`],
        tooltip: repository.description ?? '',
      }))};
    case 'issues':
      return {kind: 'rows', rows: data.map(workItemRow), emptyText: 'No open issues'};
    case 'pull-requests':
      return {kind: 'rows', rows: data.map(workItemRow), emptyText: 'No open pull requests'};
    case 'notifications':
      if (data.length === 0) {
        return {kind: 'message', icon: 'pi-check-circle', tone: 'good', text: 'No unread notifications'};
      }
      return {kind: 'rows', emptyText: '', rows: data.map((notification: any): Row => ({
        title: notification.title,
        subtitle: notification.repository,
        meta: [notification.type, shortDateTime(notification.updated)],
      }))};
    default:
      return {kind: 'message', icon: 'pi-question-circle', tone: 'muted', text: 'Unknown widget'};
  }
}
