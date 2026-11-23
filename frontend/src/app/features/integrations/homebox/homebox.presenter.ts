import {Row, RowStatus, WidgetContent} from '../shared/data-widget/widget-content';

/** An amount in Homebox's currency, or a plain number when the currency is not one the browser knows. */
export function money(value: number, currency: string | null): string {
  try {
    if (currency) return value.toLocaleString('en-GB', {style: 'currency', currency: currency.toUpperCase(), maximumFractionDigits: 0});
  } catch {
    // An unknown currency code: fall through.
  }
  return value.toLocaleString('en-GB', {maximumFractionDigits: 0});
}

/** How many days until a date, or since it. */
function days(left: number): string {
  if (left === 0) return 'Today';
  if (left > 0) return left === 1 ? 'In 1 day' : `In ${left} days`;
  return left === -1 ? '1 day ago' : `${-left} days ago`;
}

const WARRANTY: Record<string, {label: string; status: RowStatus}> = {
  ENDING: {label: 'Ends soon', status: 'warning'},
  EXPIRED: {label: 'Expired', status: 'idle'},
  VALID: {label: 'Valid', status: 'good'},
  LIFETIME: {label: 'Lifetime', status: 'good'},
};

const MAINTENANCE: Record<string, {label: string; status: RowStatus}> = {
  OVERDUE: {label: 'Overdue', status: 'bad'},
  DUE: {label: 'Due soon', status: 'warning'},
  LATER: {label: 'Scheduled', status: 'idle'},
};

export function presentHomebox(view: string, data: any): WidgetContent {
  switch (view) {
    case 'overview':
      return {kind: 'tiles', minTileWidth: 90,
        heading: [data.version ? `Homebox ${data.version}` : null, data.updateAvailable && data.latestVersion ? `Update to ${data.latestVersion}` : null]
          .filter(Boolean).join(' · ') || undefined,
        tiles: [
          {label: 'Items', value: String(data.items), detail: `${data.locations} locations`},
          {label: 'Value', value: money(data.totalValue, data.currency)},
          {label: 'Warranties ending', value: String(data.warrantiesEnding), detail: `${data.withWarranty} with warranty`},
          {label: 'Maintenance due', value: String(data.maintenanceDue)},
        ]};
    case 'items':
      return {kind: 'rows', summary: `${data.length} items`, emptyText: 'No items', rows: data.map((item: any): Row => ({
        title: item.quantity > 1 ? `${item.name} × ${item.quantity}` : item.name,
        subtitle: [item.location, item.manufacturer].filter(Boolean).join(' · ') || undefined,
        meta: [item.price ? money(item.price, null) : null, item.purchased ? `Bought ${item.purchased}` : null].filter(Boolean) as string[],
      }))};
    case 'warranties':
      return {kind: 'rows', emptyText: 'No items with a warranty', rows: data.map((warranty: any): Row => {
        const kind = WARRANTY[warranty.status] ?? WARRANTY['VALID'];
        return {
          title: warranty.name,
          subtitle: warranty.location ?? undefined,
          status: kind.status,
          meta: [kind.label, warranty.daysLeft != null ? days(warranty.daysLeft) : null].filter(Boolean) as string[],
          tooltip: warranty.expires ?? undefined,
        };
      })};
    case 'maintenance':
      return {kind: 'rows', emptyText: 'No maintenance scheduled', rows: data.map((task: any): Row => {
        const kind = MAINTENANCE[task.status] ?? MAINTENANCE['LATER'];
        return {
          title: task.name,
          subtitle: task.item ?? undefined,
          status: kind.status,
          meta: [kind.label, task.daysLeft != null ? days(task.daysLeft) : null].filter(Boolean) as string[],
          tooltip: task.scheduled ?? undefined,
        };
      })};
    default:
      return {kind: 'message', icon: 'pi-question-circle', tone: 'muted', text: 'Unknown widget'};
  }
}
