#!/usr/bin/env bash
# Creates a Debian LXC container on a Proxmox VE host and installs HomeLabUI in it (Docker inside the container).
# Run it in the shell of a Proxmox node:
#
#   bash -c "$(curl -fsSL https://raw.githubusercontent.com/P-Michalski/HomeLabUI/main/deploy/proxmox-lxc.sh)"
#
# Options are environment variables, for example  CTID=150 RAM=3072 bash -c "$(curl ...)":
#   CTID      container ID (default: the next free one)
#   NAME      host name (default: homelabui)
#   CORES     CPU cores (default: 2)
#   RAM       memory in MB (default: 2048)
#   DISK      disk size in GB (default: 10)
#   STORAGE   storage for the disk (default: the first one that holds containers)
#   BRIDGE    network bridge (default: vmbr0)
#   IP        "dhcp" (default) or an address with prefix such as 192.168.1.50/24, then also GATEWAY
#   HOMELABUI_HOST, HOMELABUI_REF, HOMELABUI_SOURCE, HOMELABUI_TLS, HOMELABUI_TRUSTED_PROXIES  are passed on to install.sh
#   HOMELABUI_ARCHIVE  a .tar.gz of the repository on this node (git archive --format=tar.gz HEAD), installed
#                      and built from instead of downloading from GitHub: for a private copy or no internet
set -euo pipefail

REPO="${HOMELABUI_REPO:-https://github.com/P-Michalski/HomeLabUI}"
REF="${HOMELABUI_REF:-main}"
RAW="${REPO/github.com/raw.githubusercontent.com}/${REF}"

say() { printf '\033[1;34m==>\033[0m %s\n' "$*"; }
fail() { printf '\033[1;31mError:\033[0m %s\n' "$*" >&2; exit 1; }

command -v pct >/dev/null || fail "run this on a Proxmox VE node (pct was not found)."
[ "$(id -u)" -eq 0 ] || fail "run this as root."

CTID="${CTID:-$(pvesh get /cluster/nextid)}"
NAME="${NAME:-homelabui}"
CORES="${CORES:-2}"
RAM="${RAM:-2048}"
DISK="${DISK:-10}"
BRIDGE="${BRIDGE:-vmbr0}"
IP="${IP:-dhcp}"
STORAGE="${STORAGE:-$(pvesm status -content rootdir 2>/dev/null | awk 'NR>1 && $3=="active" {print $1; exit}')}"
[ -n "$STORAGE" ] || fail "no storage for containers found; set STORAGE."
pct status "$CTID" >/dev/null 2>&1 && fail "container $CTID already exists; set CTID to a free ID."

# The newest Debian template, downloaded when it is not there yet.
TSTORE="$(pvesm status -content vztmpl 2>/dev/null | awk 'NR>1 && $3=="active" {print $1; exit}')"
[ -n "$TSTORE" ] || fail "no storage for container templates found."
TEMPLATE="$(pveam list "$TSTORE" 2>/dev/null | awk '/debian-13-standard/ {print $1}' | sort -V | tail -1)"
if [ -z "$TEMPLATE" ]; then
  say "Downloading the Debian 13 template"
  pveam update >/dev/null
  name="$(pveam available --section system | awk '/debian-13-standard.*amd64/ {print $2}' | sort -V | tail -1)"
  [ -n "$name" ] || fail "no Debian 13 template is available."
  pveam download "$TSTORE" "$name" >/dev/null
  TEMPLATE="$TSTORE:vztmpl/$name"
fi

net="name=eth0,bridge=$BRIDGE,ip=$IP"
[ "$IP" != dhcp ] && [ -n "${GATEWAY:-}" ] && net="$net,gw=$GATEWAY"

say "Creating container $CTID ($NAME) on $STORAGE: $CORES cores, $RAM MB, $DISK GB"
# Unprivileged, with nesting and keyctl, which Docker needs inside a container.
pct create "$CTID" "$TEMPLATE" \
  --hostname "$NAME" --cores "$CORES" --memory "$RAM" --swap 512 \
  --rootfs "$STORAGE:$DISK" --net0 "$net" \
  --unprivileged 1 --features nesting=1,keyctl=1 --onboot 1 \
  --ostype debian --tags homelabui \
  --description "HomeLabUI, installed by deploy/proxmox-lxc.sh" >/dev/null
pct start "$CTID"

say "Waiting for the network"
for _ in $(seq 1 30); do
  pct exec "$CTID" -- getent hosts deb.debian.org >/dev/null 2>&1 && break
  sleep 2
done
pct exec "$CTID" -- bash -c "apt-get update -qq && DEBIAN_FRONTEND=noninteractive apt-get install -y -qq curl ca-certificates >/dev/null"

say "Installing HomeLabUI in the container"
# Only a ref someone asked for is passed on; otherwise the installer picks the newest release.
settings=(HOMELABUI_REPO="$REPO" HOMELABUI_REF="${HOMELABUI_REF:-}" HOMELABUI_HOST="${HOMELABUI_HOST:-}" HOMELABUI_TLS="${HOMELABUI_TLS:-internal}"
  HOMELABUI_TRUSTED_PROXIES="${HOMELABUI_TRUSTED_PROXIES:-}")
if [ -n "${HOMELABUI_ARCHIVE:-}" ]; then
  [ -f "$HOMELABUI_ARCHIVE" ] || fail "$HOMELABUI_ARCHIVE was not found."
  pct push "$CTID" "$HOMELABUI_ARCHIVE" /tmp/homelabui-src.tar.gz
  pct exec "$CTID" -- bash -c "mkdir -p /opt/homelabui/src && tar -xzf /tmp/homelabui-src.tar.gz -C /opt/homelabui/src && rm /tmp/homelabui-src.tar.gz"
  pct exec "$CTID" -- env "${settings[@]}" HOMELABUI_SOURCE=1 bash /opt/homelabui/src/deploy/install.sh
else
  pct exec "$CTID" -- env "${settings[@]}" HOMELABUI_SOURCE="${HOMELABUI_SOURCE:-0}" \
    bash -c "curl -fsSL '$RAW/deploy/install.sh' | bash"
fi

if [ -n "${HOMELABUI_ARCHIVE:-}" ]; then
  say "Done. Container $CTID; to update, unpack a newer archive into /opt/homelabui/src there and run deploy/install.sh again."
else
  say "Done. Container $CTID; update the app later with:  pct exec $CTID -- bash -c \"curl -fsSL $RAW/deploy/install.sh | bash\""
fi
