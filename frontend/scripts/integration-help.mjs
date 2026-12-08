// Builds the setup help shown in the add integration form from docs/integration-notes.md.
// Run with `npm run integration-help` after editing the notes. Stops when a section or an integration type has no match.
import {readFileSync, writeFileSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';

const frontend = join(dirname(fileURLToPath(import.meta.url)), '..');
const notesFile = join(frontend, '..', 'docs', 'integration-notes.md');
const modelFile = join(frontend, 'src', 'app', 'core', 'models', 'integrations', 'integration.model.ts');
const outputFile = join(frontend, 'src', 'app', 'features', 'integrations', 'add-integration-dialog', 'integration-help.ts');

const SECTIONS = {
  'Proxmox VE': ['PROXMOX'],
  'TrueNAS': ['TRUENAS'],
  'Nextcloud': ['NEXTCLOUD'],
  'Immich': ['IMMICH'],
  'Syncthing': ['SYNCTHING'],
  'Nginx Proxy Manager': ['NGINX_PROXY_MANAGER'],
  'Pulse': ['PULSE'],
  'Glances': ['GLANCES'],
  'Traefik': ['TRAEFIK'],
  'Prometheus': ['PROMETHEUS'],
  'Gitea': ['GITEA'],
  'Sonarr, Radarr and Lidarr': ['SONARR', 'RADARR', 'LIDARR'],
  'qBittorrent': ['QBITTORRENT'],
  'Pi-hole': ['PIHOLE'],
  'Jellyfin': ['JELLYFIN'],
  'Portainer': ['PORTAINER'],
  'Ollama': ['OLLAMA'],
  'Transmission': ['TRANSMISSION'],
  'SABnzbd': ['SABNZBD'],
  'Prowlarr': ['PROWLARR'],
  'Netdata': ['NETDATA'],
  'Alertmanager': ['ALERTMANAGER'],
  "What's Up Docker": ['WHATS_UP_DOCKER'],
  'Technitium DNS': ['TECHNITIUM'],
  'Gotify': ['GOTIFY'],
  'Changedetection.io': ['CHANGEDETECTION'],
  'Miniflux': ['MINIFLUX'],
  'Audiobookshelf': ['AUDIOBOOKSHELF'],
  'Navidrome': ['NAVIDROME'],
  'n8n': ['N8N'],
  'UpSnap': ['UPSNAP'],
  'Speedtest Tracker': ['SPEEDTEST_TRACKER'],
  'Scrutiny': ['SCRUTINY'],
  'Proxmox Backup Server': ['PROXMOX_BACKUP_SERVER'],
  'UniFi Network': ['UNIFI'],
  'NUT (Network UPS Tools)': ['NUT'],
  'Healthchecks': ['HEALTHCHECKS'],
  'Paperless-ngx': ['PAPERLESS'],
  'Jellyseerr / Seerr': ['JELLYSEERR'],
  'Docker Engine': ['DOCKER'],
  'authentik': ['AUTHENTIK'],
  'Grafana': ['GRAFANA'],
  'Vaultwarden': ['VAULTWARDEN'],
  'Frigate': ['FRIGATE'],
  'MQTT broker': ['MQTT'],
  'Headscale': ['HEADSCALE'],
  'Tailscale': ['TAILSCALE'],
  'WireGuard (wg-easy)': ['WG_EASY'],
  'Backrest': ['BACKREST'],
  'Beszel': ['BESZEL'],
  'NetAlertX': ['NETALERTX'],
  'CrowdSec': ['CROWDSEC'],
  'Dockge': ['DOCKGE'],
  'Bazarr': ['BAZARR'],
  'Homebox': ['HOMEBOX'],
  'Google Antigravity': ['ANTIGRAVITY'],
  'Home Assistant': ['HOME_ASSISTANT'],
  'Uptime Kuma': ['UPTIME_KUMA'],
  'AdGuard Home': ['ADGUARD_HOME'],
  'HomeLabUI agent': ['AGENT'],
  'Plugins': ['PLUGIN'],
  'Custom REST API': ['CUSTOM'],
};
// General notes and test reports are for maintainers, not for someone filling in the form.
const SKIPPED_SECTIONS = new Set(['All integrations', 'Actions', 'History']);
const isTestReport = text => /^(Developed and tested|Written against)/.test(text);

const help = {};
let section = null;
let inCode = false;
let code = [];
for (const line of readFileSync(notesFile, 'utf8').split(/\r?\n/)) {
  const heading = line.match(/^## (.+)$/);
  if (heading) {
    section = heading[1].trim();
    if (!SKIPPED_SECTIONS.has(section) && !SECTIONS[section]) {
      throw new Error(`No integration type for the section "${section}". Add it to SECTIONS.`);
    }
    continue;
  }
  if (!section || SKIPPED_SECTIONS.has(section)) {
    continue;
  }
  const lines = (help[section] ??= []);
  if (line.startsWith('```')) {
    if (inCode) {
      lines.push({code: code.join('\n')});
      code = [];
    }
    inCode = !inCode;
    continue;
  }
  if (inCode) {
    code.push(line);
  } else if (line.startsWith('- ')) {
    const text = line.slice(2).trim();
    if (!isTestReport(text)) {
      lines.push({text});
    }
  } else if (line.trim() && !line.startsWith('#')) {
    lines.push({text: line.trim()});
  }
}

const byType = {};
for (const [name, types] of Object.entries(SECTIONS)) {
  if (!help[name]?.length) {
    throw new Error(`The notes have no section "${name}".`);
  }
  for (const type of types) {
    byType[type] = help[name];
  }
}
// Only the IntegrationType enum, up to its closing brace.
const model = readFileSync(modelFile, 'utf8');
const enumStart = model.indexOf('export enum IntegrationType ');
const integrationTypeEnum = model.slice(enumStart, model.indexOf('}', enumStart));
const types = [...integrationTypeEnum.matchAll(/^\s+([A-Z0-9_]+) = '[A-Z0-9_]+',?\r?$/gm)].map(match => match[1]);
const missing = types.filter(type => !byType[type]);
if (missing.length) {
  throw new Error(`No setup notes for ${missing.join(', ')}. Add a section to docs/integration-notes.md.`);
}

const body = Object.entries(byType)
  .map(([type, lines]) => `  ${type}: ${JSON.stringify(lines)},`)
  .join('\n');
writeFileSync(outputFile, `// Generated from docs/integration-notes.md by \`npm run integration-help\`. Edit the notes, not this file.
import {IntegrationType} from '../../../core/models/integrations/integration.model';

export type HelpLine = {text: string} | {code: string};

export const INTEGRATION_HELP: Record<IntegrationType, HelpLine[]> = {
${body}
};
`);
console.log(`Setup help written for ${Object.keys(byType).length} of ${types.length} integration types.`);
