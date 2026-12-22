# Integration notes

Working notes for the future user documentation and connection guides. Add setup requirements, surprises and known limitations here as they are found.

The add integration form shows each section to the user. After editing this file, run `npm run integration-help` in `frontend` to update the form. Bullets starting with "Developed and tested against" stay out of the form.

## All integrations

- Only administrators can add, edit, test or delete integrations. Other accounts, made on the Users page or with an invitation, can only use the integrations they are given.
- Integrations are managed in the dashboard: **Edit → Integrations**.
- The URL must start with `http://` or `https://` and include the port when the service does not use the default one.
- Passwords, tokens and API keys are never shown again after saving. Leaving a secret field empty while editing keeps the stored value.
- Changing the login method does not carry the old secret over, so a new one must be entered.
- The integration type cannot be changed after creation, because widgets depend on it.
- Deleting an integration also deletes every widget that uses it, including widgets on other users' dashboards.
- **Ignore certificate errors** is needed for services with self-signed certificates.

## Proxmox VE

### Connection

- URL format: `https://<node-ip>:8006`.
- Authentication uses an API token: a **Token ID** in the form `user@realm!tokenname` and its **Secret**.
- Proxmox uses a self-signed certificate by default, so **Ignore certificate errors** is selected automatically for this integration type.

### Required permissions

A token created with privilege separation only gets the privileges that both the token and its user have. Without further setup the token can only read the Proxmox version and node names, and other requests fail with `403 Permission check failed`.

Read access, required by all widgets:

```bash
pveum acl modify / --tokens 'root@pam!HomeLabUI' --roles PVEAuditor
```

Or in the web interface: **Datacenter → Permissions → Add → API Token Permission**, with Path `/`, the token, Role `PVEAuditor`, and **Propagate** enabled.

`root@pam` already has every privilege, so a role on the token is enough. For a token of a dedicated user, give the same roles to the user as well. Otherwise requests still fail with `403 Permission check failed (/, Sys.Audit)`, even though the token has the role:

```bash
pveum acl modify / --users 'homelabui@pve' --roles PVEAuditor
pveum acl modify / --tokens 'homelabui@pve!dashboard' --roles PVEAuditor
```

`PVEAuditor` is enough for every widget except these two:

- **Cluster Log** needs `Sys.Syslog`. Without it Proxmox answers with an empty log instead of an error, so the widget simply shows no entries.
- **Pending Updates** needs `Sys.Modify`, and shows each node as unavailable without it. `Sys.Modify` also allows changing node settings such as the network configuration, so only grant it if the widget is worth that.

```bash
pveum role add HomeLabUILogs --privs "Sys.Syslog"
pveum acl modify / --tokens 'root@pam!HomeLabUI' --roles HomeLabUILogs
```

Starting and stopping virtual machines and containers also needs `VM.PowerMgmt`:

```bash
pveum role add HomeLabUIPower --privs "VM.PowerMgmt"
pveum acl modify / --tokens 'root@pam!HomeLabUI' --roles HomeLabUIPower
```

Checked on Proxmox VE 9.2 with a dedicated user and a token that only had `PVEAuditor`. Every other widget returned its data, including node and guest statistics, disks, services, network, snapshots, guest configuration, backups, ZFS and High Availability.

### Choosing a node or guest

Widgets for a node or guest start empty. Choose the item with **Edit → gear icon** on the widget. Node Disks, Node Services and Node Network can show several nodes at once. The history range of the statistics widgets is set there too.

### Clusters

- Any node can answer for the whole cluster, so one address is enough to see every node.
- Add the other nodes under **Other cluster nodes**, one address per line, so widgets keep working when the first node is down.
- **Test Connection** checks every listed address and fails if any of them is unreachable.
- After a node stops responding, the first request can take about 5 seconds. Later requests go straight to a working node.

### Limitations

- Ceph is not supported yet.
- Templates are not listed as virtual machines.
- Recent Tasks hides routine entries such as package list updates and console sessions.

## TrueNAS

Written against TrueNAS 27.0.0-RC.1. Older versions are not supported.

### Connection

- The API is JSON-RPC over a WebSocket at `wss://<host>/api/current`.
- The address must use `https://`. The app refuses anything else before connecting, because TrueNAS documents that it revokes an API key received over an unencrypted connection. This was deliberately not tested.
- TrueNAS ships with a self-signed certificate, so **Ignore certificate errors** is needed unless a trusted certificate was installed.
- Create the API key under **Credentials → Users → API Keys**.

### Permissions

So far only tested with a key belonging to a full administrator. Confirm the minimum role before documenting it for users.

### Limitations

- TrueNAS 27 does not expose SMART data or drive wear through its API, so remaining drive life cannot be shown. **Disk Health** shows pool status, read, write and checksum errors, and temperatures instead.
- The pool, dataset, share, app, VM and task widgets were checked against an empty test system, with their parsing based on the API schema. Check them again on a system that has this data.

## Nextcloud

- Sign in with an administrator account and an app password from **Personal settings → Security → Devices & sessions**. The server information used by most widgets is limited to administrators.
- The address needs to be listed in the `trusted_domains` setting of Nextcloud, otherwise it refuses the request.
- Notifications are those of the account used for the integration.
- Developed and tested against Nextcloud 34 in a local container.

## Immich

- Create the API key in **Account Settings → API Keys**, signed in as an administrator. Server statistics are limited to administrators.
- The key needs permission to read server information, jobs, albums and libraries. Testing used a key with all permissions.
- Albums are those of the account that owns the key.
- Developed and tested against Immich 3.3 in a local container, with machine learning turned off.

## Syncthing

- The API key is under **Actions → Settings → General** in the Syncthing web interface.
- Use the address of the web interface, by default port 8384. It only listens on localhost until **GUI Listen Address** is changed.
- Syncthing installed from the official container image cannot update itself, so the Version widget says that updates come from the image.
- Developed and tested against Syncthing 2.1 in two local containers connected to each other.

## Nginx Proxy Manager

- Use the address of the admin interface, by default port 81, with the email and password of an account. The API has no separate keys.
- Consider a dedicated account, because the password is what gets stored. Testing used an administrator.
- The app signs in once and reuses the token until shortly before it expires.
- Developed and tested against Nginx Proxy Manager 2.16 in a local container, with a custom certificate. Let's Encrypt certificates were not tested.

## Pulse

- Create the API token under **Settings → API** in Pulse. The widgets need permission to read monitoring data. Testing used a token with all permissions.
- The `API_TOKEN` environment variable did not authorize requests on Pulse 6.7 in testing, so use a token created in the interface.
- Developed and tested against Pulse 6.7 in a local container, with one real host reported by `pulse-agent`, including an offline alert. Virtual machines, containers and storage were not available in that setup, so they still need checking against a real installation.

## Glances

- Run Glances in web server mode (`glances -w`) and use its address, by default port 61208. Version 4 of the API is required.
- Choose **None** unless Glances was started with `--password`, in which case choose **Basic Auth**. Basic Auth was not tested.
- The Containers widget needs Glances to have access to the Docker socket.
- Sensors depend on the hardware and were empty in the container used for testing, so that widget is only covered by its empty state.
- Developed and tested against Glances 4.5 in a local container.

## Traefik

- The integration reads the Traefik API, which has to be enabled with `--api`. Use an address that exposes it: port 8080 with `--api.insecure=true`, or a router for `api@internal`.
- Choose **Basic Auth** when the API sits behind a Basic Auth middleware. Basic Auth was not tested.
- Traefik's own API and dashboard routes are hidden from the lists.
- Developed and tested against Traefik 3.7 in a local container, with the file provider.

## Prometheus

- Use the address of the Prometheus server, by default port 9090.
- Choose **Basic Auth** when Prometheus or a proxy in front of it requires a login. Basic Auth was not tested.
- Developed and tested against Prometheus 3.16 in a local container, with one working target, one broken target and a firing alert.

## Gitea

- Create the access token under **Settings → Applications**. It needs read access to repositories, issues, notifications and the user. Testing used a token with all scopes.
- Repositories, issues and notifications are those visible to the account that owns the token.
- Developed and tested against Gitea 28.3 in a local container. Forgejo uses a similar API but was not tested.

## Sonarr, Radarr and Lidarr

- The API key is under **Settings → General → Security**. Use the address of the web interface, by default port 8989 for Sonarr, 7878 for Radarr and 8686 for Lidarr.
- Sonarr, Radarr and Lidarr are separate integration types, so each instance is added on its own.
- Library widgets show at most 200 rows, and the total above them counts everything.
- Developed and tested against Sonarr 4.0 and Radarr 6.4 in local containers, with one real series and one movie. Lidarr was tested at version 3.1 with one real artist. No download client was connected to any of them, so the Download Queue widget has only been seen empty.

## qBittorrent

- Enable the Web UI and use its address with the same username and password. The API has no separate keys.
- The port in the address must be the port qBittorrent itself listens on. With a different port published by Docker, for example `18090:8090`, qBittorrent refuses the sign-in with the correct password. Publish the same port on both sides and set `WEBUI_PORT` to match.
- qBittorrent temporarily bans an address after repeated failed sign-ins.
- The app signs in once and reuses the session until qBittorrent stops accepting it.
- Developed and tested against qBittorrent 5.3 in a local container, with torrents that had no peers. Active transfers and the error state were only covered by unit tests.

## Pi-hole

- Version 6 of Pi-hole is required. Use the address of its web interface, without `/admin`, and the web interface password.
- With two-factor authentication turned on, use an application password from **Settings → Web interface / API** instead.
- Pi-hole allows a limited number of sessions, so the app signs in once and reuses the session. Testing a connection closes its session afterwards.
- Developed and tested against Pi-hole 6.5 in a local container, with real queries and a blocked domain. Installations without a password were not tested.

## Jellyfin

- Create the API key under **Dashboard → API Keys**. Use the address of the web interface, by default port 8096.
- Jellyfin only accepted the key as `Authorization: MediaBrowser Token="..."` when tested. `Bearer` and the older `X-Emby-Token` and `X-MediaBrowser-Token` headers were refused.
- Developed and tested against Jellyfin 12.4 in a local container, with one real movie and a reported playback session. Emby was not tested.

## Portainer

- Create the API key under **My account → Access tokens**. Use the address of Portainer, by default port 9000 or 9443.
- Environment, stack and container lists depend on what the account behind the key can see. Testing used an administrator.
- Counts come from Portainer's snapshots, which it refreshes every few minutes, so they can lag behind the Containers widget.
- Containers are read from local Docker and Docker agent environments. Edge and Kubernetes environments are listed but their containers are not.
- Developed and tested against Portainer CE 2.45 in a local container, with one Docker environment and one stack.

## Ollama

- Use the address of the Ollama API, by default port 11434. Ollama only listens on localhost until `OLLAMA_HOST` is set, for example to `0.0.0.0`.
- Ollama has no login of its own. Choose **Basic Auth** only when a proxy in front of it requires one. Basic Auth was not tested.
- Developed and tested against Ollama 0.40 in a local container, with one embedding model on the CPU. GPU use was only covered by unit tests.

## Transmission

- Use the address of the web interface, by default port 9091, without `/transmission/web`. The default RPC path `/transmission/rpc` is assumed.
- Choose **Basic Auth** with the RPC username and password, or **None** when authentication is turned off. Only Basic Auth was tested.
- Transmission can refuse requests from addresses outside its RPC whitelist or hosts outside its host whitelist, so the app's address may need adding there.
- Developed and tested against Transmission 4.1 in a local container, with torrents that had no peers. Active transfers and the error state were only covered by unit tests.

## SABnzbd

- The API key is under **Config → General → Security**. Use the address of the web interface, by default port 8080.
- SABnzbd only accepts the key as the `apikey` query parameter, so it can appear in the logs of a proxy in front of SABnzbd.
- SABnzbd can refuse addresses that are not on its host whitelist, under **Config → Special**.
- Developed and tested against SABnzbd 5.1 in a local container, without a Usenet server, so no download really ran.

## Prowlarr

- The API key is under **Settings → General → Security**. Use the address of the web interface, by default port 9696.
- Developed and tested against Prowlarr 2.7 in a local container, with a small stand-in Newznab indexer and a connected Lidarr. Real indexers and failed queries were not tested.

## Netdata

- Use the address of the Netdata agent, by default port 19999.
- Netdata has no login by default. Choose **Basic Auth** only when a proxy in front of it requires one. Basic Auth was not tested.
- Each integration reads one agent. The other nodes of a Netdata parent are not listed.
- Developed and tested against Netdata 2.12 in a local container. No alarm was active during testing, so the alarm list is only covered by unit tests.

## Alertmanager

- Use the address of Alertmanager, by default port 9093.
- Choose **Basic Auth** when Alertmanager or a proxy in front of it requires a login. Basic Auth was not tested.
- Developed and tested against Alertmanager 0.35 in a local container, with real alerts and a silence sent through its API.

## What's Up Docker

- Use the address of the WUD interface, by default port 3000, with the username and password set in `WUD_AUTH_ADMIN_USER` and `WUD_AUTH_ADMIN_PASSWORD`. WUD 9 refuses to start without an administrator.
- WUD only compares version tags by default. Images tagged `latest` show no update unless digest watching is turned on.
- Developed and tested against WUD 9.8 in a local container, with a real outdated image.

## Technitium DNS

- Create the API token under the user menu in the top right corner, **Create API Token**. Use the address of the web console, by default port 5380.
- A wrong token still gets an HTTP 200 answer from Technitium, with the error in the response body.
- Statistics cover the last hour, the default period of Technitium's own dashboard. The daily figures left out queries from the current hour when tested.
- Developed and tested against Technitium DNS 15.6 in a local container, with real DNS queries. Blocked queries did not appear in that setup, so Top Blocked was only seen empty.

## Gotify

- Create a **client** token under **Clients** in the web interface, not an application token. Application tokens can only send messages.
- Message counts cover the newest 100 messages.
- Developed and tested against Gotify 3.1 in a local container, with real messages from two applications.

## Changedetection.io

- The API key is under **Settings → API**. Use the address of the web interface, by default port 5000.
- Changedetection.io refuses to check addresses on private networks unless `ALLOW_IANA_RESTRICTED_ADDRESSES=true` is set. Local services then appear under **Failing Sites**.
- Developed and tested against Changedetection.io 0.70 in a local container, with a real detected change and a site that could not be reached.

## Miniflux

- Create the API key under **Settings → API Keys**. Use the address of the web interface, without `/v1`.
- Feeds and articles are those of the account that owns the key.
- Developed and tested against Miniflux 2.3 in a local container, with two real feeds. A failing feed was only covered by unit tests.

## Audiobookshelf

- Create the API key under **Settings → API Keys**, for an administrator account. Listening sessions are limited to administrators.
- Use the address of the web interface. In a container it listens on port 80 by default.
- Developed and tested against Audiobookshelf 2.37 in a local container, with one audiobook and an open listening session. Podcast libraries were only covered by unit tests.

## Navidrome

- Sign in with a Navidrome username and password. The integration uses the Subsonic API, which has no separate keys.
- The password itself is not sent. Each request carries a salted MD5 token, the method the Subsonic protocol defines.
- Album totals count an album once per artist, because the protocol has no overall count.
- Developed and tested against Navidrome 0.64 in a local container, with generated tracks and a real now playing entry. Other Subsonic servers were not tested.

## n8n

- Create the API key under **Settings → n8n API**. The key needs permission to read workflows and executions. Testing used a key with every scope.
- Recent run counts cover the latest 50 runs.
- Developed and tested against n8n 2.46 in a local container, with real active workflows, a successful run and failed runs.

## UpSnap

- Sign in with an UpSnap username or email and password. UpSnap is built on PocketBase, which has no API keys. Both regular UpSnap accounts and administrator accounts work.
- A regular account sees only the devices it has the **read** permission for in UpSnap, and can wake or shut down only the devices it has the **power** permission for. A separate account with just those devices is safer than the administrator login.
- Use the address of the UpSnap web interface, port 8090 by default.
- **Shut down**, **Reboot** and **Sleep** are offered only for devices that have a shutdown command or Sleep-on-LAN set up in UpSnap. **Wake** sends the Wake-on-LAN packet from the UpSnap server, so UpSnap must be in the same network as the device.
- UpSnap marks a device as online when it answers ping. A device that is switched off on purpose is not a problem, so offline devices do not appear in the problem log.
- Developed and tested against UpSnap 5.7.3 in a local container, with a regular account and an administrator, a device that answers ping and one that does not. Waking and shutting down were tested with a harmless shutdown command, not on a real machine. Also checked against UpSnap 5.7.3 in the test lab, watching 13 real hosts (Proxmox nodes, containers and virtual machines) with port checks.

## Speedtest Tracker

- Create an API token on Speedtest Tracker's **API Tokens** page (`/admin/api-tokens`) and choose **API Token** as the login method. The token needs **Read results**; the **Run test** button also needs **Run speedtest**.
- Use the address of the Speedtest Tracker web interface. The LinuxServer image listens on port 80 inside the container.
- Speeds are shown in megabits per second, as Speedtest Tracker reports them in its `*_bits` fields.
- Only the newest test counts for the problem log: a failed test is an error, and a test below the thresholds set in Speedtest Tracker is a warning. Older failures stay in the **Recent Tests** list.
- A test uses the whole connection for about half a minute, so **Run test** asks first.
- Developed and tested against Speedtest Tracker 1.15 (LinuxServer image) in the test lab, with real Ookla tests.

## Scrutiny

- Use the address of the Scrutiny web interface (the hub, port 8080 by default). Scrutiny has no login of its own: choose **None**, or **Basic Auth** when a reverse proxy in front of it asks for one.
- Disks appear once a Scrutiny collector has sent their SMART data. The disk list and the problem log show disks that failed either the drive's own SMART check or Scrutiny's stricter thresholds; archived disks are left out.
- **Disk Details** shows the failing SMART attributes of one disk and the ones Scrutiny marks as critical.
- Developed and tested against Scrutiny 0.10 (web image with InfluxDB 2.7) in the test lab. The lab containers have no real disks, so the SMART data of the Proxmox nodes' disks was read with `smartctl --json` and sent the way the collector does, plus one copy marked as failing.

## Proxmox Backup Server

- Create an API token under **Configuration → Access Control → API Token** and give it the **Audit** role on `/` under **Permissions**. Choose **API Token** as the login method and enter the full token ID, such as `admin@pbs!homelabui`, and its secret.
- The **Garbage collection** and **Verify** buttons need more than Audit: the **DatastoreAdmin** role on the datastore (or `/`). Without it PBS refuses them and the widget says so.
- Use the address with port 8007, such as `https://pbs.lan:8007`. PBS uses a self-signed certificate by default, so **Ignore TLS errors** is turned on for this type.
- The problem log shows tasks that failed in the last 24 hours, datastores that report an error or are over 90% full, and backup groups without a backup for a week.
- Developed and tested against Proxmox Backup Server 4.2 (community Docker image `ayufan/proxmox-backup-server`) in the test lab, with real backups made by `proxmox-backup-client` 4.2, a verify and a garbage collection.

## UniFi Network

- Sign in with a local UniFi account (not a ui.com account). A self-hosted Network Application is reached at port 8443, such as `https://unifi.lan:8443`; a UniFi OS console (UDM, Cloud Key Gen2+, UniFi OS Server) at its own address. The integration tries the self-hosted sign-in (`/api/login`) first and then the UniFi OS one (`/api/auth/login` and `/proxy/network`).
- Both use self-signed certificates by default, so **Ignore TLS errors** is turned on for this type.
- A **View Only** local account is enough for the widgets. The **Restart** button on devices needs an administrator.
- The integration reads the `default` site. Another site can be chosen with a `site` entry in the integration's settings.
- Devices that are adopted but offline, or that missed their heartbeat, are errors in the problem log. Devices waiting for adoption are not.
- Network 10 no longer has the alarm and event lists of older versions, so they are not shown.
- Developed and tested against UniFi Network Application 10.6.109 (LinuxServer image, MongoDB 4.4) in the test lab, with a local administrator. The lab has no UniFi devices or clients, so device and client data were checked with unit tests built on the controller's documented fields. The UniFi OS sign-in was not tested.

## NUT (Network UPS Tools)

- The address is the NUT server (`upsd`) in the form `nut://<host>:3493`, such as `nut://192.168.1.10:3493`. NUT has its own text protocol over TCP, not HTTP, so `http://` addresses are refused for this type.
- Reading a NUT server needs no login, so there is nothing to enter. `upsd` decides who may connect: add a `LISTEN` line for the address the dashboard reaches (by default it listens only on localhost) and allow port 3493 in the firewall.
- The integration only reads. It never sends commands to a UPS, so it cannot switch anything off.
- **UPS List** shows every UPS of the server. **UPS** shows one, chosen under **Edit → gear icon**. **Battery and Load History** charts the charge and load of each UPS, recorded every 5 minutes.
- The problem log shows a UPS running on battery (an error when the battery is also low), a low battery, a battery that needs replacing, overload, a forced shutdown and output switched off.
- Developed and tested against NUT 2.8.1 (Debian package) in the test lab, with two simulated UPS units (`dummy-ups` driver): one that keeps going through a power cut and back, one that reports a worn battery.

## Healthchecks

- Create an API key under **Project Settings → API Access** and choose **API Key** as the login method. The key is sent in the `X-Api-Key` header.
- The **read-only** key is enough for the widgets. The **Pause** and **Resume** buttons need the full key.
- Use the address of the instance, such as `https://healthchecks.lan` or `https://healthchecks.io` for the hosted service.
- A check's UUID is its ping address: anyone who knows it can ping the check and hide a failing job. The integration therefore never sends the UUIDs or ping URLs to the browser; checks are identified by a one-way hash of the UUID.
- The problem log shows late checks as warnings and checks that are down as errors.
- Developed and tested against Healthchecks 3 (official Docker image `healthchecks/healthchecks`) in the test lab, with both kinds of key and checks that are up, late, down, new and paused.

## Paperless-ngx

- Create an API token in Paperless under **My Profile → API Auth Token** (or the admin page under **Auth Token**) and choose **API Token** as the login method. Paste only the token; the integration sends it as `Authorization: Token ...`.
- Use the address of Paperless, such as `http://paperless.lan:8000`. The integration does not ask for an API version: Paperless 3 only accepts its newest ones, and the fields the widgets use are the same in every version.
- **Inbox** lists the documents that still carry an inbox tag. **Done** removes every inbox tag from the document and needs the right to change documents. **Consumption** lists the files Paperless is adding or could not add; **Dismiss** removes a task from the list, as in Paperless itself.
- Document contents are never read: the lists ask Paperless for shortened content and drop it.
- The problem log shows files that could not be added until they are dismissed.
- Developed and tested against Paperless-ngx 3.4.2 (API version 10, official Docker image with Redis and SQLite) in the test lab, with text documents, tags, correspondents and a broken PDF.

## Jellyseerr / Seerr

- Works with Jellyseerr, with Seerr (the project that replaced Jellyseerr and Overseerr in 2025) and with Overseerr, which share the API.
- Copy the API key from **Settings → General → API Key** and choose **API Key** as the login method. The key acts as the administrator, so the **Approve** and **Decline** buttons work with it.
- Use the address of the server, such as `http://jellyseerr.lan:5055`.
- Requests name their title only by its TMDB number, so the integration looks titles up once and remembers them.
- The e-mail addresses of the people who asked are never passed on, only their display names.
- The problem log shows requests that were approved but could not be sent to Radarr or Sonarr.
- Developed and tested against Seerr 3.5.2 (`ghcr.io/seerr-team/seerr`) connected to Jellyfin in the test lab, with requests from the administrator and from a user whose requests need approval. The old `fallenbagel/jellyseerr` image reports itself as deprecated (2.7.3).

## Docker Engine

- Reads one Docker host directly, without Portainer. Docker only offers its API on TCP safely with TLS and a client certificate, on port 2376: use `https://<host>:2376` and choose **Client Certificate (TLS)**.
- Paste the three PEM files from Docker's TLS setup: the CA (`ca.pem`), the client certificate (`cert.pem`) and the client key (`key.pem`). The key may be PKCS#8 (`BEGIN PRIVATE KEY`, RSA or EC) or PKCS#1 RSA (`BEGIN RSA PRIVATE KEY`). An EC key in the older format can be converted with `openssl pkcs8 -topk8 -nocrypt -in key.pem`. Keys protected with a password are not supported.
- The key is stored encrypted, like every other secret, and is never sent back to the browser.
- The server certificate must name the address used, for example `subjectAltName=IP:192.168.1.10`. **Ignore TLS errors** stops checking the server certificate but still sends the client certificate.
- Plain `http://<host>:2375` (login method **None**) also works, but then anyone on the network controls the host. Use it only on a trusted network.
- The **Start**, **Stop** and **Restart** buttons call the Engine API with the checked container ID.
- The problem log shows containers that stopped with an error code, are unhealthy, restarting or dead. A container that stopped cleanly (exit code 0) is not a problem.
- The host and its containers appear on the homelab map, under the machine the address points to.
- Developed and tested against Docker Engine 26.1.5 (API 1.45, Debian package) in the test lab, with TLS on port 2376, a CA, a server certificate with the IP address and an EC client key.

## authentik

- Create a token under **Directory → Tokens and App passwords** with the intent **API Token**, for a user who may view users, events, applications and outposts (an administrator, or a role with those view permissions). Choose **API Token** as the login method.
- Use the address of authentik, such as `https://auth.lan` (or `http://<host>:9000`).
- Only the user, action, address and place of a sign-in are shown. Event details are not passed on.
- The problem log shows three or more failed sign-ins for one user within an hour (a warning) and outposts that have not checked in for ten minutes (an error).
- Failed background tasks are counted on authentik 2025.8 and later; older versions have no task API and leave the tile out.
- Developed and tested against authentik 2026.8.5 (official image with PostgreSQL) in the test lab, with users, applications, the embedded outpost and real successful and failed sign-ins through the default authentication flow.

## Grafana

- Create a service account under **Administration → Users and access → Service accounts** with the **Viewer** role, add a token to it, and choose **Service Account Token** as the login method.
- Use the address of Grafana, such as `http://<host>:3000`.
- **Alert Rules** lists the rules of Grafana's own alerting (not alerts of a separate Prometheus or Alertmanager). A firing rule goes to the problem log as an error when its `severity` label is `critical`, `high`, `error`, `page` or `p1`, and as a warning otherwise. A rule that cannot be evaluated is a warning too.
- **Datasources** runs Grafana's health check of each datasource. A failing one is a warning in the problem log. Datasource addresses and credentials are never passed on; types without a health check are shown as such.
- Grafana checks for its own new versions (the `check_for_updates` setting, on by default). The update center shows that version, with instructions to update the container image; it cannot install it.
- Developed and tested against Grafana 13.0.2 (official image) in the test lab, with a Prometheus datasource, a broken Loki datasource, two dashboards and an alert rule that always fires.

## Vaultwarden

- Enter the **admin token** (`ADMIN_TOKEN` of the server) in the single **Admin token** field. The admin panel has no API keys; the integration signs in like the panel and keeps the session for 20 minutes, because Vaultwarden allows only a few admin sign-ins every five minutes. When the panel is turned off (no `ADMIN_TOKEN`), the integration cannot work.
- With an Argon2 hash in `ADMIN_TOKEN`, enter the plain token, not the hash.
- Use the address of Vaultwarden, such as `https://vault.lan`. Some setups block `/admin` from outside the local network; the integration needs to reach it.
- The admin API also returns users' encrypted vault keys. Only the name, e-mail, status, two-step login, last activity and organization count are read; the keys and the diagnostics page (which shows the server configuration) are never read or passed on.
- The problem log warns about active accounts without two-step login.
- Vaultwarden does not report newer versions to the admin API without contacting GitHub from the diagnostics page, so the update center has no entry for it. A container watcher such as What's Up Docker shows a new image.
- Developed and tested against Vaultwarden 1.37.5 (official image with SQLite) in the test lab, with one active user with two-step login, one without, and one invited user.

## Frigate

- Frigate serves its API on two ports. Port **5000** has no login and is meant for the local network; choose **None (port 5000)** and use `http://<host>:5000`. Port **8971** needs a Frigate user; choose **Username and Password (port 8971)** and use `https://<host>:8971` (Frigate's certificate is self-signed, so tick **Ignore TLS errors**). A viewer user is enough.
- **Cameras** shows each camera's frame rate against the expected one and, from Frigate 0.17, its connection quality. A camera without frames is an error in the problem log, and a poor connection a warning. Cameras turned off in Frigate are not listed.
- **Detections** lists the last 25 tracked objects. Snapshots and clips stay in Frigate; only whether they exist is passed on. **Detections today** counts up to 500 and then shows `500+`.
- The problem log also takes Frigate's own warnings from the overview: inference slower than 100 ms, too little shared memory (`shm_size`), and recordings storage at 90% or more.
- Frigate checks for its own new versions (`telemetry.version_check`, on by default). The update center shows that version with instructions to update the container image; it cannot install it.
- Developed and tested against Frigate 0.18.2 (official image, CPU detector) in the test lab, with one camera fed from a looped test video with people, and one camera pointed at an address with no stream.

## MQTT broker

- The address is `mqtt://<host>:1883`, or `mqtts://<host>:8883` for TLS. The integration speaks MQTT 3.1.1 itself; choose **Username and Password** for a broker with logins (the password is sent in the MQTT CONNECT packet, so use `mqtts://` outside a trusted network) or **None** for an anonymous one.
- Each refresh opens a session of about two seconds, subscribes to `$SYS/#` and `#`, and closes. It never publishes. One session serves all widgets of the broker for 15 seconds. The account needs read access to `#` and `$SYS/#`; with an ACL that denies a topic, the broker simply sends nothing for it.
- **Overview** reads the broker's `$SYS` topics. Mosquitto publishes them all; other brokers publish fewer or none, and the tiles they lack are left out.
- **Devices** finds retained messages on availability topics (`…/availability`, `…/available`, `…/status`, `…/LWT`, `…/connected`, `…/online`, and `…/state` only with `online`/`offline`) whose value is `online`/`offline`, `connected`/`disconnected` or `true`/`false`, also inside JSON such as Zigbee2MQTT's `{"state":"offline"}`. Devices usually set these as their last will, so a device that dropped off still shows as offline. Each offline device is a warning in the problem log.
- **Retained Topics** lists up to 300 topics with a retained message and the first 120 characters of a text value. Binary values are not shown. Only the first 512 bytes of each message are kept in memory.
- MQTT has no way to report newer broker versions, so the update center has no entry for it.
- Developed and tested against Mosquitto 2 in the test lab, with Frigate publishing its state to it.

## Headscale

- Create an API key on the server with `headscale apikeys create --expiration 365d` and choose **API Key** as the login method. Use the address of Headscale, such as `http://<host>:8080` (the `server_url` clients use).
- **Nodes** lists every node with its user, Tailscale address, last contact and key expiry. Machine, node and disco keys in the answer are never read.
- The problem log shows keys that have expired (an error: the node is cut off until it logs in again), keys that expire within a week, and offline nodes that have tags. Untagged nodes are usually laptops and phones, which go offline all the time; tagged nodes are usually servers.
- From Headscale 0.27 on, tagged nodes belong to the pseudo-user `tagged-devices` instead of the user who registered them, and tags need `tagOwners` in the policy file.
- Headscale does not know client versions, so client updates cannot be shown. Headscale itself has no API for its own new versions either.
- Developed and tested against Headscale 0.29.7 in the test lab, with three Tailscale clients (userspace networking) in two users, one of them stopped.

## Tailscale

- Create an API access token in the Tailscale admin console under **Settings → Keys** and choose **API Access Token** as the login method. The address is `https://api.tailscale.com`; the integration reads the tailnet of the token (`-`).
- **Devices** shows the same as Headscale's **Nodes**, plus the operating system, client version, whether the device waits for approval, and whether a client update is available.
- Devices with an available client update are listed in the update center, with instructions; the API cannot update devices.
- Written against Tailscale's published API (v2, `devices?fields=all`) and tested with answer shapes from its documentation. The test lab runs Headscale, not a tailscale.com account.

## WireGuard (wg-easy)

- WireGuard itself has no network API, so the integration reads [wg-easy](https://github.com/wg-easy/wg-easy), the common web interface for a WireGuard server. Use the address of its web interface, such as `http://<host>:51821`.
- wg-easy 15: choose **Username and Password** with the admin account; it is sent as Basic Auth. wg-easy 14 has only a password: enter any username and the password. The integration finds out which version it talks to on the first call.
- **Clients** shows each client's address, whether it is connected (a handshake in the last three minutes), the last handshake and traffic. Users with the execute permission can disable and enable a client after a confirmation. Private keys, pre-shared keys and the client hook scripts (`PostUp` and so on) are never read.
- An expired client that is still enabled is a warning in the problem log.
- wg-easy 15 checks for its own new versions; the update center shows that version with instructions to update the container image.
- Developed and tested against wg-easy 15.5.0 in an unprivileged Proxmox LXC container (kernel WireGuard), with four clients, one of them connected from a second container, one disabled and one expired.

## Backrest

- [Backrest](https://github.com/garethgeorge/backrest) is a web interface for restic. Use the address of its web interface, by default port 9898.
- Choose **None** while Backrest has no users (it then asks nobody to sign in), and **Username and Password** once users are added under **Settings → Users**; they are sent as Basic Auth.
- **Backup Plans** lists every plan with its schedule and the result of its last backup, failing ones first. Users with the execute permission can start a backup of a plan with **Back up now**. Backrest answers only when the backup ends, so a long backup keeps running after the button returns.
- A plan whose last backup failed is an error in the problem log, one that finished with warnings is a warning.
- Repository passwords and the paths being backed up are never sent to the browser.
- Backrest does not report its own version or new releases through its API, so there is no update information for it.
- Developed and tested against Backrest 1.x in a Docker container (an unprivileged Proxmox LXC container), with a local restic repository and a plan backing up the container's stack configuration every six hours.

## Beszel

- [Beszel](https://github.com/henrygd/beszel) is a light server monitor: a hub collects CPU, memory, disk and container use from small agents on each machine. Use the address of the hub, by default port 8090.
- Choose **Email and Password** with a Beszel user. The integration sees only the systems shared with that user; an admin user sees all of them. The session is reused until the hub refuses it, then the app signs in again.
- **Systems** shows each machine with CPU, memory and disk use, machines that are down first. **Containers** shows the latest sample of every machine's containers, **Alerts** the alert rules and whether they are firing.
- A machine that is down is an error in the problem log, a firing alert is a warning.
- Agents older than the hub show up in the update center with instructions: an agent is updated where it runs (a new `henrygd/beszel-agent` image, or `beszel-agent update`). The hub's own new versions are not reported by its API.
- Developed and tested against Beszel 0.21.2 with four agents in Docker containers in Proxmox LXC containers, and two memory alerts, both firing.

## NetAlertX

- [NetAlertX](https://github.com/netalertx/NetAlertX) (formerly Pi.Alert) scans the network and keeps a list of every device it has seen. Use the address of its **API port**, by default `http://<host>:20212`, not the web interface on 20211.
- Choose **API Token** with the token from **Settings → General → API token** (`API_TOKEN` in `app.conf`); it is sent as a bearer token.
- **Devices** lists every device (archived ones are left out), devices that went down and new ones first. **New Devices** lists the devices nobody has marked as known yet; users with the execute permission can mark one as known, which NetAlertX then stops listing as new. **Events** shows recent connections, disconnections, new devices and address changes.
- A device set to alert when it goes offline, and that did, is an error in the problem log. New devices are warnings; more than five new devices become one warning, so a first scan does not flood the log.
- NetAlertX stores times in UTC.
- NetAlertX's API does not report new versions, so there is no update information for it.
- Developed and tested against NetAlertX 26.10 in Docker (host network, `NET_RAW`) inside an unprivileged Proxmox LXC container, scanning the lab network with ARP. Keep `/data/config` and `/data/db` on volumes: newer images keep the configuration there.

## CrowdSec

- [CrowdSec](https://www.crowdsec.net/) detects attacks in logs (scenarios) and decides who to block (decisions). The integration reads the **Local API**, by default `http://<host>:8080`.
- Add a machine for the dashboard with `cscli machines add homelabui --password '<password>' -f /dev/null` and choose **Machine and Password** with that name and password. A machine can read alerts and delete decisions; a bouncer key cannot read alerts, so it is not enough.
- **Decisions** shows active bans with their reason, origin (detected, added by hand or a community list) and time left; users with the execute permission can remove a ban. **Alerts** shows recent alerts with the scenario, the source address, its country and network when CrowdSec knows them, and how many events triggered it.
- Alerts are what CrowdSec already handled, so they are not added to the problem log.
- The Local API reports no version, so there is no update information for it. Network discovery does not recognise the Local API, which has no page of its own.
- Developed and tested against CrowdSec 1.8.2 in Docker, with bans added by hand and a real `crowdsecurity/ssh-bf` alert from failed SSH logins in a demo log.

## Dockge

- [Dockge](https://github.com/louislam/dockge) manages Docker Compose stacks. Use the address of its web page, by default `http://<host>:5001`.
- Dockge has no API keys, so the app signs in like the web page does: choose **Username and Password** with a Dockge account. It talks to Dockge over its Socket.IO WebSocket, opens a connection for each refresh and closes it again.
- **Stacks** lists every stack in the stacks folder, stopped ones first. Users with the execute permission can start a stopped stack and restart or stop a running one. Stacks Dockge does not manage (started from another folder) are shown, but cannot be controlled from here.
- A stopped stack that Dockge manages is a warning in the problem log.
- Dockge reports its newest version itself, so the update centre shows when a new image is out.
- Developed and tested against Dockge 1.5.0 in Docker, with one running and one stopped stack and one stack it does not manage.

## Bazarr

- [Bazarr](https://www.bazarr.media/) finds subtitles for the series of Sonarr and the movies of Radarr. Use the address of its web page, by default `http://<host>:6767`.
- Choose **API Key** with the key from **Settings → General → Security**; it is sent in the `X-API-KEY` header.
- **Overview** shows how many subtitles are missing in episodes and movies, providers Bazarr paused after errors or limits, and whether its live link to Sonarr and Radarr works. Users with the execute permission can start Bazarr's search for every missing subtitle; it runs in the background. **Missing Subtitles** lists the episodes and movies that still lack subtitles, with the languages.
- Problems Bazarr reports about itself, a lost link to Sonarr or Radarr and paused providers are warnings in the problem log.
- The newest stable release comes from Bazarr's own release list, so the update centre shows when a new version is out.
- Developed and tested against Bazarr 1.6.2 in Docker, linked to the lab's Sonarr and Radarr.

## Homebox

- [Homebox](https://github.com/sysadminsmedia/homebox) is an inventory of the things at home, here the homelab's hardware. Use the address of its web page, by default `http://<host>:7745`. Homebox 0.27 or newer is needed: older versions have a different API.
- Create an API key under **Profile → API keys** and choose **API Key**; it is sent as a bearer token. Keys expire after 30 days unless a later date is chosen.
- **Overview** shows how many items and locations there are, what they are worth, warranties ending within 30 days and maintenance due within 14 days. **Items** lists the items with their location, maker, price and purchase date. **Warranties** lists items with a warranty, the soonest to end first. **Maintenance** lists scheduled maintenance, overdue tasks first.
- The item list has no warranty dates, so the app reads the items one by one, at most 100 of them.
- A warranty ending within 30 days and overdue maintenance are warnings in the problem log.
- Homebox reports its newest version itself, so the update centre shows when a new image is out.
- Developed and tested against Homebox 0.27.1 in Docker, with the lab's servers, UPS and switch as items.

## Google Antigravity

- Google Antigravity agents write and change code on their own. The app gives them tasks through the Gemini API (Interactions and Environments, `https://generativelanguage.googleapis.com/v1`), the same agent Google offers in AI Studio. The Antigravity desktop app and its own cloud agents have no public API, so their conversations do not show up here, and tasks started here do not show up there.
- Create an API key in [Google AI Studio](https://aistudio.google.com/apikey) under **Get API key** and choose **API Key**; it is sent in the `x-goog-api-key` header. Antigravity agents are a paid preview, so the key must belong to a project with billing enabled. The address is filled in.
- **GitHub token** is optional. With it, cloud agents can clone private repositories, push a branch and open a pull request. Use a fine-grained token limited to the repositories the agents may change, with **Contents** and **Pull requests** set to read and write. The token is sent to Google as a rule of the sandbox's egress proxy, which adds it to the agent's requests to `github.com` and `api.github.com`; it is not put into the sandbox, the task or the agent's instructions.
- **New Agent Task** starts a task. **Cloud · GitHub** runs it in a new sandbox in Google's cloud with the repository mounted, optionally from a branch and with a pull request at the end. **Local project** runs it on a computer of yours: choose a connected computer, or connect one with the **+** button. Choose the model (empty means the agent's default), and under **More settings** the agent version, a token budget, the sandbox's network (open internet, GitHub only, or none) and extra instructions.
- Connecting a computer creates a self-hosted environment and shows its key once. On that computer, install the [Gemini API CLI](https://github.com/google-gemini/gemini-api-cli), set `GEMINI_ENVIRONMENT_KEY` to the key and run the shown `gemini-api environments connect` command. The worker only connects outwards, so no port has to be opened. The agent's file tools stay inside the chosen folder, but its shell commands run as the user who started the worker, so start it in a container or as a user who may only change that project. Tasks wait as **Queued** while the worker is not running.
- **Agent Tasks** lists the tasks with their state. A task opens with the agent's summary, the files it changed, the pull request, its newest steps and the tokens it used. Administrators can stop a running task, answer an agent that waits, ask for changes or let a stopped task go on (in the same sandbox), accept or reject the work, and remove the task, which also deletes its cloud sandbox. **Ready for Review** shows only the tasks that wait for you. **Agents Overview** counts the tasks, connected computers, cloud sandboxes and tokens of the last 30 days. **Sandboxes and Computers** lists the environments of the key's project; administrators can delete them.
- The Gemini API cannot list interactions, so the app keeps the tasks it started (the newest 100 per integration) and reads running ones again at most every 10 seconds while a widget or the problem check looks at them.
- A task that waits for an answer and a task that failed are warnings in the problem log, so they can be sent as notifications.
- The changed files come from the agent's own file tools. Changes made by shell commands (a code generator, `git mv`) are not listed; the pull request or the folder shows everything.
- Written against the Gemini API types of the google-genai SDK 3.6 (agent `antigravity-preview-09-2026`), with unit tests built from those shapes. Not yet tested against a real Gemini API key, a real self-hosted worker or a private repository.

## Actions

- Some widgets can change things: Pi-hole's **Blocking Control** turns blocking off and on, qBittorrent's torrent lists pause and resume torrents, Portainer's container lists start, stop and restart containers, Alertmanager silences an alert for an hour or ends a silence, UpSnap wakes, shuts down, restarts or puts devices to sleep, Speedtest Tracker runs a test, Proxmox Backup Server starts garbage collection or a verify of a datastore, and UniFi Network restarts a device.
- Action buttons are shown to administrators and to users with the **execute** permission for the integration (Users page). The server checks the same permission again for every action. Changes that can interrupt a service ask for confirmation first.
- The account or key behind the integration needs the right to make the change. For Portainer that means control over the containers, not just read access.

## History

- Glances, Netdata, qBittorrent, Portainer and Jellyfin have a **History** widget. The app records a few numbers from each of these integrations every 5 minutes and keeps them for 31 days.
- The chart range is chosen in the widget settings, like the Proxmox charts. Longer ranges are averaged into at most 120 points.
- Recording starts when the integration is added, so a new History widget first shows "Collecting data".
- The interval and how long samples are kept can be changed with the `homelab.metrics.interval` and `homelab.metrics.retention` settings, for example `PT1M` and `P7D`.

## Home Assistant

- Create a long-lived access token on your **Profile** page, under **Security → Long-lived access tokens**, and choose **Long-Lived Access Token** as the login method.
- Use the address that the Home Assistant interface finally opens on. On Home Assistant OS 18.4 with Core 2026.11 the interface answered on port 80, and port 8123 only redirected there. The app does not follow redirects, so with port 8123 the connection test said **Cannot reach Home Assistant**.
- **Unavailable Entities** lists only entities in the `unavailable` state. `unknown` is left out, because buttons, scenes and many sensors stay `unknown` until they first report.
- **Recent Activity** shows the logbook of the last 24 hours.
- Users with the execute permission can run an automation or turn it on and off from the **Automations** widget, after a confirmation. Only entities whose ID starts with `automation.` can be acted on.
- Developed and tested against Home Assistant OS 18.4 with Core 2026.11.1 in a virtual machine, with three automations and one unavailable entity.

## Uptime Kuma

- Create an API key in the Uptime Kuma settings and enter it in the single **API Key** field.
- The integration reads the Prometheus `/metrics` endpoint, the part of the Uptime Kuma API that accepts API keys. It sends the key as the password of a Basic Auth login with an empty username.
- API keys are read-only for this purpose, so widgets cannot pause or change monitors.
- The TLS Certificates widget stays empty until Uptime Kuma reports certificate data for HTTPS monitors. Enable certificate expiry notifications for those monitors.

## AdGuard Home

- Use the address of the AdGuard Home web interface, including its port.
- Log in with the AdGuard Home username and password, not the credentials of the host system such as TrueNAS.
- Installations in Docker or as TrueNAS apps normally have AdGuard's own updater turned off. The update widget still reports new releases but cannot install them, so updates must be done in TrueNAS or Docker.
- The update widget reads AdGuard's official version feed, which can list a release before the TrueNAS catalog offers it.

## HomeLabUI agent

- Agents are added on the **Agents** page (System menu), not here: the page gives a command to run as root on the host, and the agent connects by itself. See `docs/agents.md`.
- The address is `agent://<host name>` and only names the host; the agent reaches HomeLabUI, not the other way round, so the host needs no open port.
- The host decides what HomeLabUI may do there (start, stop and restart containers or chosen services, refresh package lists, reboot). Buttons appear only for what it allows; change it in `/etc/homelabui-agent/agent.json` on the host.
- An agent that has not reported for about 100 seconds counts as down in the problem log and on the uptime page.
- Developed and tested with Debian 13 containers on the test Proxmox cluster.

## Plugins

- An integration added from a plugin (the **Plugins** page) works like a built-in one: its widgets are in the widget list and its problems in the problem log. The plugin decides which login methods it accepts.
- Its address is the service's address; every request the plugin makes is a path on that address, so the login details never go to another server.
- To change what the integration shows, change the plugin: download it, edit the JSON and upload it again with the same `id`. See `docs/plugins.md`.

## Custom REST API

- The API must return JSON, because the Widget Studio reads values from JSON responses.
- Widget data and action endpoints must be paths on the integration's server that start with a single `/`, such as `/api/status`. Full URLs are rejected so that stored credentials cannot be sent to another server.
- A widget reads up to 6 **data sources** (Studio, **Data** tab). Each is a path read with `GET`, or with `POST` and a JSON body. Every element, and every widget state, picks the source it reads; elements of a removed source read the main one. The backend asks every source in one go and answers `{"$multi": 1, "sources": {...}, "errors": {...}}`, so one failing source shows an error mark on its elements while the others keep working. Widgets saved before sources existed keep their single `GET` endpoint and plain answer.
- A `POST` source sends its body on every refresh, so reading such a widget needs the right to run actions on the integration, checked each time the data is read (also for widgets imported from a file or opened from a shared design).
- **Send** next to a source calls it once through `POST /api/widgets/custom/test` and lists every field of the answer; any element can be bound to one of them (lists and tables to an array, with a field per item). The result shows the status, the time and the error text (for example `HTTP 500: disk full`). **Example data** fills a source with made-up values to design without a server. Sending a `GET` needs the right to read the integration; any other method needs the right to run actions and is written to the audit log.
- **Operations on the answer** run in order in the browser before the elements get the data: keep a part (`pick`), filter, sort, keep the first rows, add a computed field, turn an object into a list, group (with count and an optional sum) and flatten lists. A computed field is an expression with fields by name, `+ - * / %`, comparisons, `&& || !`, `a ? b : c` and functions such as `round`, `sum`, `avg`, `percent`, `upper`, `concat`, `coalesce` and `ago`. Expressions are parsed, never run as code.
- Buttons, switches, inputs, selects and sliders send a request with any method (`GET`, `POST`, `PUT`, `PATCH`, `DELETE`). The path and the JSON body can use fields of the data, and controls the picked value as `{{value}}`; a placeholder that is the whole body value keeps its type (a number stays a number). Values in the path are URL-encoded.
- Lists and tables can have **row actions**: buttons on every row, each with its own method, path and body that can use the row's fields (`/containers/{{name}}/restart`), an optional confirmation, a colour and a condition that decides on which rows it shows.
- **Test** in the Studio toolbar uses the widget like the dashboard: the sources are read for real on the refresh interval and the buttons send their requests (after a confirmation for anything but `GET`). Every request goes to the **request log** with its method, path, status, time, error, the body sent and the start of the answer.
- **Save draft** keeps the design in the library (**Library** tab) without putting it on a dashboard. A draft can be shared with every user of this HomeLabUI, who can open a copy; drafts hold paths, never the integration's keys or address. **Download as a file** saves the design as `*.homelabui-widget.json`, and **Import a file** in the library opens one (also a bare widget settings JSON). The Studio also keeps the design in the browser while you work and offers it back after a closed tab.
- Widget and element states (Studio, **States** tab) compare fields of the answer with a value and change colours, text, visibility or animation when they match; later matching rules win.
- **Test Connection** requests the root of the URL. A `404` or `405` response counts as success, while authentication errors, server errors and unreachable hosts fail.
