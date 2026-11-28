# HomeLabUI

A self-hosted dashboard for your home lab: one place for Proxmox, TrueNAS, Portainer, Pi-hole, Jellyfin, Home Assistant and 40+ other services, with live widgets, a problem log, notifications, automations, uptime history and multi-user access control.

## Quick start

On a Linux server with [Docker](https://docs.docker.com/engine/install/) and Docker Compose v2:

```bash
curl -fsSL https://raw.githubusercontent.com/P-Michalski/HomeLabUI/main/install.sh | sudo bash
```

The installer puts everything in `/opt/homelabui`, generates secrets that are unique to your server (database password, token signing key, encryption key), pulls the images and starts the stack. Then open `http://<your-server>:8080` and sign in with:

| Login | Password |
|---|---|
| `Admin` | `Zaq12wsxcde3!` |

You are asked right away to set your own login, e-mail and password; until you do, the account can do nothing else.

Prefer to read the script first, install by hand, put it behind HTTPS or build from source? See **[docs/installation.md](docs/installation.md)**.

Update later:

```bash
cd /opt/homelabui && sudo docker compose pull && sudo docker compose up -d
```

## What runs

| Container | Image | Exposed |
|---|---|---|
| `frontend` | `ghcr.io/p-michalski/homelabui-frontend` (nginx + Angular app) | port `8080` |
| `backend` | `ghcr.io/p-michalski/homelabui-backend` (Spring Boot API) | internal only |
| `postgres` | `postgres:17-alpine` | internal only |

Images are published for `amd64` and `arm64` with build provenance attestations.

## Accounts and e-mail

- Accounts are created only by an administrator (**Users** page) or with a one-time invitation link an administrator makes. There is no open sign-up.
- Sign-in: login and password, optional two-step login (TOTP) or passkeys.
- The SMTP server is configured in the app by an administrator (**Notifications > E-mail server**). Without it, the app shows set-up and reset links for the administrator to pass on.

## Documentation

- [Installation and operations](docs/installation.md) – install, configure, HTTPS, updates, backups, troubleshooting (Polish)
- [CI/CD with GitHub Actions](docs/ci-cd.md) – how images and releases are built (Polish)
- [Settings and features](docs/deployment.md)
- [Architecture](docs/architecture.md)
- [Security review](docs/security-audit.md)
- [Plugins](docs/plugins.md)

## Development

```bash
docker compose -f backend/compose.yaml up -d        # development database on port 5438
```

```bash
cp backend/.env.example backend/.env                 # then fill in the values
```

```bash
cd backend && mvn spring-boot:run
```

```bash
cd frontend && npm ci && npx ng serve                # http://localhost:4200
```

## License

[GNU Affero General Public License v3.0](LICENSE)
