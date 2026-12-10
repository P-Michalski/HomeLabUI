# Running HomeLabUI on a server

## Quick install

HomeLabUI runs as two containers: PostgreSQL and the app. The app is one image (the `Dockerfile` in the repository root) with the web app, the backend with the agent programs, and Caddy, which serves the app over HTTPS and forwards the API to the backend in the same container. `deploy/compose.yaml` describes them; two scripts set them up. **The full guide (in Polish) is [installation.md](installation.md)**: every option, HTTPS modes, updates, backups, secrets and troubleshooting.

**On Proxmox VE**, in the shell of a node. This creates an unprivileged Debian 13 container (2 cores, 2 GB RAM, 10 GB disk, DHCP) with Docker inside and installs the app there:

```bash
bash -c "$(curl -fsSL https://raw.githubusercontent.com/P-Michalski/HomeLabUI/main/deploy/proxmox-lxc.sh)"
```

**On any Debian or Ubuntu host** (a VM, a container, a Raspberry Pi), as root. On other systems install Docker first; the script then works too:

```bash
curl -fsSL https://raw.githubusercontent.com/P-Michalski/HomeLabUI/main/deploy/install.sh | bash
```

The installer installs Docker when it is missing, writes `/opt/homelabui/.env` with secrets generated for this server (database password, token key, encryption key), starts the containers and prints the address. Running it again updates the app; `.env` and the data are kept.

| Variable | Default | Meaning |
|---|---|---|
| `HOMELABUI_HOST` | the host's IP address | The name people open, such as `homelab.lan`. The IP address keeps working as well. |
| `HOMELABUI_TLS` | `internal` | `internal` uses Caddy's own certificate authority. An e-mail address gets a Let's Encrypt certificate instead, for a public domain. `off` serves plain HTTP on port 80 for your own reverse proxy that does HTTPS. |
| `HOMELABUI_TRUSTED_PROXIES` | – | With `off`: the address of that reverse proxy, whose `X-Forwarded-*` headers are believed. |
| `HOMELABUI_REF` | the newest release | The branch or tag to install. |
| `HOMELABUI_SOURCE` | `0` | `1` builds the image from the source code on the host instead of downloading them. |
| `HOMELABUI_DIR` | `/opt/homelabui` | The installation folder. |

**First sign-in.** Every installation starts with the same administrator: login `Admin`, password `Zaq12wsxcde3!` (e-mail `admin@homelabui.local`). The first sign-in must replace the login, e-mail and password; until then the server answers every other request of that account with 403 `CREDENTIALS_CHANGE_REQUIRED`.

**With Docker Compose by hand:** copy `deploy/compose.yaml` and `deploy/.env.example` as `.env`, fill in the secrets (the file says how to generate them) and the addresses, then run `docker compose up -d`. From a checkout of the repository, `docker compose up -d --build` in `deploy/` builds the image instead.

### Images

GitHub Actions (`.github/workflows/images.yml`) builds `ghcr.io/p-michalski/homelabui` for amd64 and arm64: `edge` from `main`, and `1.2.3`, `1.2`, `1` and `latest` from a `v1.2.3` tag. Set `HOMELABUI_VERSION` in `.env` to stay on a release, and `HOMELABUI_IMAGE` to run an image from another registry or your own build.

### Certificate and passkeys

With `HOMELABUI_TLS=internal`, browsers warn about the certificate until Caddy's root certificate is trusted. It can be downloaded from `https://<address>/homelabui-ca.crt` and installed as a trusted root certificate on each device. Keep the `caddy-data` volume, or a new authority is made. Passkeys need a trusted certificate and a name, not an IP address: set `HOMELABUI_HOST` (or `FRONTEND_URL` and `HOMELABUI_SITE` in `.env`) to a name that the local DNS resolves.

The same trusted certificate is what phones need to install HomeLabUI as an app (PWA); see [pwa.md](pwa.md).

### Changing settings, logs and backups

- Settings: edit `/opt/homelabui/.env`, then run `docker compose up -d` in `/opt/homelabui`.
- Logs: `docker compose logs -f app`.
- `ENCRYPTION_KEY` in `.env` decrypts the stored passwords of integrations. Keep a copy of `.env` outside the host.
- A database backup: `docker compose exec -T db pg_dump -U homelabui -d homelabdb -Fc > homelabui.dump`. The configuration backup on the **Backup** page moves boards and integrations between instances.

## Without Docker

The frontend calls the API at `/api` on its own address. In development, `ng serve` forwards `/api` to the backend on port 8080 (`frontend/proxy.conf.json`). On a server, put one reverse proxy in front of both, so the browser sees a single origin:

- `/` serves the built frontend (`frontend/dist/frontend/browser`), falling back to `index.html` for app routes.
- `/api/` goes to the backend.

Example for nginx (the Docker image does the same with Caddy, see `docker/Caddyfile`):

```nginx
server {
    listen 80;
    server_name homelab.example.lan;

    root /srv/homelabui/browser;
    location / {
        try_files $uri $uri/ /index.html;
    }

    # Live updates are one long Server-Sent Events response per tab: it must not be buffered or cut short.
    location /api/live {
        proxy_pass http://127.0.0.1:8080;
        proxy_set_header Host $http_host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_http_version 1.1;
        proxy_set_header Connection "";
        proxy_buffering off;
        proxy_read_timeout 15m;
    }

    location /api/ {
        proxy_pass http://127.0.0.1:8080;
        proxy_set_header Host $http_host;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    }
}
```

`Host $http_host` (with the port) matters: the backend compares it with the browser's `Origin` to recognise a same-origin request; with `$host` an app on a non-standard port is refused unless its address is in `CORS_ALLOWED_ORIGINS`.

Backend settings (environment variables; `.env.example` in the repository root lists them all):

| Variable | Set it to |
|---|---|
| `JWT_SECRET`, `ENCRYPTION_KEY`, `POSTGRES_PASSWORD` | Secrets, generated once per installation (`install.sh` does it). |
| `SPRING_DATASOURCE_URL` | The whole database address, e.g. `jdbc:postgresql://db:5432/homelabdb` (the Docker stack sets it). Without it the address is built from `DB_HOST`, `DB_PORT` and `POSTGRES_DB`, by default `localhost`, `5438` (the development database of `backend/compose.yaml`) and `homelabdb`. |
| `POSTGRES_USER` | The database user. |
| `FRONTEND_URL` | The address people open, e.g. `https://homelab.example.lan`. Password-reset, account set-up and invitation links go there. It defaults to `http://localhost:4200`. |
| `CORS_ALLOWED_ORIGINS` | Other addresses the app is opened at, comma-separated. It defaults to `http://localhost:4200`. |
| `COOKIE_SECURE` | `true` behind HTTPS, so the refresh cookie is only sent over encrypted connections. |
| `TRUSTED_PROXIES` | Addresses or networks (CIDR, e.g. `172.30.231.0/24`) of reverse proxies whose `X-Forwarded-For` header is believed when counting login attempts (five per minute per client). It defaults to loopback, which fits a proxy on the same machine. Add the proxy's address when it runs elsewhere (another host or container), or every client shares the proxy's limit. |
| `ENCRYPTION_KEYS_PREVIOUS` | Optional. Earlier values of `ENCRYPTION_KEY`, comma-separated, while the key is being replaced (see *Secrets* below). They are only read, never written. |
| `AUDIT_RETENTION_DAYS` | Optional. How many days the audit log keeps its entries; `0` keeps them forever. It defaults to `365`. |

The **first administrator** is created on the first start with the login `Admin`, the e-mail `admin@homelabui.local` and the password `Zaq12wsxcde3!` – the same everywhere. The first sign-in must replace all three; until then the account can do nothing else.

The **mail server** (SMTP) is not an environment variable: an administrator sets it in the app under **Notifications > E-mail server** (the password is stored encrypted with `ENCRYPTION_KEY`). Without it, the app shows password-reset and set-up links for the administrator to pass on, and "Forgot password?" is hidden on the sign-in page.

Accounts are made only by an administrator on the **Users** page or from a one-time invitation link an administrator creates; nobody can sign up on their own.

## Problem checks

The backend checks every active integration once a minute, also while nobody has the app open, and keeps each user's problem log up to date. These optional settings can go in `application.properties` or the environment (for example `HOMELAB_PROBLEMS_INTERVAL=PT2M`):

| Setting | Default | Meaning |
|---|---|---|
| `homelab.problems.enabled` | `true` | Set to `false` to stop the background checks. |
| `homelab.problems.interval` | `PT1M` | Time between two checks (ISO-8601 duration). |
| `homelab.problems.initial-delay` | `PT20S` | Wait after start-up before the first check. |

## Account security

See `security-audit.md` for the security review and the recommended settings.


- **Sessions.** Each sign-in is a session, listed on the **Security** page (account menu) with its browser, address and last use. A user can sign out one device or all others. Access tokens carry their session's ID, so a signed-out device loses access on its next request, not when its 15-minute token expires. A user keeps at most 20 sessions; signing in again ends the least recently used one. Refresh tokens are stored only as SHA-256 hashes.
- **Two-step login.** Codes from an authenticator app (TOTP) are accepted once each. Turning it on shows ten one-time backup codes, stored as BCrypt hashes, for when the phone is lost. Changing the password signs out the other devices.
- **Passkeys.** Users can add passkeys (WebAuthn) on the **Security** page and sign in with one instead of the password; the device checks a fingerprint, face or PIN, so a passkey also counts as two-step login. Passkeys work only on the address they were made for: set `FRONTEND_URL` to the address people open (HTTPS, or `localhost`), and list any other address in `CORS_ALLOWED_ORIGINS`. `PASSKEYS_RP_ID` can set the passkey domain explicitly (for example `example.lan` to share passkeys between subdomains); it defaults to the host of `FRONTEND_URL`. Changing it makes existing passkeys stop working.
- **Security keys (YubiKey).** Next to the password on the **Security** page, users can register a hardware security key (a YubiKey or another FIDO2 key, on USB or NFC). It is a passkey kept on the key itself and unlocked with the key's PIN, so it signs in on its own and counts as two-step login; the sign-in page has a **Sign in with a security key** button that asks the browser for the key directly. The same address rules as for passkeys apply. Older keys that support only U2F (no FIDO2 PIN) cannot be added.
- **Profile picture.** In **Account settings** each user can pick an icon for their account (a dog of one of the check-in widget's breeds, another animal or another icon), keep their initials, or upload their own picture. An uploaded picture (PNG, JPEG, WebP or GIF, up to 10 MB; SVG is refused) is placed in the circle with a preview, then cropped in the browser to 256 × 256 pixels and stored in the database (`user_avatars`, at most 512 KB; the server checks the file's own signature and accepts only PNG, JPEG and WebP). Choosing something else removes the uploaded picture. Uploaded pictures are not part of backups.
- **Secrets.** Administrators see every integration's secret on the **Secrets** page: which login fields are stored (never their values), how old the secret is, when it expires and when it should be replaced. Homebox and Headscale report their keys' expiry themselves; for other services an administrator can enter it. A rotation policy ("replace every 90 days") can be set per integration. Expired secrets are errors in the problem log; secrets expiring within 14 days or past their rotation date are warnings. **Replace** tries the new secret against the service first and keeps the old one if the service refuses it.
- **Configuration backup.** On the **Backup** page an administrator downloads the whole configuration as one JSON file:
  - what is in it: plugins, integrations, accounts (without passwords, two-step login or passkeys), access to integrations, dashboards, automations and notification settings and channels;
  - secrets: integration and channel secrets are only in the file when a passphrase is given, encrypted with AES-256-GCM and a key derived from it (PBKDF2-HMAC-SHA256, 210,000 iterations);
  - checksum: a SHA-256 checksum refuses a file that was changed or damaged.
- **Restoring a backup.** Restoring on the same or another instance matches what exists by name and maps IDs, also inside widget settings and automations.
  - Modes: *keep* (add only what is missing) or *replace* (take the backup's values). The restoring administrator's own account is never changed.
  - Preview: a restore is always previewed first. The server runs it and rolls it back, then shows what it would add, replace and keep, with warnings (for example accounts that need a password link).
  - Not a database backup: this does not replace a database backup. History, the problem log and the audit log are not in the file.
- **Dashboard history.** Before a dashboard changes, its state is saved, at most once per ten minutes, so one editing session is one step back. Each dashboard keeps 30 versions. **Earlier versions** in the dashboard's edit toolbar puts the dashboard back as it was. The state before that is saved too, and widgets of deleted integrations are left out.
- **Replacing the encryption key.** Each stored secret names the key that encrypted it. To replace the key: put the new key in `ENCRYPTION_KEY` and the old one in `ENCRYPTION_KEYS_PREVIOUS`, restart, press **Re-encrypt** on the Secrets page, check that it shows only the new key, then remove the old one. A value whose key is missing is shown as "unknown key" and is left alone. Values are written in a new format (`v3:`), which earlier versions of the app cannot read; downgrading needs a database backup from before the upgrade.
- **Required two-step login.** An administrator can require two-step login of an account on the **Users** page. Until the account has an authenticator app or a passkey, the server lets it reach only its own security settings. When someone loses their phone or key, an administrator can reset their two-step login, which also signs out their devices.
- **Audit log.** Sign-ins (also failed ones, with the login that was typed), account changes, administration, integration changes, widget actions and dashboard copies are recorded with the time, address and browser. Administrators read it on the **Audit log** page; each user sees their own sign-ins on the **Security** page. Behind a reverse proxy, set `TRUSTED_PROXIES` so the log shows the clients' addresses instead of the proxy's.

## Live updates

Each open tab keeps one Server-Sent Events stream (`/api/live`) and tells the backend which widgets it shows. The backend refreshes every source those widgets need once per `homelab.live.refresh-interval` (default `PT30S`), shared by all tabs and users that show the same integration, widget type and settings, and sends a widget's data only when it changed. The open problems are sent after each background check when they changed, and a tab whose session was signed out elsewhere is told at once. While the stream is down (for example behind a proxy that buffers it), widgets fall back to asking every 30 seconds; the dashboard shows which mode it is in.

Ordinary widget requests are also answered from memory when the same data was fetched in the last 10 seconds; the retry button skips that. Administrators can read the counters (service calls, answers from memory, events sent and skipped) at `GET /api/live/stats`.

## Automations

Each user can set up automations on the **Automations** page (account menu): when a problem appears or stops (optionally only for one integration, only errors, or only problems containing some text), or at a time of day on chosen weekdays, the backend runs a list of actions. An action can send a notification to the user's channels, power a Proxmox VM or container, wake or shut down an UpSnap device, start, stop or restart a Portainer container, pause Pi-hole blocking or run a Home Assistant automation. Integration actions use the same code as the widget buttons and need the execute permission for the integration, both when saved and every time they run.

Problem automations run after the background check (every minute) that saw the change, at most once per their cooldown. Schedules use the server's time zone unless `homelab.automations.zone` (e.g. `Europe/Warsaw`) is set. Every run is kept in the automation's history (the last 50) and in the audit log.

## Notifications

Each user sets up their own channels in the problem log, under **Notifications**: ntfy, Gotify, Discord, Telegram, a webhook (JSON) or e-mail. Tokens and webhook URLs are stored encrypted with `ENCRYPTION_KEY` and are never sent back to the browser. E-mail uses the mail server an administrator sets under **Notifications > E-mail server**. Links in notifications point to `FRONTEND_URL`.

## Uptime history

Every background check is also counted per integration and hour, for the **Uptime** page (account menu). Hours older than `homelab.uptime.retention` (default `P90D`) are removed every night.
