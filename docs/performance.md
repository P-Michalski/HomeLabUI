# Performance measurements (November 2026)

How the shared widget cache and the live updates (#77) change the work done by the backend, the integrated services and the browser. Every number below comes from `tools/perf/load-test.mjs`, which anyone can run again (see the end of this page).

## Setup

- **Backend**: Spring Boot 4 on Java 23, PostgreSQL 18 in Docker, on a desktop with 8 logical CPUs and 16 GB RAM (Windows 11). Default settings: connection pool of 10, refresh interval 30 s.
- **Services**: the test lab, a three-node Proxmox 9.2 cluster on the local network, with the real services (Proxmox VE, TrueNAS, Pulse, Scrutiny, Proxmox Backup Server).
- **Dashboard**: "Infrastruktura", 27 widgets of 5 integrations, most of them Proxmox and TrueNAS, which change on almost every refresh.
- **Client**: Node 24 `fetch`, on the same machine as the backend.

## 1. Response time of widget data

`GET /api/widgets/{id}/data` over the 27 widgets, in rounds of at least 81 requests. "Fresh" asks the service every time (`?fresh=true`, as every request did before #77); "shared" may be answered from the 10-second memory.

| Mode | Concurrent | Requests | Mean ms | p50 ms | p95 ms | p99 ms | Requests/s | Errors | Service calls |
|---|---|---|---|---|---|---|---|---|---|
| fresh (asks the service) | 1 | 81 | 74.5 | 55.6 | 188.3 | 239.2 | 13.4 | 0 | 81 |
| fresh (asks the service) | 10 | 81 | 98.5 | 84.4 | 210.3 | 311.3 | 93.6 | 0 | 79 |
| fresh (asks the service) | 50 | 200 | 329.3 | 333.1 | 525.5 | 632.5 | 127.0 | 0 | 175 |
| shared (10 s memory) | 1 | 81 | 5.5 | 4.8 | 10.7 | 14.9 | 177.3 | 0 | 0 |
| shared (10 s memory) | 10 | 81 | 21.7 | 21.4 | 30.8 | 36.5 | 434.9 | 0 | 0 |
| shared (10 s memory) | 50 | 200 | 129.8 | 115.5 | 285.3 | 301.9 | 360.2 | 0 | 0 |

- An answer from memory takes 5.5 ms instead of 74.5 ms (13x faster) and does not touch the service at all.
- With several requests for the same stale widget at once, one call serves them all ("single flight"): 175 service calls for 200 fresh requests at 50 concurrent.
- At 50 concurrent requests the shared mode still spends most of its time on the database (each request checks the widget's owner and the integration permission, with a pool of 10 connections). That is the next thing to optimise if needed, not the services.

## 2. Load on the services and the browser: polling vs live updates

10 browser tabs showing the same dashboard for 120 seconds.

| Model | Requests from browsers | Data received | Calls to the services | Calls per minute |
|---|---|---|---|---|
| Polling, no sharing (before #77) | 1080 | 26087 KiB | 1076 | 538 |
| Polling with shared answers | 1080 | 26101 KiB | 108 | 54 |
| Live updates (660 pushed events) | 20 | 25824 KiB | 108 | 54 |

- **Services**: 10 times fewer calls (538 → 54 per minute). With sharing, the number of calls depends on the number of different widgets, not on the number of tabs or users: 27 sources refreshed every 30 s = 54 calls per minute.
- **Browser and network**: live updates replace 1080 requests with 20 (one stream and one "these are my widgets" call per tab). 420 refreshes found nothing new and were not sent at all.
- **Data volume** stays about the same on this dashboard, because almost all of its widgets (CPU, memory, network charts) change on every refresh. On dashboards of slower-changing services (DNS statistics, backups, disks), the share of refreshes that are not sent is higher.
- **Freshness**: with polling, a change shows up after up to 30 s plus the service's answer time; with live updates it is sent as soon as the refresh that sees it finishes, and problems are pushed right after the background check.

## 3. Live streams

One user opening 30 streams one after another:

- Opening a stream and registering its 27 widgets: mean 19.3 ms, p50 19.9 ms, p95 29.6 ms.
- The server keeps at most 10 streams per user (the oldest are closed), so a script or a forgotten browser cannot open unlimited connections.
- Backend memory (working set) was 415 MB before and 406 MB after: 10 streams with 270 watched widgets make no measurable difference.

## Conclusions

1. The shared cache removes most of the load on homelab services, which are often small (a Raspberry Pi, a NAS): load no longer grows with the number of open tabs and users.
2. Live updates mostly reduce the number of requests and connections and make changes visible sooner; they do not reduce the data volume of dashboards whose widgets change all the time.
3. Under heavy concurrent load, the per-request permission checks in the database are the bottleneck, not the services.

## Running the measurements again

```bash
export HOMELAB_LOGIN=admin HOMELAB_PASSWORD=...           # an administrator (reads /api/live/stats)
node tools/perf/load-test.mjs latency Infrastruktura       # table 1
TABS=10 SECONDS=120 node tools/perf/load-test.mjs refresh Infrastruktura   # table 2 (about 7 minutes)
STREAMS=30 node tools/perf/load-test.mjs streams Infrastruktura            # section 3
```

`HOMELAB_API` points the script at another backend (default `http://localhost:8080/api`). The script signs in once, so the login limit does not get in the way.
