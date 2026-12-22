# HomeLabUI architecture

HomeLabUI is a dashboard for a homelab: one place that shows the state of the services running at home (Proxmox, TrueNAS, Docker, DNS filters, media servers and about 55 others), keeps a log of their problems, sends notifications and can act on the services. This document describes how it is built.

The diagrams use Mermaid, which GitHub renders directly.

## 1. Context

```mermaid
flowchart LR
    user([Homelab owner and family<br/>web browser, phone])
    app[HomeLabUI]
    services[(Homelab services<br/>Proxmox, TrueNAS, Portainer, Pi-hole,<br/>Jellyfin, Home Assistant, ... 60 types)]
    agents[HomeLabUI agents<br/>on Linux hosts, optional]
    notify[(Notification services<br/>ntfy, Gotify, Discord, Telegram,<br/>webhooks, e-mail)]
    user -- HTTPS --> app
    app -- REST / JSON-RPC / WebSocket APIs --> services
    app -- HTTPS, SMTP --> notify
    agents -- "HTTPS: reports, long poll for commands" --> app
```

HomeLabUI reads services through their own APIs, with credentials the owner enters once and that are stored encrypted. What has no API, the host itself, is covered by an optional agent: a small program that connects out to HomeLabUI, reports the host's state and runs only the actions that host allows. [Host agents](agents.md) describes it.

## 2. Containers

```mermaid
flowchart LR
    browser[Angular 21 single-page app<br/>PrimeNG, Tailwind, ngx-translate]
    proxy[Reverse proxy<br/>Caddy: / and /api]
    api[Spring Boot 4 API<br/>Java 21]
    db[(PostgreSQL<br/>Flyway migrations)]
    browser -- "HTTPS: REST + Server-Sent Events (/api/live)" --> proxy
    proxy --> api
    api -- JDBC / JPA --> db
    api -- HTTP clients per integration --> services[(Homelab services)]
```

- **Frontend**: a single-page app. Dashboards are grids of widgets (angular-gridster2). Most widgets are drawn by one generic data widget from "presenters", small functions that turn an integration's data into tiles, rows, messages or a chart.
- **Backend**: a REST API, a Server-Sent Events stream for live updates, and background jobs (integration checks every minute, notifications, automations, metric history, clean-up).
- **Database**: users and sessions, integrations (with encrypted credentials), dashboards and widgets, the problem log, uptime history, metric samples, notification channels, automations and the audit log.

## 3. Backend components

The backend is split into four layers, as packages under `com.example.backend`:

```mermaid
flowchart TB
    subgraph api [api: REST controllers]
        auth[Auth, User, AccountSecurity]
        dash[Dashboard, WidgetData, Live]
        ops[Problem, Uptime, Notification, Automation, Audit, Integration]
    end
    subgraph application [application: services]
        adapters[Integration adapters<br/>one per service type]
        fetcher[WidgetDataFetcher<br/>shared cache, single flight]
        hub[LiveHub<br/>SSE streams]
        watcher[IntegrationWatcher<br/>checks every minute]
        problems[ProblemLogService<br/>ProblemNotifier]
        automations[AutomationEngine<br/>AutomationActions]
        security[AuthService, MfaService,<br/>RefreshTokenService, AuditService]
    end
    subgraph domain [domain: JPA entities and repositories]
        entities[User, RefreshToken, Integration, DashboardWidget,<br/>Problem, Automation, AuditEvent, ...]
    end
    subgraph infrastructure [infrastructure: security, configuration, errors]
        jwt[JWT filter, rate limit]
        crypto[AttributeEncryptor AES-GCM]
        errors[GlobalExceptionHandler]
    end
    api --> application --> domain
    application --> infrastructure
    dash --> fetcher --> adapters
    hub --> fetcher
    watcher --> adapters
    watcher --> problems
    watcher --> automations
    watcher --> hub
```

### Integration adapters

Every service type has an `IntegrationAdapter` (`getWidgetData`, `executeAction`, `testConnection`, optional `getWidgetOptions` and `collectMetrics`) and a service class that talks to the service's API and turns its answers into small records (DTOs). Adapters are Spring beans found by type, so adding a service type does not touch the core. Shared pieces: `IntegrationHttpClientFactory` (timeouts, TLS, the login header), `ApiResponses` (reading JSON and turning HTTP errors into messages a user can act on), and `SessionCache` for services without API keys.

### Problems, notifications and automations

```mermaid
sequenceDiagram
    autonumber
    participant W as IntegrationWatcher (every minute)
    participant S as Homelab services
    participant P as ProblemLogService
    participant N as ProblemNotifier
    participant A as AutomationEngine
    participant H as LiveHub
    W->>S: read each integration's problem sources (8 in parallel)
    S-->>W: alerts, down monitors, failed tasks, ...
    W->>P: sync each user's problem log (open new, resolve gone)
    W->>N: after the round: send due notifications
    W->>A: after the round: run automations for problems opened or resolved since the last round
    W->>H: after the round: push changed open problems to open tabs
```

A problem is identified by a fingerprint (integration, source and a title with the numbers taken out), so "memory at 89.0%" and "memory at 89.1%" stay one problem. The same rules (`ProblemSources`) are used for every user, filtered by the integrations the user may read.

### Live updates

```mermaid
sequenceDiagram
    autonumber
    participant B as Browser tab
    participant L as LiveHub
    participant F as WidgetDataFetcher
    participant S as Service
    B->>L: GET /api/live (text/event-stream)
    L-->>B: hello {streamId}
    B->>L: PUT /api/live/{streamId}/widgets [ids]
    loop every 2 s
        L->>F: sources older than 30 s?
        F->>S: one call per source, shared by all tabs and users
        S-->>F: data
        F-->>L: data and its hash
        L-->>B: event "widget" only if the hash changed
    end
```

Widgets that show the same integration, type and settings form one *source*. One call refreshes it for every tab and every user; a GET from a widget within 10 seconds of a refresh is answered from memory, and requests arriving together for a stale source wait for one call ("single flight"). The measurements are in `performance.md`.

### Homelab map

The map page (`/map`) shows every machine, container, device and service the user's integrations see, as one tree. Integrations that describe machines implement `IntegrationAdapter.topology()` and return a `Topology`: items with a kind, a state, the item they run on, and their IP and MAC addresses. Proxmox gives the cluster, servers and guests (guest addresses from the LXC interfaces or the QEMU guest agent, else the MAC from the configuration), Portainer the Docker hosts and containers with their published ports, UpSnap the devices it can wake, and UniFi the network devices and the clients connected to them. Every other integration describes only itself.

```mermaid
flowchart LR
    P[Proxmox topology] --> A
    D[Portainer topology] --> A
    U[UpSnap topology] --> A
    N[UniFi topology] --> A
    I[Other integrations: URL only] --> A
    O[Open problems of the user] --> A
    A[HomelabMapAssembler] --> G[One graph: nodes, parents, network links]
```

`HomelabMapAssembler` is a pure function, tested without services:

1. **Same machine, several integrations.** Items are joined by MAC, then IP, in a fixed order (Proxmox, UniFi, Portainer, UpSnap), so the integration that knows most about a machine names it. A Docker host or an UpSnap device joins any machine; other kinds join only the same kind (two Proxmox integrations of one cluster give each server once).
2. **Services.** Each integration becomes a service on the machine its URL points to (host names are resolved), inside the container that publishes the URL's port, or, for containers on the host network, the one whose image or name contains the integration's type. An address no integration describes gets a host node of its own.
3. **Problems.** An open problem goes to the node of that integration whose name starts its title (a stopped container, an offline access point), else to the integration's service. Unacknowledged problems colour the node; the frontend colours a folded branch by the worst state inside it.

`HomelabMapService` reads the topologies in parallel with a 20-second deadline, keeps each one for 30 seconds (shared by all users, like widget data), and lets "refresh now" read again only after 5 seconds. Only integrations the user may read are used, and the graph never contains credentials. The page draws the tree left to right with folding, search, a "needs attention" filter and a list view for keyboards and screen readers; it reloads every 30 seconds and when the problems change.

### Update center

The update page (`/updates`) lists every pending update the integrations report: server packages (Proxmox), containers (What's Up Docker), apps and add-ons (Home Assistant, Nextcloud, TrueNAS), device firmware (UniFi), components (Pi-hole) and the services themselves. `UpdateSources` works like `ProblemSources`: for each integration type it names a widget whose data holds the updates and a rule that turns that data into updates. The data is read through `WidgetDataFetcher`, so the update page and the dashboards share one cache and one call to each service, and a new source needs no change to the adapter.

An update can name the widget action that installs it (Home Assistant `update.install`, AdGuard Home's self-update outside Docker, UniFi device firmware). `POST /api/updates/install` takes only the integration and the update's key: the server reads the updates again, refuses keys that are not pending, checks the execute permission, runs the action through the adapter like a widget button, and writes `UPDATE_INSTALLED` to the audit log. The browser never sends an action or its parameters. A rule that sees incomplete data (a Proxmox token without `Sys.Modify` sees no packages) reports a failure instead of "up to date".

### Sign-in and sessions

```mermaid
sequenceDiagram
    autonumber
    participant B as Browser
    participant A as AuthController
    participant M as MfaService
    participant R as RefreshTokenService
    B->>A: POST /api/auth/login {login, password}
    A-->>B: {mfaRequired: true} (account has two-step login)
    B->>A: POST /api/auth/login {..., mfaCode}
    A->>M: check TOTP (once per time step) or backup code
    A->>R: create session (refresh token hash, address, browser)
    A-->>B: access token (15 min, carries the session ID) + HttpOnly refresh cookie
    Note over B,A: every request: JWT filter checks the signature and that the session still exists
    B->>A: POST /api/auth/refresh (cookie)
    A->>R: rotate the token, keep the session
    A-->>B: new access token + new refresh cookie
```

Sign-in with GitHub or Google was removed: every account signs in with its login and password (plus two-step login) or a passkey. The built-in administrator created on the first start (login `Admin`) must replace its documented credentials at the first sign-in; until then the JWT filter answers every other request with 403 `CREDENTIALS_CHANGE_REQUIRED`.

A passkey sign-in skips the password and the code: `POST /api/auth/passkey/options` returns a one-time challenge, the browser has the authenticator sign it after checking the user (fingerprint, face or PIN), and `POST /api/auth/passkey/login` checks the signature, origin, relying party, user verification and signature counter (`PasskeyService`, webauthn4j) before opening a session the same way. A hardware security key (YubiKey) is a passkey registered with `authenticatorAttachment: cross-platform` and the `security-key` hint (`POST /api/users/me/passkeys/options` with `{"securityKey": true}`); it is stored with `security_key = true` and signs in through the same endpoints.

## 4. Data model (main tables)

```mermaid
erDiagram
    users ||--o{ refresh_tokens : "signed in as"
    users ||--o{ mfa_backup_codes : has
    users ||--o{ passkeys : has
    users ||--o{ dashboards : owns
    dashboards ||--o{ dashboard_widgets : contains
    integrations ||--o{ dashboard_widgets : "shown by"
    users ||--o{ integration_permissions : "may read / execute"
    integrations ||--o{ integration_permissions : ""
    users ||--o{ problems : "problem log"
    integrations ||--o{ availability_hourly : "uptime per hour"
    integrations ||--o{ metric_samples : "history"
    users ||--o{ notification_channels : has
    users ||--|| notification_settings : has
    users ||--o{ automations : owns
    automations ||--o{ automation_runs : ran
    users ||--o{ audit_events : "did"
    users ||--o{ user_dashboard_templates : saved

    users {
        uuid id
        string username
        string email
        string password_hash
        bool mfa_enabled
        string mfa_secret_enc
        long mfa_last_step
        string role
    }
    refresh_tokens {
        uuid id
        string token_sha256
        timestamp last_used_at
        string ip_address
        string user_agent
    }
    integrations {
        uuid id
        string type
        string url
        string auth_type
        string auth_credentials_enc
        jsonb settings
        bool is_active
    }
    dashboard_widgets {
        uuid id
        uuid dashboard_id
        uuid integration_id
        string type
        int x
        int y
        int w
        int h
        jsonb settings
    }
    problems {
        long id
        string fingerprint
        string severity
        string title
        timestamp first_seen
        timestamp resolved_at
        timestamp acknowledged_at
    }
    automations {
        uuid id
        string trigger_type
        jsonb trigger_config
        jsonb actions
        int cooldown_minutes
    }
    audit_events {
        uuid id
        timestamp created_at
        string category
        string action
        bool success
        string target
        string ip_address
    }
```

Columns ending in `_enc` are encrypted with AES-GCM by `AttributeEncryptor` before they reach the database.

## 5. Design decisions

| # | Decision | Why | Trade-off |
|---|---|---|---|
| 1 | **One adapter per service type**, found by Spring | 60 very different APIs (REST, JSON-RPC over WebSocket for TrueNAS, PocketBase, Subsonic, ...) stay independent; a new type is a new package. | Some repetition between adapters. |
| 2 | **Generic data widget + presenters** in the frontend | Most widgets are tiles, rows or a chart; a presenter per integration is a short pure function that is easy to test. Only Proxmox, TrueNAS, AdGuard and Uptime Kuma have their own components. | Unusual layouts need a dedicated component. |
| 3 | **Stateless access tokens (JWT, 15 min) + rotating refresh tokens as sessions** | Scales without server sessions; refresh tokens give a list of devices that can be signed out. The session ID in the JWT lets a signed-out device lose access at once. | One primary-key lookup per request. |
| 4 | **Server-Sent Events instead of WebSockets** for live updates | Traffic is one-way (server to browser); SSE works over plain HTTP through reverse proxies and reconnects simply. The few browser-to-server messages (which widgets a tab shows) are ordinary REST calls. | `EventSource` cannot send headers, so the stream is read with `fetch`. |
| 5 | **Shared cache keyed by source** with single flight | The same widget in many tabs and for many users is one call to the service; services in a homelab are small and should not be hammered. | Data can be up to 10 s old on a plain GET (the retry button asks fresh). |
| 6 | **Background checks on the server** (not in the browser) | Problems are found and notifications sent while no browser is open; one check serves all users. | Checks run even when nobody looks; at 40 integrations every minute this is light. |
| 7 | **Problem fingerprints with numbers removed** | A changing value in an alert title does not open a new problem every minute. | Two genuinely different problems differing only in numbers would merge. |
| 8 | **Secrets encrypted in the database (AES-GCM)** and never sent back to the browser | A copy of the database or an API response does not reveal service passwords and tokens. | The key (`ENCRYPTION_KEY`) must be kept and backed up separately. It can be replaced: previous keys stay readable until the Secrets page re-encrypts everything. |
| 9 | **Flyway migrations** | The schema evolves in reviewed, numbered steps that run on start. | Migrations must stay compatible with data already in the field. |
| 10 | **English texts as translation keys for widget content** | Presenters stay readable and each translation is a dictionary plus a few rules for plurals and numbers. Polish has its own rules (three plural forms); German, French, Spanish, Italian and Portuguese are plain data (`WidgetLanguage`): texts, rule templates with `$1`/`{1}`, singular and plural nouns, month names and the thousands separator. A spec checks that every language has every key of the app texts and every widget text. | A changed English text needs its entry changed in every language. |
| 11 | **Actions go through the widget's adapter, with an allow-list** | Widget buttons and automations use the same checked code: only listed commands, validated IDs, the execute permission. | Each new action needs adapter code. |
| 12 | **Homelab map joined by IP and MAC addresses, drawn as a tree** | No integration knows the whole homelab, but they share addresses; a tree (machine → guest → container → service) reads better than a free graph and needs no layout library. | A service behind a reverse proxy is placed at the proxy; links that are not "runs on" (network) are drawn as extra dashed lines. |
| 13 | **One app shell with a side navigation** for every signed-in page | Dashboards and pages are one click away from anywhere, and the top of the dashboard keeps only the board's own actions. The shell is a parent route; the dashboard shares its board list through `DashboardService`, and kiosk mode hides the shell through `LayoutService`. The navigation folds to icons on wide screens and is a drawer below 1024 px. | Widget Studio is inside the shell too; its side panels fold away on narrow screens and the canvas zooms out to fit. |
| 14 | **Update center built from widget data** | Fifteen integrations already read their update status for widgets; reusing it means one call per service and one cache, and new sources are a rule, not adapter code. Installing re-reads the list and accepts only a key, so a browser cannot ask for an arbitrary action. | Updates are as fresh as the widget cache (up to 5 minutes, or 15 seconds on "Check now"). |
| 15 | **Accounts only by invitation or by an administrator** | A homelab dashboard shows the whole network and can run actions, so nobody should be able to sign up just because they can reach it. One-time invitation links (stored as SHA-256, optionally tied to an e-mail, with a role) let the invited person choose a login and password. | A lost link means a new invitation; e-mail invitations need the mail server an administrator sets in the app (Notifications > E-mail server), otherwise the administrator passes the link on. |
| 16 | **Service discovery by front pages, gently** | Adding integrations by hand means knowing every address and port. A scan of a private network (at most 1024 addresses) checks about 45 usual ports per live address and recognises a service by its page title, Server header or a few known paths, title first, so pages that mention other services are not mistaken for them. Only plain GETs without credentials are sent, and at most 24 connections are open at once, because some routers block a port after a burst of new connections. | It finds only what listens on the usual ports; a service on another port needs it added as an extra port. A /24 takes minutes, not seconds. |
| 17 | **Command palette (Ctrl+K) built from what the app already knows** | One search box finds boards, widgets, integrations, map machines and pages, and runs the quick actions the widgets already offer ("Restart jellyfin"). Quick actions come from the same presenters that draw the widget buttons, so every integration with buttons gets them without extra code, and they go through the same widget action endpoint and allow-list; they are offered only for integrations the user may run actions on, and each asks before it runs. The palette reads the boards' widgets, the integrations, the map and the widgets' data when it opens and keeps them for a minute. | No server-side search index: the data is small and already served by existing endpoints. |
| 18 | **Agents connect out and the host decides** | Nothing listens on a host, so agents work behind NAT and firewalls. What an agent may do, including replacing itself with a newer version, is set in a file on its host, not on the server. | Allowing a new action needs access to the host. With `agent.update` allowed, the host trusts the programs HomeLabUI serves. |

## 6. Adding an integration

1. Backend: add the type to `IntegrationType` and its widgets to `WidgetType`; write `XxxService` (API calls, DTO mapping as static methods for tests) and `XxxAdapter`; add problem sources to `ProblemSources` if the service reports problems; add a unit test with real answer shapes.
2. Frontend: add the types to `integration.model.ts` and `widget.model.ts`, the widgets to `widget-catalog.ts`, the login methods to the add-integration form, a presenter and its spec, and the new widget texts to `pl/widget-text.ts` and the other languages' `widget-text.ts` (the translations spec lists what is missing).
3. Write setup notes in `integration-notes.md` and run `npm run integration-help` so the form shows them.
4. Test against a real instance (the test lab) and describe the test in the notes.

## 7. Quality

- **Tests**: about 570 backend tests (JUnit, Mockito), 350 frontend tests (Vitest) and the agent's Go tests run on every pull request. CI then builds the Docker image, starts the whole stack and signs in to it. Integrations are tested against real services in a three-node Proxmox test lab; the integration notes name the few that are not.
- **Security**: see `security-audit.md` (OWASP Top 10 review).
- **Performance**: see `performance.md`.
