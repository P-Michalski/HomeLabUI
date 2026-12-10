#!/usr/bin/env bash
# Installs or updates HomeLabUI on a Debian or Ubuntu host with Docker.
#
#   curl -fsSL https://raw.githubusercontent.com/P-Michalski/HomeLabUI/main/deploy/install.sh | bash
#
# Running it again updates the app and keeps its data and settings. Options are environment variables:
#   HOMELABUI_HOST    the name or address people open, e.g. homelab.lan (default: this host's IP address)
#   HOMELABUI_DIR     where it is installed (default: /opt/homelabui)
#   HOMELABUI_REF     the Git branch or tag to install (default: the newest release, or main before the first one)
#   HOMELABUI_SOURCE  1 builds the image from the source code instead of downloading them; source code
#                     unpacked in $HOMELABUI_DIR/src beforehand (without .git) is used as it is
#   HOMELABUI_TLS     "internal" (default), an e-mail address for a Let's Encrypt certificate, or "off" for plain
#                     HTTP behind your own reverse proxy that does HTTPS (then HOMELABUI_HOST is its public name)
#   HOMELABUI_TRUSTED_PROXIES  with HOMELABUI_TLS=off: the address of that reverse proxy (e.g. 192.168.1.5)
#
# Every installation gets its own secrets (database password, token key, encryption key) in $HOMELABUI_DIR/.env.
# The first administrator is the same everywhere: login "Admin", password "Zaq12wsxcde3!"; the first sign-in has to
# replace them. The mail server is set in the app (Notifications > E-mail server).
set -euo pipefail

REPO="${HOMELABUI_REPO:-https://github.com/P-Michalski/HomeLabUI}"
DIR="${HOMELABUI_DIR:-/opt/homelabui}"
SOURCE="${HOMELABUI_SOURCE:-0}"

say() { printf '\033[1;34m==>\033[0m %s\n' "$*"; }
fail() { printf '\033[1;31mError:\033[0m %s\n' "$*" >&2; exit 1; }

[ "$(id -u)" -eq 0 ] || fail "run this as root (for example with sudo)."
TLS="${HOMELABUI_TLS:-internal}"
case "$TLS" in internal|off|*@*) ;; *) fail "HOMELABUI_TLS must be internal, off or an e-mail address." ;; esac

need=()
for tool in curl openssl ca-certificates; do
  if [ "$tool" = ca-certificates ]; then [ -d /etc/ssl/certs ] || need+=("$tool"); else command -v "$tool" >/dev/null || need+=("$tool"); fi
done
[ "$SOURCE" = 1 ] && ! command -v git >/dev/null && need+=(git)
# Missing tools and Docker are installed on Debian and Ubuntu; elsewhere they have to be there already.
if [ ${#need[@]} -gt 0 ]; then
  command -v apt-get >/dev/null || fail "please install ${need[*]} first (this installer installs them only on Debian and Ubuntu)."
  say "Installing ${need[*]}"
  apt-get update -qq && DEBIAN_FRONTEND=noninteractive apt-get install -y -qq "${need[@]}" >/dev/null
fi

if ! command -v docker >/dev/null || ! docker compose version >/dev/null 2>&1; then
  command -v apt-get >/dev/null || fail "please install Docker with the Compose plugin first: https://docs.docker.com/engine/install/"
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
# A release tag v1.2.3 runs the image of version 1.2.3.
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
  tz="$(timedatectl show -p Timezone --value 2>/dev/null || true)"
  [ -n "$tz" ] || tz="$(cat /etc/timezone 2>/dev/null || true)"
  say "Writing the settings to $DIR/.env"
  umask 077
  cat > .env <<EOF
# HomeLabUI settings, written by install.sh on $(date -u +%Y-%m-%d). See docs/installation.md.
# Keep a copy of this file: without ENCRYPTION_KEY the stored passwords of integrations cannot be read.
# Not here on purpose: the first administrator (login Admin, password Zaq12wsxcde3!, replaced at the first
# sign-in) and the mail server (set in the app under Notifications > E-mail server).

# The addresses Caddy answers on, and the one links and passkeys use.
HOMELABUI_SITE=$site
# internal (Caddy's own authority), an e-mail address (Let's Encrypt), or off (HTTP behind your own reverse proxy)
HOMELABUI_TLS=$TLS
HOMELABUI_DEFAULT_SNI=${ip:-$host}
HOMELABUI_TRUSTED_PROXIES=${HOMELABUI_TRUSTED_PROXIES:-}
FRONTEND_URL=https://$host
CORS_ALLOWED_ORIGINS=${others:-https://$host}

# The image to run (change it to use your own build or registry), and its version: edge (newest development
# build), latest (newest release) or a release such as 1.0.0.
HOMELABUI_IMAGE=ghcr.io/p-michalski/homelabui
HOMELABUI_VERSION=edge
HOMELABUI_SRC=$DIR/src
TZ=${tz:-UTC}

# Secrets of this installation; do not change them (see docs/installation.md, "Secrets").
POSTGRES_USER=homelabui
POSTGRES_PASSWORD=$(openssl rand -hex 24)
JWT_SECRET=$(openssl rand -base64 64 | tr -d '\n')
ENCRYPTION_KEY=$(openssl rand -hex 16)
EOF
  umask 022
  first_install=1
fi
chmod 600 .env

# Moving to a release: the image of that version (kept when someone pinned another value by hand).
if [ -n "$RELEASE" ] && grep -qE '^HOMELABUI_VERSION=(latest|edge|[0-9]+\.[0-9]+\.[0-9]+.*)$' .env; then
  sed -i "s/^HOMELABUI_VERSION=.*/HOMELABUI_VERSION=$RELEASE/" .env
fi

if [ "$SOURCE" = 1 ]; then
  say "Building the image (this takes a few minutes)"
  export HOMELABUI_APP_VERSION="${HOMELABUI_APP_VERSION:-${RELEASE:-$(git -C src describe --tags --always 2>/dev/null || echo dev)}}"
  # Agents compare their version with this one to offer an update: a hash of the agent's own source, so a new
  # build of the rest of the app does not ask to update agents that did not change.
  HOMELABUI_AGENT_VERSION="src-$(cd src/agent && find . -type f \( -name '*.go' -o -name go.mod \) | LC_ALL=C sort | xargs cat | sha256sum | cut -c1-10)"
  export HOMELABUI_AGENT_VERSION
  docker compose build --pull -q
else
  say "Downloading the images"
  docker compose pull -q
fi
say "Starting HomeLabUI"
docker compose up -d --remove-orphans

url="$(grep '^FRONTEND_URL=' .env | cut -d= -f2-)"
tls_now="$(grep '^HOMELABUI_TLS=' .env | cut -d= -f2-)"
http_port="$(grep '^HOMELABUI_HTTP_PORT=' .env | cut -d= -f2- || true)"
say "Waiting for the app to answer (the first start creates the database)"
for _ in $(seq 1 90); do
  if [ "$tls_now" = off ]; then
    check=(curl -fs -o /dev/null "http://127.0.0.1:${http_port:-80}/api/auth/features")
  else
    host_only="${url#https://}"
    check=(curl -fsk -o /dev/null --resolve "$host_only:443:127.0.0.1" "$url/api/auth/features")
  fi
  if "${check[@]}"; then ready=1; break; fi
  sleep 2
done
[ "${ready:-0}" = 1 ] || fail "the app did not answer within 3 minutes. See: cd $DIR && docker compose logs app"

docker image prune -f >/dev/null 2>&1 || true

echo
say "HomeLabUI ${RELEASE:-($REF)} is running at $url"
if [ "${first_install:-0}" = 1 ]; then
  echo "    Sign in with login Admin and password Zaq12wsxcde3! and set your own login, e-mail and password"
  echo "    right away; until then the account can do nothing else."
fi
echo "    Settings and secrets: $DIR/.env (keep a copy of it)."
if [ "$tls_now" = internal ]; then
  echo "    The certificate comes from Caddy's own authority. To trust it on a device, and to use passkeys,"
  echo "    install $url/homelabui-ca.crt as a trusted root certificate."
fi
echo "    Update later by running this installer again."
