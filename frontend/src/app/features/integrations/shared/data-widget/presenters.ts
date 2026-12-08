import {IntegrationType} from '../../../../core/models/integrations/integration.model';
import {Presenter} from './widget-content';
import {presentHomeAssistant} from '../../homeassistant/homeassistant.presenter';
import {presentN8n} from '../../n8n/n8n.presenter';
import {presentUpSnap} from '../../upsnap/upsnap.presenter';
import {presentSpeedtest} from '../../speedtest/speedtest.presenter';
import {presentScrutiny} from '../../scrutiny/scrutiny.presenter';
import {presentPbs} from '../../pbs/pbs.presenter';
import {presentUnifi} from '../../unifi/unifi.presenter';
import {presentNut} from '../../nut/nut.presenter';
import {presentHealthchecks} from '../../healthchecks/healthchecks.presenter';
import {presentBackrest} from '../../backrest/backrest.presenter';
import {presentBeszel} from '../../beszel/beszel.presenter';
import {presentNetAlertX} from '../../netalertx/netalertx.presenter';
import {presentCrowdSec} from '../../crowdsec/crowdsec.presenter';
import {presentDockge} from '../../dockge/dockge.presenter';
import {presentBazarr} from '../../bazarr/bazarr.presenter';
import {presentHomebox} from '../../homebox/homebox.presenter';
import {presentAntigravity} from '../../antigravity/antigravity.presenter';
import {presentPlugin} from '../../plugin/plugin.presenter';
import {presentPaperless} from '../../paperless/paperless.presenter';
import {presentSeerr} from '../../seerr/seerr.presenter';
import {presentDocker} from '../../docker/docker.presenter';
import {presentAuthentik} from '../../authentik/authentik.presenter';
import {presentGrafana} from '../../grafana/grafana.presenter';
import {presentVaultwarden} from '../../vaultwarden/vaultwarden.presenter';
import {presentFrigate} from '../../frigate/frigate.presenter';
import {presentMqtt} from '../../mqtt/mqtt.presenter';
import {presentTailnet} from '../../tailnet/tailnet.presenter';
import {presentWgEasy} from '../../wg-easy/wg-easy.presenter';
import {presentNavidrome} from '../../navidrome/navidrome.presenter';
import {presentAudiobookshelf} from '../../audiobookshelf/audiobookshelf.presenter';
import {presentMiniflux} from '../../miniflux/miniflux.presenter';
import {presentChangedetection} from '../../changedetection/changedetection.presenter';
import {presentGotify} from '../../gotify/gotify.presenter';
import {presentTechnitium} from '../../technitium/technitium.presenter';
import {presentWud} from '../../wud/wud.presenter';
import {presentAlertmanager} from '../../alertmanager/alertmanager.presenter';
import {presentNetdata} from '../../netdata/netdata.presenter';
import {presentProwlarr} from '../../prowlarr/prowlarr.presenter';
import {presentSabnzbd} from '../../sabnzbd/sabnzbd.presenter';
import {presentTransmission} from '../../transmission/transmission.presenter';
import {presentOllama} from '../../ollama/ollama.presenter';
import {presentPortainer} from '../../portainer/portainer.presenter';
import {presentJellyfin} from '../../jellyfin/jellyfin.presenter';
import {presentPihole} from '../../pihole/pihole.presenter';
import {presentQbittorrent} from '../../qbittorrent/qbittorrent.presenter';
import {presentLidarr, presentRadarr, presentSonarr} from '../../arr/arr.presenter';
import {presentGitea} from '../../gitea/gitea.presenter';
import {presentPrometheus} from '../../prometheus/prometheus.presenter';
import {presentTraefik} from '../../traefik/traefik.presenter';
import {presentAgent} from '../../agent/agent.presenter';
import {presentGlances} from '../../glances/glances.presenter';
import {presentPulse} from '../../pulse/pulse.presenter';
import {presentNginxProxyManager} from '../../nginx-proxy-manager/nginx-proxy-manager.presenter';
import {presentSyncthing} from '../../syncthing/syncthing.presenter';
import {presentImmich} from '../../immich/immich.presenter';
import {presentNextcloud} from '../../nextcloud/nextcloud.presenter';

/** Integrations whose widgets are described by data rather than by their own components. */
export const DATA_WIDGET_PRESENTERS: Partial<Record<IntegrationType, Presenter>> = {
  [IntegrationType.HOME_ASSISTANT]: presentHomeAssistant,
  [IntegrationType.N8N]: presentN8n,
  [IntegrationType.UPSNAP]: presentUpSnap,
  [IntegrationType.SPEEDTEST_TRACKER]: presentSpeedtest,
  [IntegrationType.SCRUTINY]: presentScrutiny,
  [IntegrationType.PROXMOX_BACKUP_SERVER]: presentPbs,
  [IntegrationType.UNIFI]: presentUnifi,
  [IntegrationType.NUT]: presentNut,
  [IntegrationType.HEALTHCHECKS]: presentHealthchecks,
  [IntegrationType.PAPERLESS]: presentPaperless,
  [IntegrationType.JELLYSEERR]: presentSeerr,
  [IntegrationType.DOCKER]: presentDocker,
  [IntegrationType.AUTHENTIK]: presentAuthentik,
  [IntegrationType.GRAFANA]: presentGrafana,
  [IntegrationType.VAULTWARDEN]: presentVaultwarden,
  [IntegrationType.FRIGATE]: presentFrigate,
  [IntegrationType.MQTT]: presentMqtt,
  [IntegrationType.HEADSCALE]: (view, data) => presentTailnet(view, data),
  [IntegrationType.TAILSCALE]: (view, data) => presentTailnet(view, data),
  [IntegrationType.WG_EASY]: presentWgEasy,
  [IntegrationType.BACKREST]: presentBackrest,
  [IntegrationType.BESZEL]: presentBeszel,
  [IntegrationType.NETALERTX]: presentNetAlertX,
  [IntegrationType.CROWDSEC]: presentCrowdSec,
  [IntegrationType.DOCKGE]: presentDockge,
  [IntegrationType.BAZARR]: presentBazarr,
  [IntegrationType.HOMEBOX]: presentHomebox,
  [IntegrationType.ANTIGRAVITY]: presentAntigravity,
  [IntegrationType.AGENT]: presentAgent,
  [IntegrationType.PLUGIN]: presentPlugin,
  [IntegrationType.NAVIDROME]: presentNavidrome,
  [IntegrationType.AUDIOBOOKSHELF]: presentAudiobookshelf,
  [IntegrationType.MINIFLUX]: presentMiniflux,
  [IntegrationType.CHANGEDETECTION]: presentChangedetection,
  [IntegrationType.GOTIFY]: presentGotify,
  [IntegrationType.TECHNITIUM]: presentTechnitium,
  [IntegrationType.WHATS_UP_DOCKER]: presentWud,
  [IntegrationType.ALERTMANAGER]: presentAlertmanager,
  [IntegrationType.NETDATA]: presentNetdata,
  [IntegrationType.PROWLARR]: presentProwlarr,
  [IntegrationType.LIDARR]: presentLidarr,
  [IntegrationType.SABNZBD]: presentSabnzbd,
  [IntegrationType.TRANSMISSION]: presentTransmission,
  [IntegrationType.OLLAMA]: presentOllama,
  [IntegrationType.PORTAINER]: presentPortainer,
  [IntegrationType.JELLYFIN]: presentJellyfin,
  [IntegrationType.PIHOLE]: presentPihole,
  [IntegrationType.QBITTORRENT]: presentQbittorrent,
  [IntegrationType.RADARR]: presentRadarr,
  [IntegrationType.SONARR]: presentSonarr,
  [IntegrationType.GITEA]: presentGitea,
  [IntegrationType.PROMETHEUS]: presentPrometheus,
  [IntegrationType.TRAEFIK]: presentTraefik,
  [IntegrationType.GLANCES]: presentGlances,
  [IntegrationType.PULSE]: presentPulse,
  [IntegrationType.NGINX_PROXY_MANAGER]: presentNginxProxyManager,
  [IntegrationType.SYNCTHING]: presentSyncthing,
  [IntegrationType.IMMICH]: presentImmich,
  [IntegrationType.NEXTCLOUD]: presentNextcloud,
};
