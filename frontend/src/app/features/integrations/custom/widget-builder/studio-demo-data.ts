/**
 * Example answer for Widget Studio. Until a real sample is fetched (or pasted), the canvas, the palette and the field
 * explorer use this, so every ready-made element shows something meaningful and its binding can be seen at work.
 * The fields cover what the ready-made elements and packs point at.
 */
export function studioDemoData(now = Date.now()): Record<string, unknown> {
  return {
    hostname: 'nas.lan',
    version: 'v1.4.2',
    status: 'running',
    running: true,
    protection_enabled: true,
    uptime: 1_382_400,
    cpu_usage: 42.5,
    ram_usage: 63,
    memory: {used: 10_200_000_000, total: 16_000_000_000},
    free_bytes: 1_840_000_000_000,
    temperature: 47,
    num_dns_queries: 128_734,
    num_blocked_filtering: 23_410,
    avg_processing_time: 3.4,
    dns_addresses: '192.168.1.10:53',
    last_backup: new Date(now - 5 * 3600_000).toISOString(),
    backup_age_hours: 5,
    fan_speed: 60,
    profile: 'balanced',
    target_temp: 21.5,
    backups: [
      {id: 'b-1204', name: 'Daily – 4 Dec 02:00'},
      {id: 'b-1203', name: 'Daily – 3 Dec 02:00'},
      {id: 'b-1130', name: 'Weekly – 30 Nov'}
    ],
    traffic: [12.4, 18.1, 15.3, 22.8, 30.2, 27.5, 24.1, 35.6, 41.2, 38.4, 33.9, 45.1],
    services: [
      {name: 'Jellyfin', status: 'online', latency: 24},
      {name: 'Nextcloud', status: 'online', latency: 61},
      {name: 'Home Assistant', status: 'degraded', latency: 220},
      {name: 'Pi-hole', status: 'online', latency: 8},
      {name: 'Gitea', status: 'offline', latency: null}
    ],
    containers: [
      {name: 'jellyfin', state: 'running', cpu: 12.4, memory: 812_000_000},
      {name: 'nextcloud', state: 'running', cpu: 4.1, memory: 420_000_000},
      {name: 'postgres', state: 'running', cpu: 2.2, memory: 310_000_000},
      {name: 'immich', state: 'running', cpu: 18.9, memory: 1_420_000_000},
      {name: 'gitea', state: 'exited', cpu: 0, memory: 0},
      {name: 'redis', state: 'running', cpu: 0.6, memory: 52_000_000},
      {name: 'traefik', state: 'running', cpu: 1.3, memory: 64_000_000},
      {name: 'backup', state: 'paused', cpu: 0, memory: 21_000_000},
      {name: 'grafana', state: 'running', cpu: 3.5, memory: 180_000_000},
      {name: 'prometheus', state: 'running', cpu: 6.8, memory: 640_000_000}
    ],
    disks: [
      {name: 'sda', used_percent: 71.2, temp: 38, health: 'ok'},
      {name: 'sdb', used_percent: 48.9, temp: 36, health: 'ok'},
      {name: 'sdc', used_percent: 92.4, temp: 44, health: 'warning'},
      {name: 'nvme0', used_percent: 33.0, temp: 51, health: 'ok'}
    ],
    storage: [
      {name: 'Media', bytes: 4_200_000_000_000},
      {name: 'Backups', bytes: 1_600_000_000_000},
      {name: 'Photos', bytes: 900_000_000_000},
      {name: 'Other', bytes: 300_000_000_000}
    ],
    top_clients: [
      {client: 'laptop', queries: 18_230},
      {client: 'tv', queries: 9_410},
      {client: 'phone', queries: 12_002},
      {client: 'nas', queries: 4_120},
      {client: 'printer', queries: 830},
      {client: 'tablet', queries: 6_540}
    ]
  };
}
