<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="frontend/public/brand/logo-stacked-dark.png">
    <img src="frontend/public/brand/logo-stacked.png" alt="HomeLabUI" width="200">
  </picture>
</p>

<p align="center">
  A self-hosted dashboard for your home lab: one place to see it, get told when something breaks, and act on it.
</p>

<p align="center">
  <a href="https://github.com/P-Michalski/HomeLabUI/actions/workflows/ci.yml"><img src="https://github.com/P-Michalski/HomeLabUI/actions/workflows/ci.yml/badge.svg?branch=main" alt="CI"></a>
  <a href="https://github.com/P-Michalski/HomeLabUI/actions/workflows/images.yml"><img src="https://github.com/P-Michalski/HomeLabUI/actions/workflows/images.yml/badge.svg?branch=main" alt="Images"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/licence-AGPL--3.0-blue" alt="Licence: AGPL-3.0"></a>
</p>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/dashboard-dark.png">
  <img src="docs/images/dashboard-light.png" alt="A dashboard with the state of a three-node Proxmox cluster">
</picture>

## Features

- **60 integrations**, among them Proxmox, TrueNAS, Docker, Portainer, Pi-hole, AdGuard Home, UniFi, Home Assistant, Jellyfin, Nextcloud, Grafana and Prometheus. Other REST services fit in through custom widgets and declarative [plugins](docs/plugins.md).
- **Live dashboards.** Several boards per user, a drag-and-drop layout, ready-made boards, a widget studio, themes and a kiosk mode. Changes are pushed to the browser as they happen.
- **Problem log and notifications.** The server checks every service once a minute, also when no browser is open, and reports by e-mail, ntfy, Gotify, Discord, Telegram or a webhook.
- **Automations** that run an action when a problem appears or goes away.
- **Host agents.** A small Go program for Linux hosts reports load, disks, services, containers and packages with known vulnerabilities. It updates from the app, if its host allows that.
- **Overview pages:** a map of what runs where, uptime history, capacity planning, an event timeline and an update center.
- **Accounts and security.** Invitations, roles and access per integration, two-step login, passkeys, an audit log and encrypted secrets that can be rotated.
- **Seven languages** (English, Polish, German, French, Spanish, Italian, Portuguese) and an [installable app](docs/pwa.md) for phones.

| Host agents | Update center |
|---|---|
| ![Agents page: hosts with their load, permissions and problems](docs/images/agents.png) | ![Update center: pending updates of services](docs/images/updates.png) |

## Quick start

On a Debian or Ubuntu host (a VM, an LXC container, a Raspberry Pi):

```bash
curl -fsSL https://raw.githubusercontent.com/P-Michalski/HomeLabUI/main/deploy/install.sh | sudo bash
```

On a Proxmox VE node, to create a dedicated LXC container and install into it:

```bash
bash -c "$(curl -fsSL https://raw.githubusercontent.com/P-Michalski/HomeLabUI/main/deploy/proxmox-lxc.sh)"
```

The installer puts everything in `/opt/homelabui`, installs Docker if it is missing, and generates secrets unique to your server. It then starts the app and prints the address. Open it (HTTPS with Caddy's own certificate authority by default) and sign in with:

| Login | Password |
|---|---|
| `Admin` | `Zaq12wsxcde3!` |

You are asked right away to set your own login, e-mail and password; until you do, the account can do nothing else.

Running the installer again updates the app and keeps your data and settings. Let's Encrypt, your own reverse proxy, manual installation, backups and troubleshooting are covered in the [installation guide](docs/installation.md) (Polish) and in [settings and features](docs/deployment.md) (English).

## How it is built

| Part | Technology |
|---|---|
| Web app ([`frontend/`](frontend)) | Angular 21, PrimeNG, Tailwind CSS |
| API ([`backend/`](backend)) | Java 21, Spring Boot 4, PostgreSQL 17, Flyway |
| Host agent ([`agent/`](agent)) | Go, standard library only |
| Deployment ([`deploy/`](deploy), [`Dockerfile`](Dockerfile)) | Docker Compose, Caddy, GitHub Actions |

Two containers run: `app` (one image with the web app, the API, the agent programs and Caddy) and `db` (PostgreSQL, not reachable from outside). The image `ghcr.io/p-michalski/homelabui` is built for `amd64` and `arm64` with a provenance attestation: `latest` and version tags for releases, `edge` for the newest build of `main`.

[Architecture](docs/architecture.md) explains the components, the data model and the design decisions.

## Documentation

| Topic | Document |
|---|---|
| Using it | [Installation and operations](docs/installation.md) (Polish) · [Settings and features](docs/deployment.md) · [Host agents](docs/agents.md) · [Setting up integrations](docs/integration-notes.md) · [Plugins](docs/plugins.md) · [Installable app](docs/pwa.md) |
| How it works | [Architecture](docs/architecture.md) · [Security review](docs/security-audit.md) · [Performance](docs/performance.md) |
| Working on it | [Contributing](CONTRIBUTING.md) · [CI/CD](docs/ci-cd.md) (Polish) · [Releases](docs/releasing.md) · [Testing the installable app](docs/pwa-local-testing.md) (Polish) |

## Authors

HomeLabUI is an engineering thesis project by [Mateusz Kania](https://github.com/KaniaMateuszIT) and [Piotr Michalski](https://github.com/P-Michalski).

## License

[GNU Affero General Public License v3.0](LICENSE)
