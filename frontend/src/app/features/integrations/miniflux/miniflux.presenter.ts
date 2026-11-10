import {Row, shortDateTime, WidgetContent} from '../shared/data-widget/widget-content';

export function presentMiniflux(view: string, data: any): WidgetContent {
  switch (view) {
    case 'overview':
      return {kind: 'tiles', minTileWidth: 110, tiles: [
        {label: 'Unread', value: data.unread.toLocaleString('en-GB')},
        {label: 'Feeds', value: String(data.feeds)},
        {label: 'Categories', value: String(data.categories)},
        {label: 'Failing', value: String(data.failing), detail: `Version ${data.version}`},
      ]};
    case 'unread':
      if (data.length === 0) {
        return {kind: 'message', icon: 'pi-check-circle', tone: 'good', text: 'All caught up'};
      }
      return {kind: 'rows', emptyText: '', rows: data.map((entry: any): Row => ({
        title: entry.title,
        subtitle: entry.feed ?? undefined,
        meta: [shortDateTime(entry.published)],
        tooltip: entry.title,
      }))};
    case 'feeds':
      return {kind: 'rows', summary: `${data.length} ${data.length === 1 ? 'feed' : 'feeds'}`, emptyText: 'No feeds added yet', rows: data.map((feed: any): Row => ({
        title: feed.title,
        subtitle: feed.category ?? undefined,
        status: feed.disabled ? 'idle' : feed.errors > 0 ? 'bad' : 'good',
        meta: [`${feed.unread} unread`],
        tooltip: feed.error ?? `Checked ${shortDateTime(feed.checked)}`,
      }))};
    case 'categories':
      return {kind: 'rows', emptyText: 'No categories', rows: data.map((category: any): Row => ({
        title: category.title,
        meta: [`${category.unread} unread`, `${category.feeds} ${category.feeds === 1 ? 'feed' : 'feeds'}`],
      }))};
    default:
      return {kind: 'message', icon: 'pi-question-circle', tone: 'muted', text: 'Unknown widget'};
  }
}
