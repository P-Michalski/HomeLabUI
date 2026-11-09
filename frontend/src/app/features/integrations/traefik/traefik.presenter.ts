import {Row, WidgetContent} from '../shared/data-widget/widget-content';

function routerRow(router: any): Row {
  return {
    title: router.name,
    subtitle: router.protocol === 'HTTP' ? undefined : router.protocol,
    status: router.status === 'enabled' ? 'good' : 'bad',
    meta: [router.service],
    tooltip: router.errors.length > 0 ? router.errors.join('; ') : router.rule ?? '',
  };
}

export function presentTraefik(view: string, data: any): WidgetContent {
  switch (view) {
    case 'overview':
      return {kind: 'tiles', minTileWidth: 110, tiles: [
        {label: 'Routers', value: String(data.routers)},
        {label: 'Services', value: String(data.services)},
        {label: 'Middlewares', value: String(data.middlewares)},
        {label: 'Warnings', value: String(data.warnings)},
        {label: 'Errors', value: String(data.errors)},
        {label: 'Certificates', value: String(data.certificates), detail: `Traefik ${data.version}`},
      ]};
    case 'problems':
      if (data.length === 0) {
        return {kind: 'message', icon: 'pi-check-circle', tone: 'good', text: 'No problems found'};
      }
      return {kind: 'rows', emptyText: '', rows: data.map((problem: any): Row => ({
        title: problem.name,
        subtitle: problem.kind,
        status: 'bad',
        meta: [problem.detail],
        tooltip: problem.detail,
      }))};
    case 'http-routers':
      return {kind: 'rows', summary: `${data.length} ${data.length === 1 ? 'router' : 'routers'}`, rows: data.map(routerRow), emptyText: 'No HTTP routers configured'};
    case 'tcp-udp-routers':
      return {kind: 'rows', rows: data.map(routerRow), emptyText: 'No TCP or UDP routers configured'};
    case 'services':
      return {kind: 'rows', summary: `${data.length} ${data.length === 1 ? 'service' : 'services'}`, emptyText: 'No services configured', rows: data.map((service: any): Row => {
        const healthy = service.status === 'enabled' && service.serversUp === service.serversTotal;
        return {
          title: service.name,
          subtitle: service.type ?? undefined,
          status: healthy ? 'good' : service.serversUp > 0 ? 'warning' : 'bad',
          meta: service.serversTotal > 0 ? [`${service.serversUp} / ${service.serversTotal} up`] : [service.status],
          tooltip: service.errors.join('; '),
        };
      })};
    case 'entrypoints':
      return {kind: 'rows', emptyText: 'No entry points reported', rows: data.map((entryPoint: any): Row => ({
        title: entryPoint.name,
        meta: [entryPoint.address],
      }))};
    default:
      return {kind: 'message', icon: 'pi-question-circle', tone: 'muted', text: 'Unknown widget'};
  }
}
