# HomeLabUI

A self-hosted dashboard for your home lab: one place for Proxmox, TrueNAS, Portainer, Pi-hole, Jellyfin, Home Assistant and 40+ other services, with live widgets, host agents, a problem log, notifications, automations, uptime history and multi-user access control.

## Quick start

On a Debian or Ubuntu host (a VM, an LXC container, a Raspberry Pi), as root:

```bash
curl -fsSL https://raw.githubusercontent.com/P-Michalski/HomeLabUI/main/deploy/install.sh | sudo bash
```

On a Proxmox VE node, to create a dedicated LXC container and install into it:

```bash
bash -c "$(curl -fsSL https://raw.githubusercontent.com/P-Michalski/HomeLabUI/main/deploy/proxmox-lxc.sh)"
```

The installer puts everything in `/opt/homelabui`, installs Docker if it is missing, and generates secrets unique to your server (database password, token signing key, encryption key). It then starts the stack and prints the address. Open it (HTTPS with Caddy's own certificate authority by default) and sign in with:

| Login | Password |
|---|---|
| `Admin` | `Zaq12wsxcde3!` |

You are asked right away to set your own login, e-mail and password; until you do, the account can do nothing else.

Running the installer again updates the app and keeps your data and settings. Let's Encrypt, running behind your own reverse proxy, manual installation, backups and troubleshooting: see **[docs/installation.md](docs/installation.md)**.

## What runs

| Container | Image | Exposed |
|---|---|---|
| `app` | `ghcr.io/p-michalski/homelabui` (Angular app + Spring Boot API + host agents, served by Caddy) | ports `80`, `443` |
| `db` | `postgres:17-alpine` | internal only |

The whole application is one image, built from the `Dockerfile` in the repository root (`docker build -t homelabui .`). It is published for `amd64` and `arm64` with build provenance attestations: `latest` and `1.2.3` for releases, `edge` for the newest build of `main`. To run another build, set `HOMELABUI_IMAGE` (and `HOMELABUI_VERSION`) in `.env`.

## Accounts and e-mail

- Accounts are created only by an administrator (**Users** page) or with a one-time invitation link an administrator makes. There is no open sign-up.
- Sign-in: login and password, optional two-step login (TOTP), passkeys or a hardware security key such as a YubiKey.
- An administrator configures the SMTP server in the app (**Notifications > E-mail server**). Without it, the app shows set-up and reset links for the administrator to pass on.

## Documentation

- [Installation and operations](docs/installation.md) – install, configure, HTTPS, updates, backups, troubleshooting (Polish)
- [Settings and features](docs/deployment.md)
- [Host agents](docs/agents.md)
- [Installable app (PWA)](docs/pwa.md) and [testing it locally](docs/pwa-local-testing.md) (Polish)
- [Releases](docs/releasing.md)
- [CI/CD with GitHub Actions](docs/ci-cd.md) (Polish)
- [Architecture](docs/architecture.md)
- [Security review](docs/security-audit.md)
- [Plugins](docs/plugins.md)

## Development

Start the development database on port 5438:

```bash
docker compose -f backend/compose.yaml up -d
```

Create the backend settings, then fill in the values:

```bash
cp backend/.env.example backend/.env
```

Run the backend:

```bash
cd backend && mvn spring-boot:run
```

Run the frontend at http://localhost:4200:

```bash
cd frontend && npm ci && npx ng serve
```

Try the installable app (service worker, offline, updates) on a production build at http://localhost:4300, see
[docs/pwa-local-testing.md](docs/pwa-local-testing.md):

```bash
cd frontend && npm run build && npm run serve:pwa
```

## License

[GNU Affero General Public License v3.0](LICENSE)
