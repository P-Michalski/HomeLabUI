#!/usr/bin/env bash
# =============================================================================
#  HomeLabUI installer
# =============================================================================
#  Installs (or updates) HomeLabUI with Docker Compose in one go:
#
#    curl -fsSL https://raw.githubusercontent.com/P-Michalski/HomeLabUI/main/install.sh | sudo bash
#
#  What it does:
#    1. checks that Docker and Docker Compose v2 are available;
#    2. creates the install directory (default /opt/homelabui) and downloads
#       docker-compose.yml into it;
#    3. on the first run writes .env with secrets generated for this server
#       (database password, token signing key, encryption key) – a later run
#       keeps them, so running it again is how you update;
#    4. pulls the images, starts the stack and waits until the app answers.
#
#  The first administrator is the same everywhere: login "Admin", password
#  "Zaq12wsxcde3!". The first sign-in has to replace them.
#
#  Options (after "bash -s --" when piping, e.g. "| sudo bash -s -- --port 80"):
#    --dir DIR         install directory                 (default /opt/homelabui)
#    --port PORT       port the app listens on           (default 8080)
#    --url URL         address people open               (default http://<server IP>:<port>)
#    --version VER     image version: 1.2.0, latest, edge (default latest)
#    --ref REF         git branch or tag to download docker-compose.yml from
#                                                        (default main, or v<VER> with --version)
#    --build           build the images from this checkout instead of pulling
#                      them (run the script from a clone of the repository)
#    --no-start        write the files but do not start the stack
#    -y, --yes         do not ask anything, take the defaults and options
#    -h, --help        show this help
# =============================================================================
set -euo pipefail

REPO="P-Michalski/HomeLabUI"
INSTALL_DIR="/opt/homelabui"
HTTP_PORT=""
FRONTEND_URL=""
VERSION=""
REF=""
BUILD=false
START=true
ASSUME_YES=false
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]:-$0}")" 2>/dev/null && pwd || pwd)"

# --- Output -------------------------------------------------------------------
if [ -t 1 ]; then
  BOLD=$'\e[1m'; GREEN=$'\e[32m'; YELLOW=$'\e[33m'; RED=$'\e[31m'; RESET=$'\e[0m'
else
  BOLD=""; GREEN=""; YELLOW=""; RED=""; RESET=""
fi
info()  { printf '%s==>%s %s\n' "$GREEN" "$RESET" "$*"; }
warn()  { printf '%s!!%s  %s\n' "$YELLOW" "$RESET" "$*" >&2; }
fail()  { printf '%sxx%s  %s\n' "$RED" "$RESET" "$*" >&2; exit 1; }

usage() { sed -n '2,/^# =====/p' "$0" 2>/dev/null | sed -e '$d' -e 's/^# \{0,1\}//' || true; }

# --- Options ------------------------------------------------------------------
while [ $# -gt 0 ]; do
  case "$1" in
    --dir) INSTALL_DIR="${2:?--dir needs a directory}"; shift 2 ;;
    --port) HTTP_PORT="${2:?--port needs a number}"; shift 2 ;;
    --url) FRONTEND_URL="${2:?--url needs an address}"; shift 2 ;;
    --version) VERSION="${2:?--version needs a version}"; shift 2 ;;
    --ref) REF="${2:?--ref needs a branch or tag}"; shift 2 ;;
    --build) BUILD=true; shift ;;
    --no-start) START=false; shift ;;
    -y|--yes) ASSUME_YES=true; shift ;;
    -h|--help) usage; exit 0 ;;
    *) fail "Unknown option: $1 (see --help)" ;;
  esac
done

# Questions go to the terminal even when the script itself comes through a pipe.
ask() {
  local question="$1" default="$2" answer=""
  if [ "$ASSUME_YES" = true ] || ! { : </dev/tty; } 2>/dev/null; then
    printf '%s\n' "$default"; return
  fi
  printf '%s [%s]: ' "$question" "$default" >/dev/tty
  IFS= read -r answer </dev/tty || true
  printf '%s\n' "${answer:-$default}"
}

# --- Checks -------------------------------------------------------------------
command -v docker >/dev/null 2>&1 || fail "Docker is not installed. Install it first: https://docs.docker.com/engine/install/"
docker compose version >/dev/null 2>&1 || fail "Docker Compose v2 is missing (the 'docker compose' command). Install the docker-compose-plugin package."
docker info >/dev/null 2>&1 || fail "Cannot talk to Docker. Run this script with sudo, or add your user to the 'docker' group."

download() { # url file
  if command -v curl >/dev/null 2>&1; then curl -fsSL "$1" -o "$2"
  elif command -v wget >/dev/null 2>&1; then wget -qO "$2" "$1"
  else fail "Neither curl nor wget is installed."
  fi
}

http_ok() { # url
  if command -v curl >/dev/null 2>&1; then curl -fsS -o /dev/null --max-time 5 "$1" 2>/dev/null
  else wget -q -O /dev/null -T 5 "$1" 2>/dev/null
  fi
}

# Random secrets from the kernel's generator; only letters, digits, "+" and "/" so .env needs no quoting.
random_b64() { head -c "$1" /dev/urandom | base64 | tr -d '\n'; }
random_alnum() { head -c 48 /dev/urandom | base64 | tr -d '\n/+=' | cut -c1-"$1"; }

if [ "$BUILD" = true ] && [ ! -f "$SCRIPT_DIR/backend/Dockerfile" ]; then
  fail "--build needs the script to run from a clone of the repository (git clone https://github.com/$REPO)."
fi

# --- Files --------------------------------------------------------------------
mkdir -p "$INSTALL_DIR"
cd "$INSTALL_DIR"
ENV_FILE="$INSTALL_DIR/.env"
FIRST_INSTALL=true
[ -f "$ENV_FILE" ] && FIRST_INSTALL=false

if [ -z "$REF" ]; then
  # A release number (1.2.3) has its files under the tag v1.2.3; "latest", "edge" and the like use main.
  case "$VERSION" in [0-9]*.[0-9]*.[0-9]*) REF="v$VERSION" ;; *) REF="main" ;; esac
fi

if [ "$BUILD" = true ]; then
  info "Using docker-compose.yml from $SCRIPT_DIR"
  [ "$SCRIPT_DIR" = "$INSTALL_DIR" ] || cp "$SCRIPT_DIR/docker-compose.yml" "$INSTALL_DIR/docker-compose.yml"
else
  info "Downloading docker-compose.yml ($REF)"
  download "https://raw.githubusercontent.com/$REPO/$REF/docker-compose.yml" "$INSTALL_DIR/docker-compose.yml.new" \
    || fail "Could not download docker-compose.yml for '$REF'."
  mv "$INSTALL_DIR/docker-compose.yml.new" "$INSTALL_DIR/docker-compose.yml"
fi

set_env() { # key value: replaces the line or appends it
  local key="$1" value="$2"
  if grep -q "^${key}=" "$ENV_FILE"; then
    local tmp; tmp="$(mktemp "$ENV_FILE.XXXXXX")"
    awk -v k="$key" -v v="$value" 'BEGIN{FS=OFS="="} $1==k {print k "=" v; next} {print}' "$ENV_FILE" > "$tmp"
    cat "$tmp" > "$ENV_FILE"; rm -f "$tmp"
  else
    printf '%s=%s\n' "$key" "$value" >> "$ENV_FILE"
  fi
}

# A /24 for the stack network that no existing Docker network uses.
pick_subnet() {
  local used candidate
  used="$(docker network ls -q | xargs docker network inspect --format '{{range .IPAM.Config}}{{.Subnet}} {{end}}' 2>/dev/null | tr '\n' ' ' || true)"
  for candidate in 172.30.231.0/24 172.30.232.0/24 172.31.231.0/24 10.231.231.0/24 192.168.231.0/24; do
    case " $used " in *" $candidate "*) ;; *) printf '%s\n' "$candidate"; return ;; esac
  done
  printf '172.30.231.0/24\n'
}

detect_ip() {
  local ip=""
  ip="$(ip -4 route get 1.1.1.1 2>/dev/null | awk '{for (i=1;i<NF;i++) if ($i=="src") {print $(i+1); exit}}')" || true
  [ -n "$ip" ] || ip="$(hostname -I 2>/dev/null | awk '{print $1}')" || true
  printf '%s\n' "${ip:-localhost}"
}

detect_tz() {
  local tz=""
  tz="$(timedatectl show -p Timezone --value 2>/dev/null)" || true
  [ -n "$tz" ] || tz="$(cat /etc/timezone 2>/dev/null)" || true
  [ -n "$tz" ] || tz="$(readlink /etc/localtime 2>/dev/null | sed 's#.*/zoneinfo/##')" || true
  printf '%s\n' "${tz:-UTC}"
}

if [ "$FIRST_INSTALL" = true ]; then
  info "First installation: generating secrets for this server"
  HTTP_PORT="${HTTP_PORT:-$(ask 'Port for HomeLabUI' 8080)}"
  case "$HTTP_PORT" in ''|*[!0-9]*) fail "Port must be a number: $HTTP_PORT" ;; esac
  FRONTEND_URL="${FRONTEND_URL:-$(ask 'Address people open (used in links and for passkeys)' "http://$(detect_ip):$HTTP_PORT")}"
  FRONTEND_URL="${FRONTEND_URL%/}"
  COOKIE_SECURE=false
  case "$FRONTEND_URL" in https://*) COOKIE_SECURE=true ;; esac

  umask 077
  cat > "$ENV_FILE" <<EOF
# HomeLabUI settings, written by install.sh on $(date -u +%Y-%m-%d). See .env.example for every option.
# Keep this file private and back it up: without ENCRYPTION_KEY stored secrets cannot be read.

# --- Secrets generated for this installation (do not change) ---
POSTGRES_PASSWORD=$(random_alnum 40)
JWT_SECRET=$(random_b64 66)
ENCRYPTION_KEY=$(random_b64 24)
ENCRYPTION_KEYS_PREVIOUS=

# --- Address and network ---
FRONTEND_URL=$FRONTEND_URL
CORS_ALLOWED_ORIGINS=$FRONTEND_URL
HTTP_PORT=$HTTP_PORT
HTTP_BIND=0.0.0.0
COOKIE_SECURE=$COOKIE_SECURE
EXTRA_TRUSTED_PROXIES=127.0.0.1
HOMELABUI_SUBNET=$(pick_subnet)
PASSKEYS_RP_ID=

# --- Images and other settings ---
HOMELABUI_VERSION=${VERSION:-latest}
HOMELABUI_REGISTRY=ghcr.io/p-michalski
TZ=$(detect_tz)
AUDIT_RETENTION_DAYS=365
POSTGRES_DB=homelabdb
POSTGRES_USER=homelabui
EOF
  chmod 600 "$ENV_FILE"
  umask 022
else
  info "Keeping the existing settings and secrets in $ENV_FILE"
  [ -n "$VERSION" ] && set_env HOMELABUI_VERSION "$VERSION"
  [ -n "$HTTP_PORT" ] && set_env HTTP_PORT "$HTTP_PORT"
  if [ -n "$FRONTEND_URL" ]; then set_env FRONTEND_URL "${FRONTEND_URL%/}"; set_env CORS_ALLOWED_ORIGINS "${FRONTEND_URL%/}"; fi
  chmod 600 "$ENV_FILE"
fi

if [ "$START" = false ]; then
  info "Files are ready in $INSTALL_DIR. Start with: cd $INSTALL_DIR && docker compose up -d"
  exit 0
fi

# --- Start --------------------------------------------------------------------
if [ "$BUILD" = true ]; then
  info "Building the images from $SCRIPT_DIR (this takes a few minutes)"
  docker compose --env-file "$ENV_FILE" -f "$INSTALL_DIR/docker-compose.yml" -f "$SCRIPT_DIR/docker-compose.build.yml" \
    --project-directory "$SCRIPT_DIR" up -d --build --remove-orphans
else
  info "Pulling the images"
  docker compose pull
  info "Starting HomeLabUI"
  docker compose up -d --remove-orphans
fi

PORT="$(grep '^HTTP_PORT=' "$ENV_FILE" | cut -d= -f2)"
URL="$(grep '^FRONTEND_URL=' "$ENV_FILE" | cut -d= -f2-)"
info "Waiting for the app to answer (the first start creates the database, up to 3 minutes)"
for _ in $(seq 1 90); do
  if http_ok "http://127.0.0.1:${PORT:-8080}/api/auth/features"; then
    printf '\n%sHomeLabUI is running:%s %s\n\n' "$BOLD" "$RESET" "$URL"
    if [ "$FIRST_INSTALL" = true ]; then
      printf '  Sign in with   login: %sAdmin%s   password: %sZaq12wsxcde3!%s\n' "$BOLD" "$RESET" "$BOLD" "$RESET"
      printf '  and set your own login, e-mail and password right away.\n\n'
    fi
    printf '  Settings and secrets: %s (back it up)\n' "$ENV_FILE"
    printf '  Update later:         cd %s && docker compose pull && docker compose up -d\n' "$INSTALL_DIR"
    printf '  Logs:                 cd %s && docker compose logs -f backend\n\n' "$INSTALL_DIR"
    exit 0
  fi
  sleep 2
done
warn "The app did not answer in time. Check the logs: cd $INSTALL_DIR && docker compose logs backend"
exit 1
