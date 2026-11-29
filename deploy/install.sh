#!/usr/bin/env bash
# Installs or updates HomeLabUI on a Debian or Ubuntu host with Docker.
#
#   curl -fsSL https://raw.githubusercontent.com/P-Michalski/HomeLabUI/main/deploy/install.sh | bash
#
# Running it again updates the app and keeps its data and settings. Options are environment variables:
#   HOMELABUI_HOST    the name or address people open, e.g. homelab.lan (default: this host's IP address)
#   HOMELABUI_DIR     where it is installed (default: /opt/homelabui)
#   HOMELABUI_REF     the Git branch or tag to install (default: the newest release, or main before the first one)
#   HOMELABUI_SOURCE  1 builds the images from the source code instead of downloading them; source code
#                     unpacked in $HOMELABUI_DIR/src beforehand (without .git) is used as it is
#   HOMELABUI_TLS     "internal" (default) or an e-mail address for a Let's Encrypt certificate
set -euo pipefail

REPO="${HOMELABUI_REPO:-https://github.com/P-Michalski/HomeLabUI}"
DIR="${HOMELABUI_DIR:-/opt/homelabui}"
SOURCE="${HOMELABUI_SOURCE:-0}"

say() { printf '\033[1;34m==>\033[0m %s\n' "$*"; }
fail() { printf '\033[1;31mError:\033[0m %s\n' "$*" >&2; exit 1; }

[ "$(id -u)" -eq 0 ] || fail "run this as root (for example with sudo)."
command -v apt-get >/dev/null || fail "this installer supports Debian and Ubuntu. Elsewhere, use deploy/compose.yaml by hand (see docs/deployment.md)."

need=()
for tool in curl openssl ca-certificates; do
  if [ "$tool" = ca-certificates ]; then [ -d /etc/ssl/certs ] || need+=("$tool"); else command -v "$tool" >/dev/null || need+=("$tool"); fi
done
[ "$SOURCE" = 1 ] && ! command -v git >/dev/null && need+=(git)
if [ ${#need[@]} -gt 0 ]; then
  say "Installing ${need[*]}"
  apt-get update -qq && DEBIAN_FRONTEND=noninteractive apt-get install -y -qq "${need[@]}" >/dev/null
fi

if ! command -v docker >/dev/null || ! docker compose version >/dev/null 2>&1; then
  say "Installing Docker"
  curl -fsSL https://get.docker.com | sh >/dev/null
fi
systemctl enable --now docker >/dev/null 2>&1 || true

# The newest release, unless a branch or tag was asked for.
if [ -z "${HOMELABUI_REF:-}" ]; then
  API="${REPO/github.com/api.github.com/repos}/releases/latest"
  REF="$(curl -fsSL "$API" 2>/dev/null | grep -m1 '"tag_name"' | cut -d'"' -f4 || true)"
  REF="${REF:-main}"
else
  REF="$HOMELABUI_REF"
fi
RAW="${REPO/github.com/raw.githubusercontent.com}/${REF}"
# A release tag v1.2.3 runs the images of version 1.2.3.
case "$REF" in v[0-9]*.[0-9]*.[0-9]*) RELEASE="${REF#v}" ;; *) RELEASE="" ;; esac

mkdir -p "$DIR"
cd "$DIR"

if [ "$SOURCE" = 1 ]; then
  if [ -d src/.git ]; then
    say "Updating the source code ($REF)"
    git -C src fetch -q --depth 1 origin "$REF" && git -C src checkout -q --force FETCH_HEAD
  elif [ -f src/deploy/compose.yaml ]; then
    say "Using the source code already in $DIR/src"
  else
    say "Downloading the source code ($REF)"
    git clone -q --depth 1 --branch "$REF" "$REPO" src
  fi
  cp src/deploy/compose.yaml compose.yaml
else
  say "Downloading compose.yaml ($REF)"
  curl -fsSL "$RAW/deploy/compose.yaml" -o compose.yaml
fi

# Settings and secrets are written once and kept on updates.
if [ ! -f .env ]; then
  ip="$(hostname -I 2>/dev/null | awk '{print $1}')"
  host="${HOMELABUI_HOST:-${ip:-localhost}}"
  site="$host"
  others=""
  if [ -n "$ip" ] && [ "$ip" != "$host" ]; then site="$host, $ip"; others="https://$ip"; fi
  admin_password="Hl$(openssl rand -hex 8)7!"
  say "Writing the settings to $DIR/.env"
  umask 077
  cat > .env <<EOF
# HomeLabUI settings, written by install.sh on $(date -u +%Y-%m-%d). See docs/deployment.md.
# Keep a copy of this file: without ENCRYPTION_KEY the stored passwords of integrations cannot be read.

# The addresses Caddy answers on, and the one links and passkeys use.
HOMELABUI_SITE=$site
HOMELABUI_TLS=${HOMELABUI_TLS:-internal}
HOMELABUI_DEFAULT_SNI=${ip:-$host}
FRONTEND_URL=https://$host
CORS_ALLOWED_ORIGINS=${others:-https://$host}

# Images to run: latest, or a released version such as 1.0.0.
HOMELABUI_VERSION=latest
HOMELABUI_SRC=$DIR/src

POSTGRES_USER=homelabui
POSTGRES_PASSWORD=$(openssl rand -hex 24)
JWT_SECRET=$(openssl rand -base64 48 | tr -d '\n')
ENCRYPTION_KEY=$(openssl rand -hex 16)

# The first administrator, created when the database is empty. Change the password after signing in.
ADMIN_DEFAULT_USERNAME=admin
ADMIN_DEFAULT_EMAIL=admin@homelabui.local
ADMIN_DEFAULT_PASSWORD=$admin_password

# Optional: e-mail for password reset and notifications.
MAIL_HOST=
MAIL_PORT=587
MAIL_USERNAME=
MAIL_PASSWORD=
MAIL_FROM=homelabui@homelabui.local

# Optional: sign-in with GitHub or Google (both ID and secret of a provider).
GITHUB_CLIENT_ID=
GITHUB_CLIENT_SECRET=
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
EOF
  umask 022
  first_install=1
fi

# Moving to a release: the images of that version (kept when someone pinned another value by hand).
if [ -n "$RELEASE" ] && grep -qE '^HOMELABUI_VERSION=(latest|[0-9]+\.[0-9]+\.[0-9]+.*)$' .env; then
  sed -i "s/^HOMELABUI_VERSION=.*/HOMELABUI_VERSION=$RELEASE/" .env
fi

if [ "$SOURCE" = 1 ]; then
  say "Building the images (this takes a few minutes)"
  export HOMELABUI_APP_VERSION="${HOMELABUI_APP_VERSION:-${RELEASE:-$(git -C src describe --tags --always 2>/dev/null || echo dev)}}"
  # Agents compare their version with this one to offer an update: a hash of the agent's own source, so a new
  # build of the rest of the app does not ask to update agents that did not change.
  export HOMELABUI_AGENT_VERSION="src-$(cd src/agent && find . -type f \( -name '*.go' -o -name go.mod \) | LC_ALL=C sort | xargs cat | sha256sum | cut -c1-10)"
  docker compose build --pull -q
else
  say "Downloading the images"
  docker compose pull -q
fi
say "Starting HomeLabUI"
docker compose up -d --remove-orphans

url="$(grep '^FRONTEND_URL=' .env | cut -d= -f2-)"
say "Waiting for the app to answer"
for _ in $(seq 1 90); do
  host_only="${url#https://}"
  if curl -fsk -o /dev/null --resolve "$host_only:443:127.0.0.1" "$url/api/auth/providers"; then ready=1; break; fi
  sleep 2
done
[ "${ready:-0}" = 1 ] || fail "the app did not answer within 3 minutes. See: cd $DIR && docker compose logs backend"

docker image prune -f >/dev/null 2>&1 || true

echo
say "HomeLabUI ${RELEASE:-($REF)} is running at $url"
if [ "${first_install:-0}" = 1 ]; then
  echo "    Sign in as admin with the password: $admin_password"
  echo "    (it is also in $DIR/.env; change it after signing in)"
fi
echo "    The certificate comes from Caddy's own authority. To trust it on a device, and to use passkeys,"
echo "    install $url/homelabui-ca.crt as a trusted root certificate."
echo "    Update later by running this installer again."
