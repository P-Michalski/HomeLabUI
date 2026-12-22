import {WidgetType} from '../models/integrations/widget.model';
import {IntegrationType} from '../models/integrations/integration.model';

export interface WidgetDefinition {
  type: WidgetType;
  integrationType: IntegrationType;
  name: string;
  category: string;
  defaultWidth: number;
  defaultHeight: number;
  /** For plugin widgets: the plugin and which of its widgets. */
  plugin?: string;
  pluginWidget?: string;
  /** Set for widgets that show one item chosen in their settings. */
  target?: 'node' | 'guest' | 'pool' | 'device' | 'disk';
  /** Set for widgets that can show several of the chosen items at once. */
  multiTarget?: boolean;
  /** Set for widgets whose charts can show different time ranges. */
  hasHistory?: boolean;
  /** Set for widgets drawn by the shared data widget. Names the view its presenter should build. */
  dataView?: string;
  description?: string;
}

export const WIDGET_CATALOG: WidgetDefinition[] = [
  {
    type: WidgetType.ADGUARD_STATUS,
    integrationType: IntegrationType.ADGUARD_HOME,
    name: 'AdGuard Status',
    category: 'Status',
    defaultWidth: 6,
    defaultHeight: 6,
    description: 'Shows protection state, pause time left, version and DNS service state.'
  },
  {
    type: WidgetType.ADGUARD_PROTECTION,
    integrationType: IntegrationType.ADGUARD_HOME,
    name: 'Protection Control',
    category: 'System',
    defaultWidth: 6,
    defaultHeight: 6,
    description: 'Turns protection off for a set time or until turned back on.'
  },
  {
    type: WidgetType.ADGUARD_STATS,
    integrationType: IntegrationType.ADGUARD_HOME,
    name: 'Global Statistics',
    category: 'Analytics',
    defaultWidth: 8,
    defaultHeight: 4,
    description: 'Displays the AdGuard statistics you choose.'
  },
  {
    type: WidgetType.ADGUARD_TOP_BLOCKED_DOMAINS,
    integrationType: IntegrationType.ADGUARD_HOME,
    name: 'Top Blocked Domains',
    category: 'Analytics',
    defaultWidth: 6,
    defaultHeight: 6,
    description: 'Lists the most frequently blocked domains.'
  },
  {
    type: WidgetType.ADGUARD_TOP_QUERIED_DOMAINS,
    integrationType: IntegrationType.ADGUARD_HOME,
    name: 'Top Queried Domains',
    category: 'Analytics',
    defaultWidth: 6,
    defaultHeight: 6,
    description: 'Lists the most frequently queried domains.'
  },
  {
    type: WidgetType.ADGUARD_TOP_UPSTREAMS,
    integrationType: IntegrationType.ADGUARD_HOME,
    name: 'Top Upstreams',
    category: 'Analytics',
    defaultWidth: 6,
    defaultHeight: 6,
    description: 'Lists upstream DNS servers by number of responses.'
  },
  {
    type: WidgetType.ADGUARD_AVG_RESPONSE_TIME,
    integrationType: IntegrationType.ADGUARD_HOME,
    name: 'Average Response Time',
    category: 'Analytics',
    defaultWidth: 6,
    defaultHeight: 6,
    description: 'Shows the average response time overall and per upstream.'
  },
  {
    type: WidgetType.ADGUARD_TOP_CLIENTS,
    integrationType: IntegrationType.ADGUARD_HOME,
    name: 'Top Clients',
    category: 'Analytics',
    defaultWidth: 6,
    defaultHeight: 6,
    description: 'Lists devices with the most queries.'
  },
  {
    type: WidgetType.ADGUARD_UPDATER,
    integrationType: IntegrationType.ADGUARD_HOME,
    name: 'Update Manager',
    category: 'System',
    defaultWidth: 4,
    defaultHeight: 4,
    description: 'Shows available AdGuard updates and installs them.'
  },
  // Uptime Kuma
  {
    type: WidgetType.UPTIME_KUMA_OVERVIEW,
    integrationType: IntegrationType.UPTIME_KUMA,
    name: 'Monitor Overview',
    category: 'Status',
    defaultWidth: 6,
    defaultHeight: 4,
    description: 'Counts monitors that are up, down, pending or in maintenance.'
  },
  {
    type: WidgetType.UPTIME_KUMA_MONITORS,
    integrationType: IntegrationType.UPTIME_KUMA,
    name: 'All Monitors',
    category: 'Status',
    defaultWidth: 6,
    defaultHeight: 5,
    description: 'Lists every monitor with its status and response time, problems first.'
  },
  {
    type: WidgetType.UPTIME_KUMA_PROBLEMS,
    integrationType: IntegrationType.UPTIME_KUMA,
    name: 'Monitor Problems',
    category: 'Status',
    defaultWidth: 6,
    defaultHeight: 4,
    description: 'Shows only monitors that are down or pending.'
  },
  {
    type: WidgetType.UPTIME_KUMA_UPTIME,
    integrationType: IntegrationType.UPTIME_KUMA,
    name: 'Uptime',
    category: 'Analytics',
    defaultWidth: 8,
    defaultHeight: 5,
    description: 'Shows monitor uptime over 24 hours, 30 days and 1 year.'
  },
  {
    type: WidgetType.UPTIME_KUMA_RESPONSE_TIMES,
    integrationType: IntegrationType.UPTIME_KUMA,
    name: 'Response Times',
    category: 'Analytics',
    defaultWidth: 6,
    defaultHeight: 6,
    description: 'Ranks monitors by 24-hour average response time.'
  },
  {
    type: WidgetType.UPTIME_KUMA_CERTIFICATES,
    integrationType: IntegrationType.UPTIME_KUMA,
    name: 'TLS Certificates',
    category: 'Security',
    defaultWidth: 6,
    defaultHeight: 4,
    description: 'Lists tracked certificates by days until expiry.'
  },
  // Proxmox
  {
    type: WidgetType.PROXMOX_OVERVIEW,
    integrationType: IntegrationType.PROXMOX,
    name: 'Cluster Overview',
    category: 'Status',
    defaultWidth: 8,
    defaultHeight: 4,
    description: 'Shows nodes, guests, quorum and total CPU and memory use.'
  },
  {
    type: WidgetType.PROXMOX_NODES,
    integrationType: IntegrationType.PROXMOX,
    name: 'Nodes',
    category: 'Status',
    defaultWidth: 8,
    defaultHeight: 5,
    description: 'Shows CPU, memory, disk and uptime for each node.'
  },
  {
    type: WidgetType.PROXMOX_GUESTS,
    integrationType: IntegrationType.PROXMOX,
    name: 'Virtual Machines & Containers',
    category: 'Status',
    defaultWidth: 8,
    defaultHeight: 5,
    description: 'Lists VMs and containers with their status and resource use.'
  },
  {
    type: WidgetType.PROXMOX_STORAGE,
    integrationType: IntegrationType.PROXMOX,
    name: 'Storage',
    category: 'Analytics',
    defaultWidth: 6,
    defaultHeight: 5,
    description: 'Shows how full each storage is.'
  },
  {
    type: WidgetType.PROXMOX_TASKS,
    integrationType: IntegrationType.PROXMOX,
    name: 'Recent Tasks',
    category: 'Analytics',
    defaultWidth: 8,
    defaultHeight: 5,
    description: 'Lists recent backups, migrations and other tasks with their result.'
  },
  {
    type: WidgetType.PROXMOX_NODE_DETAILS,
    integrationType: IntegrationType.PROXMOX,
    name: 'Node Details',
    category: 'System',
    defaultWidth: 10,
    defaultHeight: 3,
    description: 'Shows Proxmox version, kernel, load average and swap for each node.'
  },
  {
    type: WidgetType.PROXMOX_NODE_STATS,
    integrationType: IntegrationType.PROXMOX,
    name: 'Node Statistics',
    category: 'Node',
    defaultWidth: 12,
    defaultHeight: 5,
    target: 'node',
    hasHistory: true,
    description: 'Detailed live data and history for a chosen node.'
  },
  {
    type: WidgetType.PROXMOX_NODE_DISKS,
    integrationType: IntegrationType.PROXMOX,
    name: 'Node Disks',
    category: 'Node',
    defaultWidth: 8,
    defaultHeight: 4,
    target: 'node',
    multiTarget: true,
    description: 'Physical disks of a chosen node with health and remaining life.'
  },
  {
    type: WidgetType.PROXMOX_NODE_SERVICES,
    integrationType: IntegrationType.PROXMOX,
    name: 'Node Services',
    category: 'Node',
    defaultWidth: 8,
    defaultHeight: 6,
    target: 'node',
    multiTarget: true,
    description: 'System services of a chosen node, problems first.'
  },
  {
    type: WidgetType.PROXMOX_NODE_NETWORK,
    integrationType: IntegrationType.PROXMOX,
    name: 'Node Network',
    category: 'Node',
    defaultWidth: 8,
    defaultHeight: 4,
    target: 'node',
    multiTarget: true,
    description: 'Network interfaces and addresses of a chosen node.'
  },
  {
    type: WidgetType.PROXMOX_GUEST_STATS,
    integrationType: IntegrationType.PROXMOX,
    name: 'Guest Statistics',
    category: 'Guest',
    defaultWidth: 12,
    defaultHeight: 5,
    target: 'guest',
    hasHistory: true,
    description: 'Detailed live data and history for a chosen VM or container.'
  },
  {
    type: WidgetType.PROXMOX_GUEST_CONFIG,
    integrationType: IntegrationType.PROXMOX,
    name: 'Guest Configuration',
    category: 'Guest',
    defaultWidth: 6,
    defaultHeight: 6,
    target: 'guest',
    description: 'CPU, memory, disks and network of a chosen VM or container.'
  },
  {
    type: WidgetType.PROXMOX_GUEST_SNAPSHOTS,
    integrationType: IntegrationType.PROXMOX,
    name: 'Guest Snapshots',
    category: 'Guest',
    defaultWidth: 6,
    defaultHeight: 4,
    target: 'guest',
    description: 'Snapshots of a chosen VM or container.'
  },
  {
    type: WidgetType.PROXMOX_TOP_GUESTS,
    integrationType: IntegrationType.PROXMOX,
    name: 'Top Guests',
    category: 'Analytics',
    defaultWidth: 8,
    defaultHeight: 5,
    description: 'Running VMs and containers ranked by CPU use.'
  },
  {
    type: WidgetType.PROXMOX_UPDATES,
    integrationType: IntegrationType.PROXMOX,
    name: 'Pending Updates',
    category: 'System',
    defaultWidth: 6,
    defaultHeight: 3,
    description: 'Packages waiting to be installed on each node.'
  },
  {
    type: WidgetType.PROXMOX_BACKUPS,
    integrationType: IntegrationType.PROXMOX,
    name: 'Backup Coverage',
    category: 'System',
    defaultWidth: 8,
    defaultHeight: 5,
    description: 'Backup jobs and guests that no job covers.'
  },
  {
    type: WidgetType.PROXMOX_ZFS,
    integrationType: IntegrationType.PROXMOX,
    name: 'ZFS Pools',
    category: 'System',
    defaultWidth: 8,
    defaultHeight: 3,
    description: 'Health, capacity and fragmentation of ZFS pools.'
  },
  {
    type: WidgetType.PROXMOX_HA,
    integrationType: IntegrationType.PROXMOX,
    name: 'High Availability',
    category: 'System',
    defaultWidth: 6,
    defaultHeight: 3,
    description: 'Quorum and high availability manager status.'
  },
  {
    type: WidgetType.PROXMOX_CLUSTER_LOG,
    integrationType: IntegrationType.PROXMOX,
    name: 'Cluster Log',
    category: 'System',
    defaultWidth: 10,
    defaultHeight: 6,
    description: 'Latest entries from the cluster log.'
  },
  {
    type: WidgetType.TRUENAS_SYSTEM,
    integrationType: IntegrationType.TRUENAS,
    name: 'System',
    category: 'System',
    defaultWidth: 8,
    defaultHeight: 4,
    description: 'Host, version, hardware and uptime.'
  },
  {
    type: WidgetType.TRUENAS_LIVE,
    integrationType: IntegrationType.TRUENAS,
    name: 'Live Performance',
    category: 'System',
    defaultWidth: 12,
    defaultHeight: 3,
    description: 'CPU, memory, disk and network right now.'
  },
  {
    type: WidgetType.TRUENAS_HISTORY,
    integrationType: IntegrationType.TRUENAS,
    name: 'Performance History',
    category: 'System',
    defaultWidth: 12,
    defaultHeight: 4,
    hasHistory: true,
    description: 'CPU, memory, network and temperature over time.'
  },
  {
    type: WidgetType.TRUENAS_UPDATES,
    integrationType: IntegrationType.TRUENAS,
    name: 'Software Update',
    category: 'System',
    defaultWidth: 6,
    defaultHeight: 3,
    description: 'Whether a new TrueNAS version is available.'
  },
  {
    type: WidgetType.TRUENAS_ALERTS,
    integrationType: IntegrationType.TRUENAS,
    name: 'Alerts',
    category: 'System',
    defaultWidth: 8,
    defaultHeight: 4,
    description: 'Active alerts, most severe first.'
  },
  {
    type: WidgetType.TRUENAS_JOBS,
    integrationType: IntegrationType.TRUENAS,
    name: 'Recent Jobs',
    category: 'System',
    defaultWidth: 8,
    defaultHeight: 5,
    description: 'Latest background jobs and their results.'
  },
  {
    type: WidgetType.TRUENAS_SERVICES,
    integrationType: IntegrationType.TRUENAS,
    name: 'Services',
    category: 'System',
    defaultWidth: 6,
    defaultHeight: 6,
    description: 'System services and whether they run.'
  },
  {
    type: WidgetType.TRUENAS_BOOT_ENVIRONMENTS,
    integrationType: IntegrationType.TRUENAS,
    name: 'Boot Environments',
    category: 'System',
    defaultWidth: 6,
    defaultHeight: 3,
    description: 'Installed system versions you can boot.'
  },
  {
    type: WidgetType.TRUENAS_NETWORK,
    integrationType: IntegrationType.TRUENAS,
    name: 'Network',
    category: 'System',
    defaultWidth: 8,
    defaultHeight: 3,
    description: 'Interfaces, addresses and current traffic.'
  },
  {
    type: WidgetType.TRUENAS_POOLS,
    integrationType: IntegrationType.TRUENAS,
    name: 'Storage Pools',
    category: 'Storage',
    defaultWidth: 8,
    defaultHeight: 4,
    description: 'Health, capacity, errors and last scrub of every pool.'
  },
  {
    type: WidgetType.TRUENAS_POOL_DETAILS,
    integrationType: IntegrationType.TRUENAS,
    name: 'Pool Details',
    category: 'Storage',
    defaultWidth: 8,
    defaultHeight: 5,
    target: 'pool',
    description: 'Layout and per-disk errors of a chosen pool.'
  },
  {
    type: WidgetType.TRUENAS_DATASETS,
    integrationType: IntegrationType.TRUENAS,
    name: 'Datasets',
    category: 'Storage',
    defaultWidth: 8,
    defaultHeight: 5,
    description: 'Space used, compression and encryption of datasets.'
  },
  {
    type: WidgetType.TRUENAS_DISKS,
    integrationType: IntegrationType.TRUENAS,
    name: 'Disks',
    category: 'Storage',
    defaultWidth: 8,
    defaultHeight: 4,
    description: 'Installed disks, their pools and temperatures.'
  },
  {
    type: WidgetType.TRUENAS_DISK_HEALTH,
    integrationType: IntegrationType.TRUENAS,
    name: 'Disk Health',
    category: 'Storage',
    defaultWidth: 8,
    defaultHeight: 4,
    description: 'Pool status, errors and temperature of each disk, problems first.'
  },
  {
    type: WidgetType.TRUENAS_DATA_PROTECTION,
    integrationType: IntegrationType.TRUENAS,
    name: 'Data Protection',
    category: 'Storage',
    defaultWidth: 8,
    defaultHeight: 5,
    description: 'Snapshot, replication, cloud sync and scrub tasks.'
  },
  {
    type: WidgetType.TRUENAS_SHARES,
    integrationType: IntegrationType.TRUENAS,
    name: 'Shares',
    category: 'Services',
    defaultWidth: 6,
    defaultHeight: 4,
    description: 'SMB and NFS shares.'
  },
  {
    type: WidgetType.TRUENAS_APPS,
    integrationType: IntegrationType.TRUENAS,
    name: 'Apps',
    category: 'Services',
    defaultWidth: 8,
    defaultHeight: 5,
    description: 'Installed apps, their state and available updates.'
  },
  {
    type: WidgetType.TRUENAS_GUESTS,
    integrationType: IntegrationType.TRUENAS,
    name: 'VMs and Containers',
    category: 'Services',
    defaultWidth: 8,
    defaultHeight: 4,
    description: 'Virtual machines and containers.'
  },
  {
    type: WidgetType.NEXTCLOUD_OVERVIEW,
    integrationType: IntegrationType.NEXTCLOUD,
    name: 'Overview',
    category: 'Status',
    defaultWidth: 8,
    defaultHeight: 4,
    dataView: 'overview',
    description: 'Version, users, files, shares and free space.'
  },
  {
    type: WidgetType.NEXTCLOUD_SYSTEM,
    integrationType: IntegrationType.NEXTCLOUD,
    name: 'Server',
    category: 'Status',
    defaultWidth: 8,
    defaultHeight: 4,
    dataView: 'system',
    description: 'Load, memory, PHP, database and web server.'
  },
  {
    type: WidgetType.NEXTCLOUD_ACTIVITY,
    integrationType: IntegrationType.NEXTCLOUD,
    name: 'Active Users',
    category: 'Status',
    defaultWidth: 6,
    defaultHeight: 4,
    dataView: 'activity',
    description: 'How many people used Nextcloud recently.'
  },
  {
    type: WidgetType.NEXTCLOUD_STORAGE,
    integrationType: IntegrationType.NEXTCLOUD,
    name: 'Storage',
    category: 'Data',
    defaultWidth: 8,
    defaultHeight: 4,
    dataView: 'storage',
    description: 'Free space, files and storages.'
  },
  {
    type: WidgetType.NEXTCLOUD_SHARES,
    integrationType: IntegrationType.NEXTCLOUD,
    name: 'Shares',
    category: 'Data',
    defaultWidth: 6,
    defaultHeight: 4,
    dataView: 'shares',
    description: 'Shares by type, including links without a password.'
  },
  {
    type: WidgetType.NEXTCLOUD_ACCOUNTS,
    integrationType: IntegrationType.NEXTCLOUD,
    name: 'Accounts',
    category: 'Data',
    defaultWidth: 8,
    defaultHeight: 4,
    dataView: 'accounts',
    description: 'Accounts by space used, with their quotas.'
  },
  {
    type: WidgetType.NEXTCLOUD_UPDATES,
    integrationType: IntegrationType.NEXTCLOUD,
    name: 'Updates',
    category: 'System',
    defaultWidth: 6,
    defaultHeight: 3,
    dataView: 'updates',
    description: 'Updates for Nextcloud and its apps.'
  },
  {
    type: WidgetType.NEXTCLOUD_NOTIFICATIONS,
    integrationType: IntegrationType.NEXTCLOUD,
    name: 'Notifications',
    category: 'System',
    defaultWidth: 8,
    defaultHeight: 4,
    dataView: 'notifications',
    description: 'Notifications of the connected account.'
  },
  {
    type: WidgetType.IMMICH_OVERVIEW,
    integrationType: IntegrationType.IMMICH,
    name: 'Overview',
    category: 'Status',
    defaultWidth: 8,
    defaultHeight: 4,
    dataView: 'overview',
    description: 'Photos, videos, library size, users and version.'
  },
  {
    type: WidgetType.IMMICH_STORAGE,
    integrationType: IntegrationType.IMMICH,
    name: 'Storage',
    category: 'Status',
    defaultWidth: 8,
    defaultHeight: 4,
    dataView: 'storage',
    description: 'Disk use and the space taken by photos and videos.'
  },
  {
    type: WidgetType.IMMICH_VERSION,
    integrationType: IntegrationType.IMMICH,
    name: 'Version',
    category: 'Status',
    defaultWidth: 6,
    defaultHeight: 3,
    dataView: 'version',
    description: 'Whether a new Immich release is available.'
  },
  {
    type: WidgetType.IMMICH_QUEUES,
    integrationType: IntegrationType.IMMICH,
    name: 'Job Queues',
    category: 'Status',
    defaultWidth: 8,
    defaultHeight: 6,
    dataView: 'queues',
    description: 'Background jobs, busy and failing queues first.'
  },
  {
    type: WidgetType.IMMICH_FEATURES,
    integrationType: IntegrationType.IMMICH,
    name: 'Features',
    category: 'Status',
    defaultWidth: 6,
    defaultHeight: 5,
    dataView: 'features',
    description: 'Which server features are turned on.'
  },
  {
    type: WidgetType.IMMICH_USERS,
    integrationType: IntegrationType.IMMICH,
    name: 'Users',
    category: 'Library',
    defaultWidth: 8,
    defaultHeight: 4,
    dataView: 'users',
    description: 'Space used by each person, with quotas.'
  },
  {
    type: WidgetType.IMMICH_ALBUMS,
    integrationType: IntegrationType.IMMICH,
    name: 'Albums',
    category: 'Library',
    defaultWidth: 8,
    defaultHeight: 4,
    dataView: 'albums',
    description: 'Albums of the connected account, largest first.'
  },
  {
    type: WidgetType.IMMICH_LIBRARIES,
    integrationType: IntegrationType.IMMICH,
    name: 'External Libraries',
    category: 'Library',
    defaultWidth: 8,
    defaultHeight: 3,
    dataView: 'libraries',
    description: 'External libraries and when they were last scanned.'
  },
  {
    type: WidgetType.SYNCTHING_OVERVIEW,
    integrationType: IntegrationType.SYNCTHING,
    name: 'Overview',
    category: 'Status',
    defaultWidth: 8,
    defaultHeight: 4,
    dataView: 'overview',
    description: 'Connected devices, folders, traffic and uptime.'
  },
  {
    type: WidgetType.SYNCTHING_FOLDERS,
    integrationType: IntegrationType.SYNCTHING,
    name: 'Folders',
    category: 'Status',
    defaultWidth: 8,
    defaultHeight: 4,
    dataView: 'folders',
    description: 'State of each folder and what is left to sync.'
  },
  {
    type: WidgetType.SYNCTHING_DEVICES,
    integrationType: IntegrationType.SYNCTHING,
    name: 'Devices',
    category: 'Status',
    defaultWidth: 8,
    defaultHeight: 4,
    dataView: 'devices',
    description: 'Other devices, online first, with their traffic.'
  },
  {
    type: WidgetType.SYNCTHING_NETWORK,
    integrationType: IntegrationType.SYNCTHING,
    name: 'Listeners and Discovery',
    category: 'System',
    defaultWidth: 8,
    defaultHeight: 5,
    dataView: 'network',
    description: 'Listening addresses and discovery servers, failing first.'
  },
  {
    type: WidgetType.SYNCTHING_ERRORS,
    integrationType: IntegrationType.SYNCTHING,
    name: 'Errors',
    category: 'System',
    defaultWidth: 8,
    defaultHeight: 3,
    dataView: 'errors',
    description: 'Errors reported by Syncthing.'
  },
  {
    type: WidgetType.SYNCTHING_UPDATE,
    integrationType: IntegrationType.SYNCTHING,
    name: 'Version',
    category: 'System',
    defaultWidth: 6,
    defaultHeight: 3,
    dataView: 'update',
    description: 'Whether a new Syncthing version is available.'
  },
  {
    type: WidgetType.NPM_OVERVIEW,
    integrationType: IntegrationType.NGINX_PROXY_MANAGER,
    name: 'Overview',
    category: 'Status',
    defaultWidth: 8,
    defaultHeight: 4,
    dataView: 'overview',
    description: 'Number of hosts, streams and certificates, and the version.'
  },
  {
    type: WidgetType.NPM_PROXY_HOSTS,
    integrationType: IntegrationType.NGINX_PROXY_MANAGER,
    name: 'Proxy Hosts',
    category: 'Hosts',
    defaultWidth: 10,
    defaultHeight: 5,
    dataView: 'proxy-hosts',
    description: 'Proxy hosts, where they forward to, and their HTTPS state.'
  },
  {
    type: WidgetType.NPM_REDIRECTS,
    integrationType: IntegrationType.NGINX_PROXY_MANAGER,
    name: 'Redirects',
    category: 'Hosts',
    defaultWidth: 8,
    defaultHeight: 3,
    dataView: 'redirects',
    description: 'Redirection hosts and their targets.'
  },
  {
    type: WidgetType.NPM_STREAMS,
    integrationType: IntegrationType.NGINX_PROXY_MANAGER,
    name: 'Streams',
    category: 'Hosts',
    defaultWidth: 8,
    defaultHeight: 3,
    dataView: 'streams',
    description: 'TCP and UDP streams.'
  },
  {
    type: WidgetType.NPM_DEAD_HOSTS,
    integrationType: IntegrationType.NGINX_PROXY_MANAGER,
    name: '404 Hosts',
    category: 'Hosts',
    defaultWidth: 6,
    defaultHeight: 3,
    dataView: 'dead-hosts',
    description: 'Hosts that answer with a 404 page.'
  },
  {
    type: WidgetType.NPM_CERTIFICATES,
    integrationType: IntegrationType.NGINX_PROXY_MANAGER,
    name: 'Certificates',
    category: 'Security',
    defaultWidth: 8,
    defaultHeight: 4,
    dataView: 'certificates',
    description: 'TLS certificates, the ones expiring first on top.'
  },
  {
    type: WidgetType.NPM_ACCESS_LISTS,
    integrationType: IntegrationType.NGINX_PROXY_MANAGER,
    name: 'Access Lists',
    category: 'Security',
    defaultWidth: 8,
    defaultHeight: 3,
    dataView: 'access-lists',
    description: 'Access lists and how many hosts use them.'
  },
  {
    type: WidgetType.NPM_AUDIT_LOG,
    integrationType: IntegrationType.NGINX_PROXY_MANAGER,
    name: 'Audit Log',
    category: 'Security',
    defaultWidth: 8,
    defaultHeight: 5,
    dataView: 'audit-log',
    description: 'Recent changes made in Nginx Proxy Manager.'
  },
  {
    type: WidgetType.PULSE_OVERVIEW,
    integrationType: IntegrationType.PULSE,
    name: 'Overview',
    category: 'Status',
    defaultWidth: 10,
    defaultHeight: 4,
    dataView: 'overview',
    description: 'Health of everything Pulse monitors, and active alerts.'
  },
  {
    type: WidgetType.PULSE_ATTENTION,
    integrationType: IntegrationType.PULSE,
    name: 'Needs Attention',
    category: 'Status',
    defaultWidth: 8,
    defaultHeight: 4,
    dataView: 'attention',
    description: 'Resources with a problem and the main reason.'
  },
  {
    type: WidgetType.PULSE_UPDATES,
    integrationType: IntegrationType.PULSE,
    name: 'Updates',
    category: 'Status',
    defaultWidth: 6,
    defaultHeight: 3,
    dataView: 'updates',
    description: 'Whether a new Pulse version is available.'
  },
  {
    type: WidgetType.PULSE_RESOURCES,
    integrationType: IntegrationType.PULSE,
    name: 'Resources',
    category: 'Monitoring',
    defaultWidth: 10,
    defaultHeight: 5,
    dataView: 'resources',
    description: 'All monitored resources, problems first.'
  },
  {
    type: WidgetType.PULSE_TOP_USAGE,
    integrationType: IntegrationType.PULSE,
    name: 'Top Usage',
    category: 'Monitoring',
    defaultWidth: 8,
    defaultHeight: 5,
    dataView: 'top-usage',
    description: 'Resources ranked by CPU use.'
  },
  {
    type: WidgetType.PULSE_STORAGE,
    integrationType: IntegrationType.PULSE,
    name: 'Storage',
    category: 'Monitoring',
    defaultWidth: 8,
    defaultHeight: 4,
    dataView: 'storage',
    description: 'Storage resources, the fullest first.'
  },
  {
    type: WidgetType.PULSE_ALERTS,
    integrationType: IntegrationType.PULSE,
    name: 'Active Alerts',
    category: 'Alerts',
    defaultWidth: 8,
    defaultHeight: 4,
    dataView: 'alerts',
    description: 'Alerts firing right now.'
  },
  {
    type: WidgetType.PULSE_ALERT_HISTORY,
    integrationType: IntegrationType.PULSE,
    name: 'Alert History',
    category: 'Alerts',
    defaultWidth: 8,
    defaultHeight: 5,
    dataView: 'alert-history',
    description: 'Alerts that fired recently.'
  },
  {
    type: WidgetType.GLANCES_OVERVIEW,
    integrationType: IntegrationType.GLANCES,
    name: 'Overview',
    category: 'System',
    defaultWidth: 10,
    defaultHeight: 3,
    dataView: 'overview',
    description: 'CPU, memory, load and uptime of the host.'
  },
  {
    type: WidgetType.GLANCES_FILESYSTEMS,
    integrationType: IntegrationType.GLANCES,
    name: 'File Systems',
    category: 'System',
    defaultWidth: 8,
    defaultHeight: 4,
    dataView: 'filesystems',
    description: 'Mounted file systems, the fullest first.'
  },
  {
    type: WidgetType.GLANCES_NETWORK,
    integrationType: IntegrationType.GLANCES,
    name: 'Network',
    category: 'System',
    defaultWidth: 6,
    defaultHeight: 3,
    dataView: 'network',
    description: 'Current traffic on each network interface.'
  },
  {
    type: WidgetType.GLANCES_CONTAINERS,
    integrationType: IntegrationType.GLANCES,
    name: 'Containers',
    category: 'Workloads',
    defaultWidth: 8,
    defaultHeight: 5,
    dataView: 'containers',
    description: 'Containers on the host and their usage.'
  },
  {
    type: WidgetType.GLANCES_PROCESSES,
    integrationType: IntegrationType.GLANCES,
    name: 'Top Processes',
    category: 'Workloads',
    defaultWidth: 8,
    defaultHeight: 5,
    dataView: 'processes',
    description: 'Processes using the most CPU.'
  },
  {
    type: WidgetType.GLANCES_SENSORS,
    integrationType: IntegrationType.GLANCES,
    name: 'Sensors',
    category: 'System',
    defaultWidth: 6,
    defaultHeight: 4,
    dataView: 'sensors',
    description: 'Temperature and fan readings.'
  },
  {
    type: WidgetType.TRAEFIK_OVERVIEW,
    integrationType: IntegrationType.TRAEFIK,
    name: 'Overview',
    category: 'Status',
    defaultWidth: 10,
    defaultHeight: 3,
    dataView: 'overview',
    description: 'Routers, services, warnings and errors.'
  },
  {
    type: WidgetType.TRAEFIK_PROBLEMS,
    integrationType: IntegrationType.TRAEFIK,
    name: 'Problems',
    category: 'Status',
    defaultWidth: 8,
    defaultHeight: 4,
    dataView: 'problems',
    description: 'Broken routers and services with servers down.'
  },
  {
    type: WidgetType.TRAEFIK_HTTP_ROUTERS,
    integrationType: IntegrationType.TRAEFIK,
    name: 'HTTP Routers',
    category: 'Routing',
    defaultWidth: 8,
    defaultHeight: 5,
    dataView: 'http-routers',
    description: 'HTTP routers and their status.'
  },
  {
    type: WidgetType.TRAEFIK_TCP_UDP_ROUTERS,
    integrationType: IntegrationType.TRAEFIK,
    name: 'TCP and UDP Routers',
    category: 'Routing',
    defaultWidth: 8,
    defaultHeight: 4,
    dataView: 'tcp-udp-routers',
    description: 'TCP and UDP routers and their status.'
  },
  {
    type: WidgetType.TRAEFIK_SERVICES,
    integrationType: IntegrationType.TRAEFIK,
    name: 'Services',
    category: 'Routing',
    defaultWidth: 8,
    defaultHeight: 5,
    dataView: 'services',
    description: 'HTTP services and how many servers are up.'
  },
  {
    type: WidgetType.TRAEFIK_ENTRYPOINTS,
    integrationType: IntegrationType.TRAEFIK,
    name: 'Entry Points',
    category: 'Routing',
    defaultWidth: 6,
    defaultHeight: 3,
    dataView: 'entrypoints',
    description: 'Addresses Traefik listens on.'
  },
  {
    type: WidgetType.PROMETHEUS_OVERVIEW,
    integrationType: IntegrationType.PROMETHEUS,
    name: 'Overview',
    category: 'Status',
    defaultWidth: 10,
    defaultHeight: 3,
    dataView: 'overview',
    description: 'Targets, alerts, stored series and retention.'
  },
  {
    type: WidgetType.PROMETHEUS_DOWN_TARGETS,
    integrationType: IntegrationType.PROMETHEUS,
    name: 'Targets Down',
    category: 'Status',
    defaultWidth: 8,
    defaultHeight: 3,
    dataView: 'down-targets',
    description: 'Scrape targets that are not responding.'
  },
  {
    type: WidgetType.PROMETHEUS_ALERTS,
    integrationType: IntegrationType.PROMETHEUS,
    name: 'Alerts',
    category: 'Status',
    defaultWidth: 8,
    defaultHeight: 4,
    dataView: 'alerts',
    description: 'Alerts that are firing or about to fire.'
  },
  {
    type: WidgetType.PROMETHEUS_TARGETS,
    integrationType: IntegrationType.PROMETHEUS,
    name: 'Targets',
    category: 'Monitoring',
    defaultWidth: 8,
    defaultHeight: 5,
    dataView: 'targets',
    description: 'All scrape targets, the ones down first.'
  },
  {
    type: WidgetType.PROMETHEUS_RULES,
    integrationType: IntegrationType.PROMETHEUS,
    name: 'Rules',
    category: 'Monitoring',
    defaultWidth: 8,
    defaultHeight: 5,
    dataView: 'rules',
    description: 'Alerting and recording rules and their state.'
  },
  {
    type: WidgetType.PROMETHEUS_TOP_METRICS,
    integrationType: IntegrationType.PROMETHEUS,
    name: 'Top Metrics',
    category: 'Monitoring',
    defaultWidth: 8,
    defaultHeight: 5,
    dataView: 'top-metrics',
    description: 'Metrics that store the most series.'
  },
  {
    type: WidgetType.GITEA_OVERVIEW,
    integrationType: IntegrationType.GITEA,
    name: 'Overview',
    category: 'Status',
    defaultWidth: 10,
    defaultHeight: 3,
    dataView: 'overview',
    description: 'Repositories, open work and unread notifications.'
  },
  {
    type: WidgetType.GITEA_REPOSITORIES,
    integrationType: IntegrationType.GITEA,
    name: 'Repositories',
    category: 'Code',
    defaultWidth: 8,
    defaultHeight: 5,
    dataView: 'repositories',
    description: 'Repositories, the most recently updated first.'
  },
  {
    type: WidgetType.GITEA_ISSUES,
    integrationType: IntegrationType.GITEA,
    name: 'Open Issues',
    category: 'Work',
    defaultWidth: 8,
    defaultHeight: 5,
    dataView: 'issues',
    description: 'Open issues across repositories.'
  },
  {
    type: WidgetType.GITEA_PULL_REQUESTS,
    integrationType: IntegrationType.GITEA,
    name: 'Open Pull Requests',
    category: 'Work',
    defaultWidth: 8,
    defaultHeight: 5,
    dataView: 'pull-requests',
    description: 'Open pull requests across repositories.'
  },
  {
    type: WidgetType.GITEA_NOTIFICATIONS,
    integrationType: IntegrationType.GITEA,
    name: 'Notifications',
    category: 'Work',
    defaultWidth: 8,
    defaultHeight: 4,
    dataView: 'notifications',
    description: 'Unread notifications of the account.'
  },
  {
    type: WidgetType.SONARR_OVERVIEW,
    integrationType: IntegrationType.SONARR,
    name: 'Overview',
    category: 'Status',
    defaultWidth: 10,
    defaultHeight: 3,
    dataView: 'overview',
    description: 'Series, missing items, queue and health.'
  },
  {
    type: WidgetType.SONARR_HEALTH,
    integrationType: IntegrationType.SONARR,
    name: 'Health',
    category: 'Status',
    defaultWidth: 8,
    defaultHeight: 4,
    dataView: 'health',
    description: 'Problems reported by the application.'
  },
  {
    type: WidgetType.SONARR_DISKS,
    integrationType: IntegrationType.SONARR,
    name: 'Disk Space',
    category: 'Status',
    defaultWidth: 6,
    defaultHeight: 3,
    dataView: 'disks',
    description: 'Space on the disks in use.'
  },
  {
    type: WidgetType.SONARR_LIBRARY,
    integrationType: IntegrationType.SONARR,
    name: 'Library',
    category: 'Library',
    defaultWidth: 8,
    defaultHeight: 5,
    dataView: 'library',
    description: 'Series and how complete they are.'
  },
  {
    type: WidgetType.SONARR_UPCOMING,
    integrationType: IntegrationType.SONARR,
    name: 'Upcoming',
    category: 'Library',
    defaultWidth: 8,
    defaultHeight: 5,
    dataView: 'upcoming',
    description: 'Releases in the next 30 days.'
  },
  {
    type: WidgetType.SONARR_MISSING,
    integrationType: IntegrationType.SONARR,
    name: 'Missing',
    category: 'Library',
    defaultWidth: 8,
    defaultHeight: 5,
    dataView: 'missing',
    description: 'Monitored items without a file.'
  },
  {
    type: WidgetType.SONARR_QUEUE,
    integrationType: IntegrationType.SONARR,
    name: 'Download Queue',
    category: 'Downloads',
    defaultWidth: 8,
    defaultHeight: 4,
    dataView: 'queue',
    description: 'Current downloads and their progress.'
  },
  {
    type: WidgetType.RADARR_OVERVIEW,
    integrationType: IntegrationType.RADARR,
    name: 'Overview',
    category: 'Status',
    defaultWidth: 10,
    defaultHeight: 3,
    dataView: 'overview',
    description: 'Movies, missing items, queue and health.'
  },
  {
    type: WidgetType.RADARR_HEALTH,
    integrationType: IntegrationType.RADARR,
    name: 'Health',
    category: 'Status',
    defaultWidth: 8,
    defaultHeight: 4,
    dataView: 'health',
    description: 'Problems reported by the application.'
  },
  {
    type: WidgetType.RADARR_DISKS,
    integrationType: IntegrationType.RADARR,
    name: 'Disk Space',
    category: 'Status',
    defaultWidth: 6,
    defaultHeight: 3,
    dataView: 'disks',
    description: 'Space on the disks in use.'
  },
  {
    type: WidgetType.RADARR_LIBRARY,
    integrationType: IntegrationType.RADARR,
    name: 'Library',
    category: 'Library',
    defaultWidth: 8,
    defaultHeight: 5,
    dataView: 'library',
    description: 'Movies and how complete they are.'
  },
  {
    type: WidgetType.RADARR_UPCOMING,
    integrationType: IntegrationType.RADARR,
    name: 'Upcoming',
    category: 'Library',
    defaultWidth: 8,
    defaultHeight: 5,
    dataView: 'upcoming',
    description: 'Releases in the next 30 days.'
  },
  {
    type: WidgetType.RADARR_MISSING,
    integrationType: IntegrationType.RADARR,
    name: 'Missing',
    category: 'Library',
    defaultWidth: 8,
    defaultHeight: 5,
    dataView: 'missing',
    description: 'Monitored items without a file.'
  },
  {
    type: WidgetType.RADARR_QUEUE,
    integrationType: IntegrationType.RADARR,
    name: 'Download Queue',
    category: 'Downloads',
    defaultWidth: 8,
    defaultHeight: 4,
    dataView: 'queue',
    description: 'Current downloads and their progress.'
  },
  {
    type: WidgetType.QBITTORRENT_OVERVIEW,
    integrationType: IntegrationType.QBITTORRENT,
    name: 'Overview',
    category: 'Status',
    defaultWidth: 10,
    defaultHeight: 3,
    dataView: 'overview',
    description: 'Transfer speed, torrent counts and free space.'
  },
  {
    type: WidgetType.QBITTORRENT_PROBLEMS,
    integrationType: IntegrationType.QBITTORRENT,
    name: 'Problems',
    category: 'Status',
    defaultWidth: 8,
    defaultHeight: 3,
    dataView: 'problems',
    description: 'Torrents with errors or missing files.'
  },
  {
    type: WidgetType.QBITTORRENT_ACTIVE,
    integrationType: IntegrationType.QBITTORRENT,
    name: 'Active Transfers',
    category: 'Torrents',
    defaultWidth: 8,
    defaultHeight: 4,
    dataView: 'active',
    description: 'Torrents that are transferring right now.'
  },
  {
    type: WidgetType.QBITTORRENT_TORRENTS,
    integrationType: IntegrationType.QBITTORRENT,
    name: 'Torrents',
    category: 'Torrents',
    defaultWidth: 8,
    defaultHeight: 5,
    dataView: 'torrents',
    description: 'All torrents, the newest first.'
  },
  {
    type: WidgetType.QBITTORRENT_CATEGORIES,
    integrationType: IntegrationType.QBITTORRENT,
    name: 'Categories',
    category: 'Torrents',
    defaultWidth: 6,
    defaultHeight: 4,
    dataView: 'categories',
    description: 'Torrents and space per category.'
  },
  {
    type: WidgetType.PIHOLE_OVERVIEW,
    integrationType: IntegrationType.PIHOLE,
    name: 'Overview',
    category: 'Status',
    defaultWidth: 10,
    defaultHeight: 3,
    dataView: 'overview',
    description: 'Queries, blocked share, clients and blocking state.'
  },
  {
    type: WidgetType.PIHOLE_BLOCKING,
    integrationType: IntegrationType.PIHOLE,
    name: 'Blocking Control',
    category: 'Status',
    defaultWidth: 6,
    defaultHeight: 3,
    dataView: 'blocking',
    description: 'Shows whether blocking is on, and turns it off for a while or back on.'
  },
  {
    type: WidgetType.PIHOLE_UPDATES,
    integrationType: IntegrationType.PIHOLE,
    name: 'Updates',
    category: 'Status',
    defaultWidth: 6,
    defaultHeight: 3,
    dataView: 'updates',
    description: 'Installed components and available updates.'
  },
  {
    type: WidgetType.PIHOLE_MESSAGES,
    integrationType: IntegrationType.PIHOLE,
    name: 'Diagnostics',
    category: 'Status',
    defaultWidth: 8,
    defaultHeight: 3,
    dataView: 'messages',
    description: 'Problems reported by Pi-hole.'
  },
  {
    type: WidgetType.PIHOLE_TOP_DOMAINS,
    integrationType: IntegrationType.PIHOLE,
    name: 'Top Domains',
    category: 'Traffic',
    defaultWidth: 8,
    defaultHeight: 5,
    dataView: 'top-domains',
    description: 'Most requested domains.'
  },
  {
    type: WidgetType.PIHOLE_TOP_BLOCKED,
    integrationType: IntegrationType.PIHOLE,
    name: 'Top Blocked',
    category: 'Traffic',
    defaultWidth: 8,
    defaultHeight: 5,
    dataView: 'top-blocked',
    description: 'Most frequently blocked domains.'
  },
  {
    type: WidgetType.PIHOLE_TOP_CLIENTS,
    integrationType: IntegrationType.PIHOLE,
    name: 'Top Clients',
    category: 'Traffic',
    defaultWidth: 8,
    defaultHeight: 5,
    dataView: 'top-clients',
    description: 'Devices sending the most queries.'
  },
  {
    type: WidgetType.PIHOLE_UPSTREAMS,
    integrationType: IntegrationType.PIHOLE,
    name: 'Upstream Servers',
    category: 'Traffic',
    defaultWidth: 8,
    defaultHeight: 4,
    dataView: 'upstreams',
    description: 'DNS servers in use and their response time.'
  },
  {
    type: WidgetType.JELLYFIN_OVERVIEW,
    integrationType: IntegrationType.JELLYFIN,
    name: 'Overview',
    category: 'Status',
    defaultWidth: 10,
    defaultHeight: 3,
    dataView: 'overview',
    description: 'Library counts, playback and server state.'
  },
  {
    type: WidgetType.JELLYFIN_NOW_PLAYING,
    integrationType: IntegrationType.JELLYFIN,
    name: 'Now Playing',
    category: 'Status',
    defaultWidth: 8,
    defaultHeight: 3,
    dataView: 'now-playing',
    description: 'What people are watching or listening to.'
  },
  {
    type: WidgetType.JELLYFIN_LIBRARIES,
    integrationType: IntegrationType.JELLYFIN,
    name: 'Libraries',
    category: 'Library',
    defaultWidth: 6,
    defaultHeight: 3,
    dataView: 'libraries',
    description: 'Media libraries and their folders.'
  },
  {
    type: WidgetType.JELLYFIN_RECENTLY_ADDED,
    integrationType: IntegrationType.JELLYFIN,
    name: 'Recently Added',
    category: 'Library',
    defaultWidth: 8,
    defaultHeight: 5,
    dataView: 'recently-added',
    description: 'The newest movies, episodes and songs.'
  },
  {
    type: WidgetType.JELLYFIN_ACTIVITY,
    integrationType: IntegrationType.JELLYFIN,
    name: 'Activity',
    category: 'Server',
    defaultWidth: 8,
    defaultHeight: 5,
    dataView: 'activity',
    description: 'Sign-ins, playback and server events.'
  },
  {
    type: WidgetType.JELLYFIN_TASKS,
    integrationType: IntegrationType.JELLYFIN,
    name: 'Scheduled Tasks',
    category: 'Server',
    defaultWidth: 8,
    defaultHeight: 5,
    dataView: 'tasks',
    description: 'Background tasks, running and failed first.'
  },
  {
    type: WidgetType.PORTAINER_OVERVIEW,
    integrationType: IntegrationType.PORTAINER,
    name: 'Overview',
    category: 'Status',
    defaultWidth: 10,
    defaultHeight: 3,
    dataView: 'overview',
    description: 'Environments, containers, stacks and images.'
  },
  {
    type: WidgetType.PORTAINER_STOPPED_CONTAINERS,
    integrationType: IntegrationType.PORTAINER,
    name: 'Stopped or Unhealthy',
    category: 'Status',
    defaultWidth: 8,
    defaultHeight: 3,
    dataView: 'stopped-containers',
    description: 'Containers that are not running or are failing.'
  },
  {
    type: WidgetType.PORTAINER_ENVIRONMENTS,
    integrationType: IntegrationType.PORTAINER,
    name: 'Environments',
    category: 'Infrastructure',
    defaultWidth: 6,
    defaultHeight: 3,
    dataView: 'environments',
    description: 'Connected environments and their containers.'
  },
  {
    type: WidgetType.PORTAINER_CONTAINERS,
    integrationType: IntegrationType.PORTAINER,
    name: 'Containers',
    category: 'Infrastructure',
    defaultWidth: 10,
    defaultHeight: 5,
    dataView: 'containers',
    description: 'Containers in every Docker environment.'
  },
  {
    type: WidgetType.PORTAINER_STACKS,
    integrationType: IntegrationType.PORTAINER,
    name: 'Stacks',
    category: 'Infrastructure',
    defaultWidth: 8,
    defaultHeight: 4,
    dataView: 'stacks',
    description: 'Deployed stacks and their state.'
  },
  {
    type: WidgetType.OLLAMA_OVERVIEW,
    integrationType: IntegrationType.OLLAMA,
    name: 'Overview',
    category: 'Status',
    defaultWidth: 8,
    defaultHeight: 3,
    dataView: 'overview',
    description: 'Downloaded models, loaded models and disk use.'
  },
  {
    type: WidgetType.OLLAMA_RUNNING,
    integrationType: IntegrationType.OLLAMA,
    name: 'Loaded Models',
    category: 'Status',
    defaultWidth: 8,
    defaultHeight: 3,
    dataView: 'running',
    description: 'Models in memory and whether they use the GPU.'
  },
  {
    type: WidgetType.OLLAMA_MODELS,
    integrationType: IntegrationType.OLLAMA,
    name: 'Models',
    category: 'Library',
    defaultWidth: 8,
    defaultHeight: 5,
    dataView: 'models',
    description: 'Downloaded models, the largest first.'
  },
  {
    type: WidgetType.TRANSMISSION_OVERVIEW,
    integrationType: IntegrationType.TRANSMISSION,
    name: 'Overview',
    category: 'Status',
    defaultWidth: 10,
    defaultHeight: 3,
    dataView: 'overview',
    description: 'Transfer speed, torrent counts and free space.'
  },
  {
    type: WidgetType.TRANSMISSION_PROBLEMS,
    integrationType: IntegrationType.TRANSMISSION,
    name: 'Problems',
    category: 'Status',
    defaultWidth: 8,
    defaultHeight: 3,
    dataView: 'problems',
    description: 'Torrents with errors.'
  },
  {
    type: WidgetType.TRANSMISSION_ACTIVE,
    integrationType: IntegrationType.TRANSMISSION,
    name: 'Active Transfers',
    category: 'Torrents',
    defaultWidth: 8,
    defaultHeight: 4,
    dataView: 'active',
    description: 'Torrents that are transferring right now.'
  },
  {
    type: WidgetType.TRANSMISSION_TORRENTS,
    integrationType: IntegrationType.TRANSMISSION,
    name: 'Torrents',
    category: 'Torrents',
    defaultWidth: 8,
    defaultHeight: 5,
    dataView: 'torrents',
    description: 'All torrents, the newest first.'
  },
  {
    type: WidgetType.TRANSMISSION_LABELS,
    integrationType: IntegrationType.TRANSMISSION,
    name: 'Labels',
    category: 'Torrents',
    defaultWidth: 6,
    defaultHeight: 4,
    dataView: 'labels',
    description: 'Torrents and space per label.'
  },
  {
    type: WidgetType.SABNZBD_OVERVIEW,
    integrationType: IntegrationType.SABNZBD,
    name: 'Overview',
    category: 'Status',
    defaultWidth: 10,
    defaultHeight: 3,
    dataView: 'overview',
    description: 'Speed, queue size, data used and free space.'
  },
  {
    type: WidgetType.SABNZBD_WARNINGS,
    integrationType: IntegrationType.SABNZBD,
    name: 'Warnings',
    category: 'Status',
    defaultWidth: 8,
    defaultHeight: 3,
    dataView: 'warnings',
    description: 'Warnings and errors reported by SABnzbd.'
  },
  {
    type: WidgetType.SABNZBD_QUEUE,
    integrationType: IntegrationType.SABNZBD,
    name: 'Queue',
    category: 'Downloads',
    defaultWidth: 10,
    defaultHeight: 4,
    dataView: 'queue',
    description: 'Jobs waiting or downloading.'
  },
  {
    type: WidgetType.SABNZBD_HISTORY,
    integrationType: IntegrationType.SABNZBD,
    name: 'History',
    category: 'Downloads',
    defaultWidth: 10,
    defaultHeight: 5,
    dataView: 'history',
    description: 'Finished and failed downloads.'
  },
  {
    type: WidgetType.LIDARR_OVERVIEW,
    integrationType: IntegrationType.LIDARR,
    name: 'Overview',
    category: 'Status',
    defaultWidth: 10,
    defaultHeight: 3,
    dataView: 'overview',
    description: 'Artists, missing albums, queue and health.'
  },
  {
    type: WidgetType.LIDARR_HEALTH,
    integrationType: IntegrationType.LIDARR,
    name: 'Health',
    category: 'Status',
    defaultWidth: 8,
    defaultHeight: 4,
    dataView: 'health',
    description: 'Problems reported by the application.'
  },
  {
    type: WidgetType.LIDARR_DISKS,
    integrationType: IntegrationType.LIDARR,
    name: 'Disk Space',
    category: 'Status',
    defaultWidth: 6,
    defaultHeight: 3,
    dataView: 'disks',
    description: 'Space on the disks in use.'
  },
  {
    type: WidgetType.LIDARR_LIBRARY,
    integrationType: IntegrationType.LIDARR,
    name: 'Library',
    category: 'Library',
    defaultWidth: 8,
    defaultHeight: 5,
    dataView: 'library',
    description: 'Artists and how complete they are.'
  },
  {
    type: WidgetType.LIDARR_UPCOMING,
    integrationType: IntegrationType.LIDARR,
    name: 'Upcoming',
    category: 'Library',
    defaultWidth: 8,
    defaultHeight: 5,
    dataView: 'upcoming',
    description: 'Albums released in the next 30 days.'
  },
  {
    type: WidgetType.LIDARR_MISSING,
    integrationType: IntegrationType.LIDARR,
    name: 'Missing',
    category: 'Library',
    defaultWidth: 8,
    defaultHeight: 5,
    dataView: 'missing',
    description: 'Monitored albums without files.'
  },
  {
    type: WidgetType.LIDARR_QUEUE,
    integrationType: IntegrationType.LIDARR,
    name: 'Download Queue',
    category: 'Downloads',
    defaultWidth: 8,
    defaultHeight: 4,
    dataView: 'queue',
    description: 'Current downloads and their progress.'
  },
  {
    type: WidgetType.PROWLARR_OVERVIEW,
    integrationType: IntegrationType.PROWLARR,
    name: 'Overview',
    category: 'Status',
    defaultWidth: 10,
    defaultHeight: 3,
    dataView: 'overview',
    description: 'Indexers, queries, grabs and health.'
  },
  {
    type: WidgetType.PROWLARR_HEALTH,
    integrationType: IntegrationType.PROWLARR,
    name: 'Health',
    category: 'Status',
    defaultWidth: 8,
    defaultHeight: 3,
    dataView: 'health',
    description: 'Problems reported by Prowlarr.'
  },
  {
    type: WidgetType.PROWLARR_APPLICATIONS,
    integrationType: IntegrationType.PROWLARR,
    name: 'Applications',
    category: 'Indexers',
    defaultWidth: 6,
    defaultHeight: 3,
    dataView: 'applications',
    description: 'Applications that receive the indexers.'
  },
  {
    type: WidgetType.PROWLARR_INDEXERS,
    integrationType: IntegrationType.PROWLARR,
    name: 'Indexers',
    category: 'Indexers',
    defaultWidth: 10,
    defaultHeight: 5,
    dataView: 'indexers',
    description: 'Indexers and their statistics, failures first.'
  },
  {
    type: WidgetType.PROWLARR_HISTORY,
    integrationType: IntegrationType.PROWLARR,
    name: 'History',
    category: 'Indexers',
    defaultWidth: 10,
    defaultHeight: 5,
    dataView: 'history',
    description: 'Recent searches and grabs.'
  },
  {
    type: WidgetType.NETDATA_OVERVIEW,
    integrationType: IntegrationType.NETDATA,
    name: 'Overview',
    category: 'Status',
    defaultWidth: 10,
    defaultHeight: 3,
    dataView: 'overview',
    description: 'CPU, memory, load, uptime and alarm counts.'
  },
  {
    type: WidgetType.NETDATA_ALARMS,
    integrationType: IntegrationType.NETDATA,
    name: 'Active Alarms',
    category: 'Status',
    defaultWidth: 8,
    defaultHeight: 3,
    dataView: 'alarms',
    description: 'Alarms in the warning or critical state.'
  },
  {
    type: WidgetType.NETDATA_THROUGHPUT,
    integrationType: IntegrationType.NETDATA,
    name: 'Throughput',
    category: 'System',
    defaultWidth: 6,
    defaultHeight: 3,
    dataView: 'throughput',
    description: 'Current network and disk traffic.'
  },
  {
    type: WidgetType.NETDATA_DISK_SPACE,
    integrationType: IntegrationType.NETDATA,
    name: 'Disk Space',
    category: 'System',
    defaultWidth: 8,
    defaultHeight: 4,
    dataView: 'disk-space',
    description: 'Space used on each mounted disk.'
  },
  {
    type: WidgetType.ALERTMANAGER_OVERVIEW,
    integrationType: IntegrationType.ALERTMANAGER,
    name: 'Overview',
    category: 'Status',
    defaultWidth: 10,
    defaultHeight: 3,
    dataView: 'overview',
    description: 'Active and suppressed alerts, silences and cluster state.'
  },
  {
    type: WidgetType.ALERTMANAGER_ALERTS,
    integrationType: IntegrationType.ALERTMANAGER,
    name: 'Active Alerts',
    category: 'Alerts',
    defaultWidth: 8,
    defaultHeight: 4,
    dataView: 'alerts',
    description: 'Alerts firing right now, critical first.'
  },
  {
    type: WidgetType.ALERTMANAGER_SUPPRESSED,
    integrationType: IntegrationType.ALERTMANAGER,
    name: 'Suppressed Alerts',
    category: 'Alerts',
    defaultWidth: 6,
    defaultHeight: 4,
    dataView: 'suppressed',
    description: 'Alerts muted by a silence or inhibition.'
  },
  {
    type: WidgetType.ALERTMANAGER_SILENCES,
    integrationType: IntegrationType.ALERTMANAGER,
    name: 'Silences',
    category: 'Alerts',
    defaultWidth: 8,
    defaultHeight: 4,
    dataView: 'silences',
    description: 'Current and upcoming silences.'
  },
  {
    type: WidgetType.WHATS_UP_DOCKER_OVERVIEW,
    integrationType: IntegrationType.WHATS_UP_DOCKER,
    name: 'Overview',
    category: 'Status',
    defaultWidth: 8,
    defaultHeight: 3,
    dataView: 'overview',
    description: 'Containers, available updates, watchers and triggers.'
  },
  {
    type: WidgetType.WHATS_UP_DOCKER_UPDATES,
    integrationType: IntegrationType.WHATS_UP_DOCKER,
    name: 'Available Updates',
    category: 'Status',
    defaultWidth: 10,
    defaultHeight: 4,
    dataView: 'updates',
    description: 'Containers with a newer image available.'
  },
  {
    type: WidgetType.WHATS_UP_DOCKER_CONTAINERS,
    integrationType: IntegrationType.WHATS_UP_DOCKER,
    name: 'Containers',
    category: 'Containers',
    defaultWidth: 10,
    defaultHeight: 5,
    dataView: 'containers',
    description: 'Watched containers, updates first.'
  },
  {
    type: WidgetType.TECHNITIUM_OVERVIEW,
    integrationType: IntegrationType.TECHNITIUM,
    name: 'Overview',
    category: 'Status',
    defaultWidth: 10,
    defaultHeight: 3,
    dataView: 'overview',
    description: 'Queries, blocked and cached answers, clients and zones.'
  },
  {
    type: WidgetType.TECHNITIUM_UPDATES,
    integrationType: IntegrationType.TECHNITIUM,
    name: 'Updates',
    category: 'Status',
    defaultWidth: 6,
    defaultHeight: 3,
    dataView: 'updates',
    description: 'Whether a new version is available.'
  },
  {
    type: WidgetType.TECHNITIUM_ZONES,
    integrationType: IntegrationType.TECHNITIUM,
    name: 'Zones',
    category: 'DNS',
    defaultWidth: 8,
    defaultHeight: 3,
    dataView: 'zones',
    description: 'Zones hosted on the server.'
  },
  {
    type: WidgetType.TECHNITIUM_TOP_DOMAINS,
    integrationType: IntegrationType.TECHNITIUM,
    name: 'Top Domains',
    category: 'Traffic',
    defaultWidth: 8,
    defaultHeight: 4,
    dataView: 'top-domains',
    description: 'Most requested domains in the last hour.'
  },
  {
    type: WidgetType.TECHNITIUM_TOP_BLOCKED,
    integrationType: IntegrationType.TECHNITIUM,
    name: 'Top Blocked',
    category: 'Traffic',
    defaultWidth: 8,
    defaultHeight: 4,
    dataView: 'top-blocked',
    description: 'Most blocked domains in the last hour.'
  },
  {
    type: WidgetType.TECHNITIUM_TOP_CLIENTS,
    integrationType: IntegrationType.TECHNITIUM,
    name: 'Top Clients',
    category: 'Traffic',
    defaultWidth: 8,
    defaultHeight: 4,
    dataView: 'top-clients',
    description: 'Clients sending the most queries in the last hour.'
  },
  {
    type: WidgetType.GOTIFY_OVERVIEW,
    integrationType: IntegrationType.GOTIFY,
    name: 'Overview',
    category: 'Status',
    defaultWidth: 10,
    defaultHeight: 3,
    dataView: 'overview',
    description: 'Messages, applications, clients and health.'
  },
  {
    type: WidgetType.GOTIFY_HIGH_PRIORITY,
    integrationType: IntegrationType.GOTIFY,
    name: 'High Priority',
    category: 'Messages',
    defaultWidth: 8,
    defaultHeight: 3,
    dataView: 'high-priority',
    description: 'Urgent messages only.'
  },
  {
    type: WidgetType.GOTIFY_MESSAGES,
    integrationType: IntegrationType.GOTIFY,
    name: 'Messages',
    category: 'Messages',
    defaultWidth: 8,
    defaultHeight: 5,
    dataView: 'messages',
    description: 'The newest messages from every application.'
  },
  {
    type: WidgetType.GOTIFY_APPLICATIONS,
    integrationType: IntegrationType.GOTIFY,
    name: 'Applications',
    category: 'Status',
    defaultWidth: 8,
    defaultHeight: 4,
    dataView: 'applications',
    description: 'Applications that send messages.'
  },
  {
    type: WidgetType.CHANGEDETECTION_OVERVIEW,
    integrationType: IntegrationType.CHANGEDETECTION,
    name: 'Overview',
    category: 'Status',
    defaultWidth: 10,
    defaultHeight: 3,
    dataView: 'overview',
    description: 'Watches, unviewed changes and failures.'
  },
  {
    type: WidgetType.CHANGEDETECTION_CHANGES,
    integrationType: IntegrationType.CHANGEDETECTION,
    name: 'New Changes',
    category: 'Watches',
    defaultWidth: 8,
    defaultHeight: 3,
    dataView: 'changes',
    description: 'Sites that changed since they were last viewed.'
  },
  {
    type: WidgetType.CHANGEDETECTION_ERRORS,
    integrationType: IntegrationType.CHANGEDETECTION,
    name: 'Failing Sites',
    category: 'Watches',
    defaultWidth: 8,
    defaultHeight: 3,
    dataView: 'errors',
    description: 'Sites that could not be checked.'
  },
  {
    type: WidgetType.CHANGEDETECTION_WATCHES,
    integrationType: IntegrationType.CHANGEDETECTION,
    name: 'Watches',
    category: 'Watches',
    defaultWidth: 10,
    defaultHeight: 5,
    dataView: 'watches',
    description: 'Every watched site, failures first.'
  },
  {
    type: WidgetType.MINIFLUX_OVERVIEW,
    integrationType: IntegrationType.MINIFLUX,
    name: 'Overview',
    category: 'Status',
    defaultWidth: 8,
    defaultHeight: 3,
    dataView: 'overview',
    description: 'Unread articles, feeds and failing feeds.'
  },
  {
    type: WidgetType.MINIFLUX_CATEGORIES,
    integrationType: IntegrationType.MINIFLUX,
    name: 'Categories',
    category: 'Reading',
    defaultWidth: 6,
    defaultHeight: 3,
    dataView: 'categories',
    description: 'Categories and their unread articles.'
  },
  {
    type: WidgetType.MINIFLUX_UNREAD,
    integrationType: IntegrationType.MINIFLUX,
    name: 'Unread',
    category: 'Reading',
    defaultWidth: 10,
    defaultHeight: 5,
    dataView: 'unread',
    description: 'The newest unread articles.'
  },
  {
    type: WidgetType.MINIFLUX_FEEDS,
    integrationType: IntegrationType.MINIFLUX,
    name: 'Feeds',
    category: 'Reading',
    defaultWidth: 8,
    defaultHeight: 5,
    dataView: 'feeds',
    description: 'Feeds, failing ones first.'
  },
  {
    type: WidgetType.AUDIOBOOKSHELF_OVERVIEW,
    integrationType: IntegrationType.AUDIOBOOKSHELF,
    name: 'Overview',
    category: 'Status',
    defaultWidth: 10,
    defaultHeight: 3,
    dataView: 'overview',
    description: 'Items, authors, total length and active listeners.'
  },
  {
    type: WidgetType.AUDIOBOOKSHELF_LISTENING,
    integrationType: IntegrationType.AUDIOBOOKSHELF,
    name: 'Listening Now',
    category: 'Status',
    defaultWidth: 8,
    defaultHeight: 3,
    dataView: 'listening',
    description: 'Books and podcasts being played right now.'
  },
  {
    type: WidgetType.AUDIOBOOKSHELF_LIBRARIES,
    integrationType: IntegrationType.AUDIOBOOKSHELF,
    name: 'Libraries',
    category: 'Library',
    defaultWidth: 6,
    defaultHeight: 3,
    dataView: 'libraries',
    description: 'Libraries and their size.'
  },
  {
    type: WidgetType.AUDIOBOOKSHELF_RECENTLY_ADDED,
    integrationType: IntegrationType.AUDIOBOOKSHELF,
    name: 'Recently Added',
    category: 'Library',
    defaultWidth: 8,
    defaultHeight: 5,
    dataView: 'recently-added',
    description: 'The newest books and podcasts.'
  },
  {
    type: WidgetType.NAVIDROME_OVERVIEW,
    integrationType: IntegrationType.NAVIDROME,
    name: 'Overview',
    category: 'Status',
    defaultWidth: 8,
    defaultHeight: 3,
    dataView: 'overview',
    description: 'Songs, albums, artists and the library scan.'
  },
  {
    type: WidgetType.NAVIDROME_NOW_PLAYING,
    integrationType: IntegrationType.NAVIDROME,
    name: 'Now Playing',
    category: 'Status',
    defaultWidth: 8,
    defaultHeight: 3,
    dataView: 'now-playing',
    description: 'What people are listening to.'
  },
  {
    type: WidgetType.NAVIDROME_RECENT_ALBUMS,
    integrationType: IntegrationType.NAVIDROME,
    name: 'Recently Added',
    category: 'Library',
    defaultWidth: 8,
    defaultHeight: 5,
    dataView: 'recent-albums',
    description: 'The newest albums in the library.'
  },
  {
    type: WidgetType.NAVIDROME_GENRES,
    integrationType: IntegrationType.NAVIDROME,
    name: 'Genres',
    category: 'Library',
    defaultWidth: 6,
    defaultHeight: 4,
    dataView: 'genres',
    description: 'Genres by number of songs.'
  },
  {
    type: WidgetType.N8N_OVERVIEW,
    integrationType: IntegrationType.N8N,
    name: 'Overview',
    category: 'Status',
    defaultWidth: 8,
    defaultHeight: 3,
    dataView: 'overview',
    description: 'Workflows, active ones and recent failures.'
  },
  {
    type: WidgetType.N8N_FAILED_EXECUTIONS,
    integrationType: IntegrationType.N8N,
    name: 'Failed Runs',
    category: 'Status',
    defaultWidth: 8,
    defaultHeight: 3,
    dataView: 'failed-executions',
    description: 'Recent workflow runs that failed.'
  },
  {
    type: WidgetType.N8N_EXECUTIONS,
    integrationType: IntegrationType.N8N,
    name: 'Recent Runs',
    category: 'Workflows',
    defaultWidth: 10,
    defaultHeight: 5,
    dataView: 'executions',
    description: 'The latest workflow runs.'
  },
  {
    type: WidgetType.N8N_WORKFLOWS,
    integrationType: IntegrationType.N8N,
    name: 'Workflows',
    category: 'Workflows',
    defaultWidth: 8,
    defaultHeight: 5,
    dataView: 'workflows',
    description: 'All workflows, active ones first.'
  },
  {
    type: WidgetType.UPSNAP_OVERVIEW,
    integrationType: IntegrationType.UPSNAP,
    name: 'Overview',
    category: 'Status',
    defaultWidth: 8,
    defaultHeight: 3,
    dataView: 'overview',
    description: 'How many devices are online and offline.'
  },
  {
    type: WidgetType.UPSNAP_DEVICES,
    integrationType: IntegrationType.UPSNAP,
    name: 'Devices',
    category: 'Devices',
    defaultWidth: 8,
    defaultHeight: 6,
    dataView: 'devices',
    description: 'All devices with their state, and buttons to wake or shut them down.'
  },
  {
    type: WidgetType.UPSNAP_DEVICE,
    integrationType: IntegrationType.UPSNAP,
    name: 'Device',
    category: 'Devices',
    defaultWidth: 4,
    defaultHeight: 4,
    target: 'device',
    dataView: 'device',
    description: 'One chosen device, with a button to wake or shut it down.'
  },
  {
    type: WidgetType.SPEEDTEST_LATEST,
    integrationType: IntegrationType.SPEEDTEST_TRACKER,
    name: 'Latest Test',
    category: 'Status',
    defaultWidth: 10,
    defaultHeight: 3,
    dataView: 'latest',
    description: 'Download, upload, ping and jitter of the newest test, with a button to run one.'
  },
  {
    type: WidgetType.SPEEDTEST_HISTORY,
    integrationType: IntegrationType.SPEEDTEST_TRACKER,
    name: 'Speed History',
    category: 'History',
    defaultWidth: 10,
    defaultHeight: 4,
    hasHistory: true,
    dataView: 'history',
    description: 'Download and upload of each test over a chosen period.'
  },
  {
    type: WidgetType.SPEEDTEST_STATS,
    integrationType: IntegrationType.SPEEDTEST_TRACKER,
    name: 'Averages',
    category: 'History',
    defaultWidth: 8,
    defaultHeight: 3,
    hasHistory: true,
    dataView: 'stats',
    description: 'Average, lowest and highest speeds and ping over a chosen period.'
  },
  {
    type: WidgetType.SPEEDTEST_RESULTS,
    integrationType: IntegrationType.SPEEDTEST_TRACKER,
    name: 'Recent Tests',
    category: 'History',
    defaultWidth: 8,
    defaultHeight: 5,
    dataView: 'results',
    description: 'The latest tests, failed ones marked.'
  },
  {
    type: WidgetType.SCRUTINY_OVERVIEW,
    integrationType: IntegrationType.SCRUTINY,
    name: 'Overview',
    category: 'Status',
    defaultWidth: 8,
    defaultHeight: 3,
    dataView: 'overview',
    description: 'How many disks are healthy or failing, and the hottest one.'
  },
  {
    type: WidgetType.SCRUTINY_DISKS,
    integrationType: IntegrationType.SCRUTINY,
    name: 'Disks',
    category: 'Disks',
    defaultWidth: 8,
    defaultHeight: 6,
    dataView: 'disks',
    description: 'Every disk with its SMART result and temperature, failing ones first.'
  },
  {
    type: WidgetType.SCRUTINY_DISK_DETAILS,
    integrationType: IntegrationType.SCRUTINY,
    name: 'Disk Details',
    category: 'Disks',
    defaultWidth: 8,
    defaultHeight: 5,
    target: 'disk',
    dataView: 'details',
    description: 'Failing and critical SMART attributes of a chosen disk.'
  },
  {
    type: WidgetType.PBS_OVERVIEW,
    integrationType: IntegrationType.PROXMOX_BACKUP_SERVER,
    name: 'Overview',
    category: 'Status',
    defaultWidth: 10,
    defaultHeight: 3,
    dataView: 'overview',
    description: 'Datastores, backup groups, snapshots, the newest backup and failed tasks.'
  },
  {
    type: WidgetType.PBS_DATASTORES,
    integrationType: IntegrationType.PROXMOX_BACKUP_SERVER,
    name: 'Datastores',
    category: 'Storage',
    defaultWidth: 8,
    defaultHeight: 4,
    dataView: 'datastores',
    description: 'Space used per datastore, with garbage collection and verify buttons.'
  },
  {
    type: WidgetType.PBS_BACKUP_GROUPS,
    integrationType: IntegrationType.PROXMOX_BACKUP_SERVER,
    name: 'Backup Groups',
    category: 'Backups',
    defaultWidth: 8,
    defaultHeight: 5,
    dataView: 'groups',
    description: 'Every backed up machine or folder, the longest without a backup first.'
  },
  {
    type: WidgetType.PBS_TASKS,
    integrationType: IntegrationType.PROXMOX_BACKUP_SERVER,
    name: 'Recent Tasks',
    category: 'Backups',
    defaultWidth: 8,
    defaultHeight: 5,
    dataView: 'tasks',
    description: 'The latest backups, verifies, prunes and garbage collections.'
  },
  {
    type: WidgetType.UNIFI_OVERVIEW,
    integrationType: IntegrationType.UNIFI,
    name: 'Overview',
    category: 'Status',
    defaultWidth: 10,
    defaultHeight: 3,
    dataView: 'overview',
    description: 'Internet, wired and WiFi health, devices online and connected clients.'
  },
  {
    type: WidgetType.UNIFI_DEVICES,
    integrationType: IntegrationType.UNIFI,
    name: 'Devices',
    category: 'Devices',
    defaultWidth: 8,
    defaultHeight: 5,
    dataView: 'devices',
    description: 'Gateways, switches and access points, offline ones first, with a restart button.'
  },
  {
    type: WidgetType.UNIFI_CLIENTS,
    integrationType: IntegrationType.UNIFI,
    name: 'Clients',
    category: 'Clients',
    defaultWidth: 8,
    defaultHeight: 5,
    dataView: 'clients',
    description: 'Connected clients with their network, signal and traffic.'
  },
  {
    type: WidgetType.NUT_UPS_LIST,
    integrationType: IntegrationType.NUT,
    name: 'UPS List',
    category: 'Status',
    defaultWidth: 8,
    defaultHeight: 4,
    dataView: 'list',
    description: 'Every UPS on the NUT server with its state, battery, runtime and load.'
  },
  {
    type: WidgetType.NUT_UPS,
    integrationType: IntegrationType.NUT,
    name: 'UPS',
    category: 'Status',
    defaultWidth: 8,
    defaultHeight: 3,
    target: 'device',
    dataView: 'ups',
    description: 'One chosen UPS: state, battery, load in watts, voltages and the last self-test.'
  },
  {
    type: WidgetType.NUT_HISTORY,
    integrationType: IntegrationType.NUT,
    name: 'Battery and Load History',
    category: 'History',
    defaultWidth: 8,
    defaultHeight: 4,
    hasHistory: true,
    dataView: 'history',
    description: 'Battery charge and load of each UPS over time, recorded every 5 minutes.'
  },
  {
    type: WidgetType.HEALTHCHECKS_OVERVIEW,
    integrationType: IntegrationType.HEALTHCHECKS,
    name: 'Overview',
    category: 'Status',
    defaultWidth: 8,
    defaultHeight: 2,
    dataView: 'overview',
    description: 'How many checks are up, late, down and paused.'
  },
  {
    type: WidgetType.HEALTHCHECKS_CHECKS,
    integrationType: IntegrationType.HEALTHCHECKS,
    name: 'Checks',
    category: 'Monitoring',
    defaultWidth: 8,
    defaultHeight: 5,
    dataView: 'checks',
    description: 'Cron jobs and scheduled tasks, late and failing ones first, with their last ping and a pause button.'
  },
  {
    type: WidgetType.PAPERLESS_OVERVIEW,
    integrationType: IntegrationType.PAPERLESS,
    name: 'Overview',
    category: 'Status',
    defaultWidth: 8,
    defaultHeight: 2,
    dataView: 'overview',
    description: 'Documents, inbox, correspondents, tags and document types.'
  },
  {
    type: WidgetType.PAPERLESS_INBOX,
    integrationType: IntegrationType.PAPERLESS,
    name: 'Inbox',
    category: 'Documents',
    defaultWidth: 8,
    defaultHeight: 5,
    dataView: 'inbox',
    description: 'Documents that still need sorting, with a button to take them out of the inbox.'
  },
  {
    type: WidgetType.PAPERLESS_RECENT,
    integrationType: IntegrationType.PAPERLESS,
    name: 'Recently Added',
    category: 'Documents',
    defaultWidth: 8,
    defaultHeight: 5,
    dataView: 'recent',
    description: 'The newest documents with their correspondent and tags.'
  },
  {
    type: WidgetType.PAPERLESS_TASKS,
    integrationType: IntegrationType.PAPERLESS,
    name: 'Consumption',
    category: 'Status',
    defaultWidth: 8,
    defaultHeight: 4,
    dataView: 'tasks',
    description: 'Files being added, and files that could not be added and why.'
  },
  {
    type: WidgetType.JELLYSEERR_OVERVIEW,
    integrationType: IntegrationType.JELLYSEERR,
    name: 'Overview',
    category: 'Status',
    defaultWidth: 10,
    defaultHeight: 2,
    dataView: 'overview',
    description: 'Requests waiting, processing, available and declined, and open issues.'
  },
  {
    type: WidgetType.JELLYSEERR_REQUESTS,
    integrationType: IntegrationType.JELLYSEERR,
    name: 'Requests',
    category: 'Library',
    defaultWidth: 8,
    defaultHeight: 5,
    dataView: 'requests',
    description: 'The newest movie and series requests, who asked and what happened to them.'
  },
  {
    type: WidgetType.JELLYSEERR_PENDING,
    integrationType: IntegrationType.JELLYSEERR,
    name: 'Waiting for Approval',
    category: 'Library',
    defaultWidth: 8,
    defaultHeight: 4,
    dataView: 'pending',
    description: 'Requests that wait for approval, with approve and decline buttons.'
  },
  {
    type: WidgetType.DOCKER_OVERVIEW,
    integrationType: IntegrationType.DOCKER,
    name: 'Overview',
    category: 'Status',
    defaultWidth: 10,
    defaultHeight: 2,
    dataView: 'overview',
    description: 'Containers running, stopped and unhealthy, images, CPUs and memory of the host.'
  },
  {
    type: WidgetType.DOCKER_CONTAINERS,
    integrationType: IntegrationType.DOCKER,
    name: 'Containers',
    category: 'Containers',
    defaultWidth: 8,
    defaultHeight: 5,
    dataView: 'containers',
    description: 'Every container with its state, health, image and ports, with start, stop and restart buttons.'
  },
  {
    type: WidgetType.DOCKER_STACKS,
    integrationType: IntegrationType.DOCKER,
    name: 'Compose Projects',
    category: 'Containers',
    defaultWidth: 8,
    defaultHeight: 4,
    dataView: 'stacks',
    description: 'Docker Compose projects and how many of their containers run.'
  },
  {
    type: WidgetType.AUTHENTIK_OVERVIEW,
    integrationType: IntegrationType.AUTHENTIK,
    name: 'Overview',
    category: 'Status',
    defaultWidth: 10,
    defaultHeight: 2,
    dataView: 'overview',
    description: 'Users, applications, sessions, failed sign-ins of the last day and connected outposts.'
  },
  {
    type: WidgetType.AUTHENTIK_SIGN_INS,
    integrationType: IntegrationType.AUTHENTIK,
    name: 'Sign-ins',
    category: 'Security',
    defaultWidth: 8,
    defaultHeight: 5,
    dataView: 'sign-ins',
    description: 'Recent sign-ins and failed sign-ins with the address they came from.'
  },
  {
    type: WidgetType.AUTHENTIK_APPLICATIONS,
    integrationType: IntegrationType.AUTHENTIK,
    name: 'Applications',
    category: 'Security',
    defaultWidth: 8,
    defaultHeight: 4,
    dataView: 'applications',
    description: 'Applications behind authentik and their providers.'
  },
  {
    type: WidgetType.AUTHENTIK_OUTPOSTS,
    integrationType: IntegrationType.AUTHENTIK,
    name: 'Outposts',
    category: 'Status',
    defaultWidth: 8,
    defaultHeight: 3,
    dataView: 'outposts',
    description: 'Outposts, whether they are connected and whether their version is current.'
  },
  {
    type: WidgetType.GRAFANA_OVERVIEW,
    integrationType: IntegrationType.GRAFANA,
    name: 'Overview',
    category: 'Status',
    defaultWidth: 10,
    defaultHeight: 3,
    dataView: 'overview',
    description: 'Firing and pending alert rules, working datasources, dashboards and the version.'
  },
  {
    type: WidgetType.GRAFANA_ALERTS,
    integrationType: IntegrationType.GRAFANA,
    name: 'Alert Rules',
    category: 'Alerts',
    defaultWidth: 8,
    defaultHeight: 5,
    dataView: 'alerts',
    description: 'Grafana alert rules and their state, firing first.'
  },
  {
    type: WidgetType.GRAFANA_DATASOURCES,
    integrationType: IntegrationType.GRAFANA,
    name: 'Datasources',
    category: 'Status',
    defaultWidth: 8,
    defaultHeight: 4,
    dataView: 'datasources',
    description: 'Datasources and whether Grafana can query them.'
  },
  {
    type: WidgetType.GRAFANA_DASHBOARDS,
    integrationType: IntegrationType.GRAFANA,
    name: 'Dashboards',
    category: 'Status',
    defaultWidth: 8,
    defaultHeight: 4,
    dataView: 'dashboards',
    description: 'Dashboards by folder, with their tags.'
  },
  {
    type: WidgetType.VAULTWARDEN_OVERVIEW,
    integrationType: IntegrationType.VAULTWARDEN,
    name: 'Overview',
    category: 'Status',
    defaultWidth: 10,
    defaultHeight: 3,
    dataView: 'overview',
    description: 'Users, invitations, two-step login and organizations.'
  },
  {
    type: WidgetType.VAULTWARDEN_USERS,
    integrationType: IntegrationType.VAULTWARDEN,
    name: 'Users',
    category: 'Security',
    defaultWidth: 8,
    defaultHeight: 5,
    dataView: 'users',
    description: 'Accounts, their status and whether they use two-step login.'
  },
  {
    type: WidgetType.FRIGATE_OVERVIEW,
    integrationType: IntegrationType.FRIGATE,
    name: 'Overview',
    category: 'Status',
    defaultWidth: 10,
    defaultHeight: 3,
    dataView: 'overview',
    description: 'Cameras with a picture, detections today, detector speed, storage and the version.'
  },
  {
    type: WidgetType.FRIGATE_CAMERAS,
    integrationType: IntegrationType.FRIGATE,
    name: 'Cameras',
    category: 'Status',
    defaultWidth: 8,
    defaultHeight: 4,
    dataView: 'cameras',
    description: 'Cameras, their frame rate, connection quality and whether detection is on.'
  },
  {
    type: WidgetType.FRIGATE_EVENTS,
    integrationType: IntegrationType.FRIGATE,
    name: 'Detections',
    category: 'Activity',
    defaultWidth: 8,
    defaultHeight: 5,
    dataView: 'events',
    description: 'Recent detected objects with the camera, zones and score.'
  },
  {
    type: WidgetType.MQTT_OVERVIEW,
    integrationType: IntegrationType.MQTT,
    name: 'Overview',
    category: 'Status',
    defaultWidth: 10,
    defaultHeight: 3,
    dataView: 'overview',
    description: 'Connected clients, message rate, topics, devices online and broker uptime.'
  },
  {
    type: WidgetType.MQTT_DEVICES,
    integrationType: IntegrationType.MQTT,
    name: 'Devices',
    category: 'Status',
    defaultWidth: 8,
    defaultHeight: 4,
    dataView: 'devices',
    description: 'Devices that report online or offline on an availability topic.'
  },
  {
    type: WidgetType.MQTT_TOPICS,
    integrationType: IntegrationType.MQTT,
    name: 'Retained Topics',
    category: 'Activity',
    defaultWidth: 8,
    defaultHeight: 5,
    dataView: 'topics',
    description: 'Topics with a retained message and the start of its value.'
  },
  {
    type: WidgetType.HEADSCALE_OVERVIEW,
    integrationType: IntegrationType.HEADSCALE,
    name: 'Overview',
    category: 'Status',
    defaultWidth: 10,
    defaultHeight: 3,
    dataView: 'overview',
    description: 'Nodes online, users and keys that expire soon.'
  },
  {
    type: WidgetType.HEADSCALE_NODES,
    integrationType: IntegrationType.HEADSCALE,
    name: 'Nodes',
    category: 'Network',
    defaultWidth: 8,
    defaultHeight: 5,
    dataView: 'nodes',
    description: 'Nodes of the tailnet with their user, address, last contact and key expiry.'
  },
  {
    type: WidgetType.TAILSCALE_OVERVIEW,
    integrationType: IntegrationType.TAILSCALE,
    name: 'Overview',
    category: 'Status',
    defaultWidth: 10,
    defaultHeight: 3,
    dataView: 'overview',
    description: 'Devices online, users, keys that expire soon and client updates.'
  },
  {
    type: WidgetType.TAILSCALE_DEVICES,
    integrationType: IntegrationType.TAILSCALE,
    name: 'Devices',
    category: 'Network',
    defaultWidth: 8,
    defaultHeight: 5,
    dataView: 'nodes',
    description: 'Devices of the tailnet with their user, address, client version and key expiry.'
  },
  {
    type: WidgetType.WG_EASY_OVERVIEW,
    integrationType: IntegrationType.WG_EASY,
    name: 'Overview',
    category: 'Status',
    defaultWidth: 10,
    defaultHeight: 3,
    dataView: 'overview',
    description: 'Connected clients, traffic and the wg-easy version.'
  },
  {
    type: WidgetType.WG_EASY_CLIENTS,
    integrationType: IntegrationType.WG_EASY,
    name: 'Clients',
    category: 'Network',
    defaultWidth: 8,
    defaultHeight: 5,
    dataView: 'clients',
    description: 'WireGuard clients, their last handshake and traffic. Users with the execute permission can turn them on and off.'
  },
  {
    type: WidgetType.BACKREST_OVERVIEW,
    integrationType: IntegrationType.BACKREST,
    name: 'Overview',
    category: 'Status',
    defaultWidth: 8,
    defaultHeight: 3,
    dataView: 'overview',
    description: 'Plans, failing plans, the last and next backup, and how much was backed up in 30 days.'
  },
  {
    type: WidgetType.BACKREST_PLANS,
    integrationType: IntegrationType.BACKREST,
    name: 'Backup Plans',
    category: 'Backups',
    defaultWidth: 8,
    defaultHeight: 5,
    dataView: 'plans',
    description: 'Each plan with its schedule and how its last backup went, failing ones first, with a button to back up now.'
  },
  {
    type: WidgetType.BACKREST_BACKUPS,
    integrationType: IntegrationType.BACKREST,
    name: 'Recent Backups',
    category: 'Backups',
    defaultWidth: 8,
    defaultHeight: 5,
    dataView: 'backups',
    description: 'The latest backups of all plans with their result, duration and size.'
  },
  {
    type: WidgetType.BESZEL_OVERVIEW,
    integrationType: IntegrationType.BESZEL,
    name: 'Overview',
    category: 'Status',
    defaultWidth: 8,
    defaultHeight: 3,
    dataView: 'overview',
    description: 'Machines up and down, average CPU, the fullest memory, firing alerts and the hub version.'
  },
  {
    type: WidgetType.BESZEL_SYSTEMS,
    integrationType: IntegrationType.BESZEL,
    name: 'Systems',
    category: 'Monitoring',
    defaultWidth: 8,
    defaultHeight: 5,
    dataView: 'systems',
    description: 'Every machine with its CPU, memory and disk use, machines that are down first.'
  },
  {
    type: WidgetType.BESZEL_CONTAINERS,
    integrationType: IntegrationType.BESZEL,
    name: 'Containers',
    category: 'Docker',
    defaultWidth: 8,
    defaultHeight: 5,
    dataView: 'containers',
    description: 'Containers on all machines with their CPU and memory, the largest first.'
  },
  {
    type: WidgetType.BESZEL_ALERTS,
    integrationType: IntegrationType.BESZEL,
    name: 'Alerts',
    category: 'Alerts',
    defaultWidth: 8,
    defaultHeight: 4,
    dataView: 'alerts',
    description: 'Alert rules for each machine and whether they are firing.'
  },
  {
    type: WidgetType.NETALERTX_OVERVIEW,
    integrationType: IntegrationType.NETALERTX,
    name: 'Overview',
    category: 'Status',
    defaultWidth: 8,
    defaultHeight: 2,
    dataView: 'overview',
    description: 'Counts of the devices on the network: online, offline, new and favorites.'
  },
  {
    type: WidgetType.NETALERTX_DEVICES,
    integrationType: IntegrationType.NETALERTX,
    name: 'Devices',
    category: 'Network',
    defaultWidth: 8,
    defaultHeight: 6,
    dataView: 'devices',
    description: 'Every device on the network with its address and maker, offline and new ones first.'
  },
  {
    type: WidgetType.NETALERTX_NEW_DEVICES,
    integrationType: IntegrationType.NETALERTX,
    name: 'New Devices',
    category: 'Security',
    defaultWidth: 8,
    defaultHeight: 5,
    dataView: 'new-devices',
    description: 'Devices nobody has marked as known yet, newest first, with a button to mark one as known.'
  },
  {
    type: WidgetType.NETALERTX_EVENTS,
    integrationType: IntegrationType.NETALERTX,
    name: 'Events',
    category: 'Network',
    defaultWidth: 8,
    defaultHeight: 5,
    dataView: 'events',
    description: 'Recent network events: devices that connected, left, appeared or changed their address.'
  },
  {
    type: WidgetType.CROWDSEC_OVERVIEW,
    integrationType: IntegrationType.CROWDSEC,
    name: 'Overview',
    category: 'Status',
    defaultWidth: 8,
    defaultHeight: 2,
    dataView: 'overview',
    description: 'Active decisions, blocked addresses, alerts in the last day and the most detected scenario.'
  },
  {
    type: WidgetType.CROWDSEC_DECISIONS,
    integrationType: IntegrationType.CROWDSEC,
    name: 'Decisions',
    category: 'Security',
    defaultWidth: 8,
    defaultHeight: 5,
    dataView: 'decisions',
    description: 'Active bans with their reason, origin and time left. Users with the execute permission can remove a ban.'
  },
  {
    type: WidgetType.CROWDSEC_ALERTS,
    integrationType: IntegrationType.CROWDSEC,
    name: 'Alerts',
    category: 'Security',
    defaultWidth: 8,
    defaultHeight: 5,
    dataView: 'alerts',
    description: 'Recent alerts: which scenario fired, for which address, and how many events it saw.'
  },
  {
    type: WidgetType.DOCKGE_OVERVIEW,
    integrationType: IntegrationType.DOCKGE,
    name: 'Overview',
    category: 'Status',
    defaultWidth: 8,
    defaultHeight: 2,
    dataView: 'overview',
    description: 'How many compose stacks there are, how many run and are stopped, and the Dockge version.'
  },
  {
    type: WidgetType.DOCKGE_STACKS,
    integrationType: IntegrationType.DOCKGE,
    name: 'Stacks',
    category: 'Containers',
    defaultWidth: 8,
    defaultHeight: 5,
    dataView: 'stacks',
    description: 'Every compose stack, stopped ones first. Users with the execute permission can start, restart and stop the stacks Dockge manages.'
  },
  {
    type: WidgetType.BAZARR_OVERVIEW,
    integrationType: IntegrationType.BAZARR,
    name: 'Overview',
    category: 'Status',
    defaultWidth: 8,
    defaultHeight: 2,
    dataView: 'overview',
    description: 'Missing subtitles in episodes and movies, paused providers and the link to Sonarr and Radarr. Users with the execute permission can start a search.'
  },
  {
    type: WidgetType.BAZARR_WANTED,
    integrationType: IntegrationType.BAZARR,
    name: 'Missing Subtitles',
    category: 'Library',
    defaultWidth: 8,
    defaultHeight: 5,
    dataView: 'wanted',
    description: 'Episodes and movies that still lack subtitles, with the missing languages.'
  },
  {
    type: WidgetType.HOMEBOX_OVERVIEW,
    integrationType: IntegrationType.HOMEBOX,
    name: 'Overview',
    category: 'Status',
    defaultWidth: 8,
    defaultHeight: 2,
    dataView: 'overview',
    description: 'How many things are in the inventory, what they are worth, warranties ending soon and maintenance due.'
  },
  {
    type: WidgetType.HOMEBOX_ITEMS,
    integrationType: IntegrationType.HOMEBOX,
    name: 'Items',
    category: 'Inventory',
    defaultWidth: 8,
    defaultHeight: 5,
    dataView: 'items',
    description: 'Every item with where it is, its maker, its price and when it was bought.'
  },
  {
    type: WidgetType.HOMEBOX_WARRANTIES,
    integrationType: IntegrationType.HOMEBOX,
    name: 'Warranties',
    category: 'Inventory',
    defaultWidth: 8,
    defaultHeight: 5,
    dataView: 'warranties',
    description: 'Items with a warranty, the ones ending soonest first.'
  },
  {
    type: WidgetType.HOMEBOX_MAINTENANCE,
    integrationType: IntegrationType.HOMEBOX,
    name: 'Maintenance',
    category: 'Inventory',
    defaultWidth: 8,
    defaultHeight: 4,
    dataView: 'maintenance',
    description: 'Scheduled maintenance, overdue tasks first.'
  },
  {
    type: WidgetType.ANTIGRAVITY_OVERVIEW,
    integrationType: IntegrationType.ANTIGRAVITY,
    name: 'Agents Overview',
    category: 'AI Agents',
    defaultWidth: 12,
    defaultHeight: 3,
    dataView: 'overview',
    description: 'Tasks that run, wait for an answer, wait for review or failed, connected computers and tokens used.'
  },
  {
    type: WidgetType.ANTIGRAVITY_NEW_TASK,
    integrationType: IntegrationType.ANTIGRAVITY,
    name: 'New Agent Task',
    category: 'AI Agents',
    defaultWidth: 8,
    defaultHeight: 12,
    description: 'Gives a task to an Antigravity agent: in the cloud on a GitHub repository or on a local project, with the model, budget and network.'
  },
  {
    type: WidgetType.ANTIGRAVITY_TASKS,
    integrationType: IntegrationType.ANTIGRAVITY,
    name: 'Agent Tasks',
    category: 'AI Agents',
    defaultWidth: 10,
    defaultHeight: 9,
    description: 'Every task with its state and what the agent did. Open one to read its summary, answer the agent, stop it or review it.'
  },
  {
    type: WidgetType.ANTIGRAVITY_REVIEW,
    integrationType: IntegrationType.ANTIGRAVITY,
    name: 'Ready for Review',
    category: 'AI Agents',
    defaultWidth: 10,
    defaultHeight: 6,
    description: 'Finished work to accept or reject, stopped work and questions of the agent.'
  },
  {
    type: WidgetType.ANTIGRAVITY_ENVIRONMENTS,
    integrationType: IntegrationType.ANTIGRAVITY,
    name: 'Sandboxes and Computers',
    category: 'AI Agents',
    defaultWidth: 12,
    defaultHeight: 5,
    dataView: 'environments',
    description: 'Cloud sandboxes of the tasks and the computers connected for local work, with their state and size.'
  },
  {
    type: WidgetType.AGENT_OVERVIEW,
    integrationType: IntegrationType.AGENT,
    name: 'Overview',
    category: 'System',
    defaultWidth: 10,
    defaultHeight: 3,
    dataView: 'overview',
    description: 'CPU, memory, disks, load and uptime of the host.'
  },
  {
    type: WidgetType.AGENT_DISKS,
    integrationType: IntegrationType.AGENT,
    name: 'Disks',
    category: 'System',
    defaultWidth: 8,
    defaultHeight: 4,
    dataView: 'disks',
    description: 'File systems of the host, the fullest first.'
  },
  {
    type: WidgetType.AGENT_NETWORK,
    integrationType: IntegrationType.AGENT,
    name: 'Network',
    category: 'System',
    defaultWidth: 6,
    defaultHeight: 3,
    dataView: 'network',
    description: 'Traffic and addresses of each network interface.'
  },
  {
    type: WidgetType.AGENT_CONTAINERS,
    integrationType: IntegrationType.AGENT,
    name: 'Containers',
    category: 'Workloads',
    defaultWidth: 8,
    defaultHeight: 5,
    dataView: 'containers',
    description: 'Docker containers on the host, problems first, with start and stop if the host allows it.'
  },
  {
    type: WidgetType.AGENT_SERVICES,
    integrationType: IntegrationType.AGENT,
    name: 'Services',
    category: 'Workloads',
    defaultWidth: 8,
    defaultHeight: 4,
    dataView: 'services',
    description: 'Failed systemd services, and the ones the host lets HomeLabUI restart.'
  },
  {
    type: WidgetType.AGENT_UPDATES,
    integrationType: IntegrationType.AGENT,
    name: 'Updates',
    category: 'Maintenance',
    defaultWidth: 6,
    defaultHeight: 4,
    dataView: 'updates',
    description: 'Package updates waiting, security updates and whether a reboot is needed.'
  },
  {
    type: WidgetType.AGENT_PROXMOX,
    integrationType: IntegrationType.AGENT,
    name: 'Proxmox VE',
    category: 'System',
    defaultWidth: 10,
    defaultHeight: 3,
    dataView: 'proxmox',
    description: "Version, cluster quorum, nodes online and the node's own services."
  },
  {
    type: WidgetType.AGENT_ZFS,
    integrationType: IntegrationType.AGENT,
    name: 'ZFS Pools',
    category: 'Storage',
    defaultWidth: 8,
    defaultHeight: 4,
    dataView: 'zfs',
    description: "Pools with their health, device errors, fill level and last scrub."
  },
  {
    type: WidgetType.AGENT_DISK_HEALTH,
    integrationType: IntegrationType.AGENT,
    name: 'Disk Health',
    category: 'Storage',
    defaultWidth: 8,
    defaultHeight: 4,
    dataView: 'disk-health',
    description: "SMART health of each physical disk: wear, bad sectors and temperature."
  },
  {
    type: WidgetType.AGENT_INVENTORY,
    integrationType: IntegrationType.AGENT,
    name: 'Inventory',
    category: 'System',
    defaultWidth: 8,
    defaultHeight: 5,
    dataView: 'inventory',
    description: "Hardware, BIOS, system, disks, network cards and the number of installed packages."
  },
  {
    type: WidgetType.AGENT_VULNERABILITIES,
    integrationType: IntegrationType.AGENT,
    name: 'Vulnerabilities',
    category: 'Security',
    defaultWidth: 8,
    defaultHeight: 5,
    dataView: 'vulnerabilities',
    description: "Installed packages with known vulnerabilities that have a fix, the worst first (OSV.dev)."
  },
  {
    type: WidgetType.AGENT_HISTORY,
    integrationType: IntegrationType.AGENT,
    name: 'CPU, Memory and Disk History',
    category: 'History',
    defaultWidth: 8,
    defaultHeight: 4,
    hasHistory: true,
    dataView: 'history',
    description: 'CPU, memory and the fullest disk over time, recorded every 5 minutes.'
  },
  {
    type: WidgetType.GLANCES_HISTORY,
    integrationType: IntegrationType.GLANCES,
    name: 'CPU and Memory History',
    category: 'History',
    defaultWidth: 8,
    defaultHeight: 4,
    hasHistory: true,
    dataView: 'history',
    description: 'CPU and memory over time, recorded every 5 minutes.'
  },
  {
    type: WidgetType.NETDATA_HISTORY,
    integrationType: IntegrationType.NETDATA,
    name: 'CPU and Memory History',
    category: 'History',
    defaultWidth: 8,
    defaultHeight: 4,
    hasHistory: true,
    dataView: 'history',
    description: 'CPU and memory over time, recorded every 5 minutes.'
  },
  {
    type: WidgetType.QBITTORRENT_HISTORY,
    integrationType: IntegrationType.QBITTORRENT,
    name: 'Transfer History',
    category: 'History',
    defaultWidth: 8,
    defaultHeight: 4,
    hasHistory: true,
    dataView: 'history',
    description: 'Transfer speed over time, recorded every 5 minutes.'
  },
  {
    type: WidgetType.PORTAINER_HISTORY,
    integrationType: IntegrationType.PORTAINER,
    name: 'Container History',
    category: 'History',
    defaultWidth: 8,
    defaultHeight: 4,
    hasHistory: true,
    dataView: 'history',
    description: 'Containers over time, recorded every 5 minutes.'
  },
  {
    type: WidgetType.JELLYFIN_HISTORY,
    integrationType: IntegrationType.JELLYFIN,
    name: 'Stream History',
    category: 'History',
    defaultWidth: 8,
    defaultHeight: 4,
    hasHistory: true,
    dataView: 'history',
    description: 'Active streams over time, recorded every 5 minutes.'
  },
  {
    type: WidgetType.HOME_ASSISTANT_OVERVIEW,
    integrationType: IntegrationType.HOME_ASSISTANT,
    name: 'Overview',
    category: 'Status',
    defaultWidth: 10,
    defaultHeight: 3,
    dataView: 'overview',
    description: 'Entities, automations, unavailable entities, updates and version.'
  },
  {
    type: WidgetType.HOME_ASSISTANT_UNAVAILABLE,
    integrationType: IntegrationType.HOME_ASSISTANT,
    name: 'Unavailable Entities',
    category: 'Status',
    defaultWidth: 8,
    defaultHeight: 4,
    dataView: 'unavailable',
    description: 'Entities whose device or service cannot be reached.'
  },
  {
    type: WidgetType.HOME_ASSISTANT_UPDATES,
    integrationType: IntegrationType.HOME_ASSISTANT,
    name: 'Updates',
    category: 'System',
    defaultWidth: 6,
    defaultHeight: 4,
    dataView: 'updates',
    description: 'Available updates for Home Assistant, its add-ons and devices.'
  },
  {
    type: WidgetType.HOME_ASSISTANT_AUTOMATIONS,
    integrationType: IntegrationType.HOME_ASSISTANT,
    name: 'Automations',
    category: 'Automation',
    defaultWidth: 8,
    defaultHeight: 5,
    dataView: 'automations',
    description: 'Automations with their state and last run. Admins can run them or turn them on and off.'
  },
  {
    type: WidgetType.HOME_ASSISTANT_ACTIVITY,
    integrationType: IntegrationType.HOME_ASSISTANT,
    name: 'Recent Activity',
    category: 'Activity',
    defaultWidth: 8,
    defaultHeight: 5,
    dataView: 'activity',
    description: 'The logbook of the last 24 hours, newest first.'
  },
  // Custom Widget
  {
    type: WidgetType.CUSTOM,
    integrationType: IntegrationType.CUSTOM, // Ten widget pojawia się tylko dla customowych integracji
    name: 'Universal Widget (JSON)',
    category: 'Custom',
    defaultWidth: 8,
    defaultHeight: 8,
    description: 'A dynamic widget rendered entirely from JSON configuration.'
  }
];

/** A widget of the app itself: it needs no integration, so it can be added to any dashboard. */
export interface StandaloneWidgetDefinition {
  type: WidgetType;
  name: string;
  description: string;
  category: string;
  icon: string;
  defaultWidth: number;
  defaultHeight: number;
}

export const STANDALONE_WIDGETS: StandaloneWidgetDefinition[] = [
  {
    type: WidgetType.CHECK_IN,
    name: 'APP.CHECK_IN.NAME',
    description: 'APP.CHECK_IN.DESCRIPTION',
    category: 'APP.ADD_WIDGET.BUILT_IN',
    icon: 'pi pi-heart',
    defaultWidth: 7,
    defaultHeight: 8,
  },
];
