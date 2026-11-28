import {formatBytes, formatDuration, formatPercent} from '../integrations/shared/format';
import {MapNode, MapStatus} from './map-layout';

/** One line of a node's details: a translation key for the name and the value as text (or a key, when `translate`). */
export interface MapFact {
  key: string;
  value: string;
  translate?: boolean;
}

/** Facts shown in this order; the rest the backend may send is left out. */
const SHOWN = ['state', 'power', 'vmid', 'cpu', 'memory', 'uptime', 'image', 'status', 'dockerVersion', 'running', 'stopped',
  'model', 'deviceType', 'firmware', 'clients', 'network', 'signal', 'wakeable', 'hostName', 'quorate', 'nodes'];

export const STATUS_ICON: Record<MapStatus, string> = {
  OK: 'pi-check-circle',
  WARNING: 'pi-exclamation-triangle',
  ERROR: 'pi-times-circle',
  OFF: 'pi-minus-circle',
  UNKNOWN: 'pi-question-circle',
};

export const KIND_ICON: Record<string, string> = {
  CLUSTER: 'pi-sitemap',
  SERVER: 'pi-server',
  VM: 'pi-desktop',
  LXC: 'pi-inbox',
  DOCKER_HOST: 'pi-th-large',
  CONTAINER: 'pi-box',
  NETWORK_DEVICE: 'pi-wifi',
  DEVICE: 'pi-power-off',
  HOST: 'pi-globe',
  SERVICE: 'pi-link',
};

function number(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

export function describeFacts(node: MapNode): MapFact[] {
  const facts = node.facts;
  const lines: MapFact[] = [];
  for (const name of SHOWN) {
    const key = `APP.MAP.FACT.${name.toUpperCase()}`;
    if (name === 'memory') {
      const used = number(facts['memoryUsed']);
      const total = number(facts['memoryTotal']);
      if (total) lines.push({key, value: used === null ? formatBytes(total) : `${formatBytes(used)} / ${formatBytes(total)}`});
      continue;
    }
    const value = facts[name];
    if (value === undefined || value === null || value === '') continue;
    switch (name) {
      case 'cpu': {
        const cpus = number(facts['cpus']);
        lines.push({key, value: formatPercent(Number(value) * 100) + (cpus ? ` · ${cpus} CPU` : '')});
        break;
      }
      case 'uptime':
        if (Number(value) > 0) lines.push({key, value: formatDuration(Number(value))});
        break;
      case 'signal':
        lines.push({key, value: `${value} dBm`});
        break;
      case 'wakeable':
      case 'quorate':
        lines.push({key, value: value ? 'APP.MAP.YES' : 'APP.MAP.NO', translate: true});
        break;
      case 'network':
        lines.push(value === 'wired' ? {key, value: 'APP.MAP.WIRED', translate: true} : {key, value: String(value)});
        break;
      default:
        lines.push({key, value: String(value)});
    }
  }
  return lines;
}

/** A service link is only offered for web addresses, never for anything a browser would run. */
export function safeServiceUrl(url: string | null): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:' ? parsed.href : null;
  } catch {
    return null;
  }
}
