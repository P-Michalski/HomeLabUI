#!/usr/bin/env bash
# Installs the HomeLabUI agent on this host, written by HomeLabUI at @SERVER@.
# The command on the Agents page checks this script's SHA-256 before running it; the script checks the agent
# program and the certificate authority against the SHA-256 sums below, so nothing unverified is installed even
# while HomeLabUI's certificate is not trusted yet.
#
#   bash install.sh --code ABCD-1234 [--allow service:nginx,container:*,reboot,updates,agent-update]
#   bash install.sh --update [--allow agent-update]
#                                 replaces the program, keeps the token and the settings; --allow adds permissions
#   bash install.sh --uninstall
set -euo pipefail

SERVER='@SERVER@'
CURL_TLS='@CURL_TLS@'
CA_SHA256='@CA_SHA256@'
declare -A AGENT_SHA256=([amd64]='@SHA256_AMD64@' [arm64]='@SHA256_ARM64@')

BIN=/usr/local/bin/homelabui-agent
DIR=/etc/homelabui-agent
UNIT=/etc/systemd/system/homelabui-agent.service

say() { printf '\033[1;34m==>\033[0m %s\n' "$*"; }
fail() { printf '\033[1;31mError:\033[0m %s\n' "$*" >&2; exit 1; }

code=""
allow=""
update=0
while [ $# -gt 0 ]; do
  case "$1" in
    --code) code="${2:-}"; shift 2 ;;
    --allow) allow="${2:-}"; shift 2 ;;
    --update) update=1; shift ;;
    --uninstall)
      [ "$(id -u)" -eq 0 ] || fail "run this as root."
      systemctl disable --now homelabui-agent 2>/dev/null || true
      rm -rf "$BIN" "$DIR" "$UNIT"
      systemctl daemon-reload 2>/dev/null || true
      say "The agent was removed from this host. Remove it on the Agents page in HomeLabUI as well."
      exit 0 ;;
    *) fail "unknown option $1" ;;
  esac
done

[ "$(id -u)" -eq 0 ] || fail "run this as root (for example with sudo): the agent reads systemd and Docker."
if [ "$update" = 1 ]; then
  [ -f "$DIR/agent.json" ] || fail "the agent is not installed here; use the install command from the Agents page."
else
  [ -n "$code" ] || fail "--code is missing; copy the whole command from the Agents page."
fi
command -v systemctl >/dev/null || fail "this host has no systemd; the agent needs it to run as a service."
command -v sha256sum >/dev/null || fail "sha256sum is missing."

case "$(uname -m)" in
  x86_64 | amd64) arch=amd64 ;;
  aarch64 | arm64) arch=arm64 ;;
  *) fail "this processor ($(uname -m)) is not supported; the agent is built for amd64 and arm64." ;;
esac
[ -n "${AGENT_SHA256[$arch]}" ] || fail "this HomeLabUI has no agent for $arch."

tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT

say "Downloading the agent ($arch)"
curl -fsSL $CURL_TLS "$SERVER/api/agent/download/$arch" -o "$tmp/agent"
echo "${AGENT_SHA256[$arch]}  $tmp/agent" | sha256sum -c --quiet - || fail "the downloaded agent does not match its checksum."

ca_option=()
if [ -n "$CA_SHA256" ]; then
  curl -fsSL $CURL_TLS "$SERVER/api/agent/ca.crt" -o "$tmp/ca.crt"
  echo "$CA_SHA256  $tmp/ca.crt" | sha256sum -c --quiet - || fail "the certificate authority does not match its checksum."
fi

say "Installing to $BIN"
systemctl stop homelabui-agent 2>/dev/null || true
install -m 0755 "$tmp/agent" "$BIN"
install -d -m 0700 "$DIR"
if [ -n "$CA_SHA256" ]; then
  install -m 0644 "$tmp/ca.crt" "$DIR/ca.crt"
  ca_option=(--ca-file "$DIR/ca.crt")
fi

if [ "$update" = 1 ]; then
  # The service starts again even when the permissions could not be added.
  if [ -n "$allow" ]; then
    "$BIN" allow --config "$DIR/agent.json" "$allow" || say "The permissions were not added; edit $DIR/agent.json."
  fi
  systemctl start homelabui-agent
  say "The agent was updated to $("$BIN" version) and keeps its settings."
  exit 0
fi

say "Connecting to HomeLabUI"
"$BIN" enroll --server "$SERVER" --code "$code" --allow "$allow" "${ca_option[@]}" --config "$DIR/agent.json"

cat > "$UNIT" <<'UNIT'
[Unit]
Description=HomeLabUI agent
Documentation=https://github.com/P-Michalski/HomeLabUI/blob/main/docs/agents.md
After=network-online.target docker.service
Wants=network-online.target

[Service]
ExecStart=/usr/local/bin/homelabui-agent run --config /etc/homelabui-agent/agent.json
Restart=always
RestartSec=10
# The agent only needs to read the system, talk to Docker and run systemctl; it writes nothing on its own.
ProtectHome=read-only
PrivateTmp=true
NoNewPrivileges=true

[Install]
WantedBy=multi-user.target
UNIT
systemctl daemon-reload
systemctl enable --now homelabui-agent >/dev/null
say "The agent is running. Its data appears in HomeLabUI within a minute."
echo "    Allowed actions: ${allow:-none}. Change them in $DIR/agent.json and restart: systemctl restart homelabui-agent"
