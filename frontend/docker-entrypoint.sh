#!/bin/sh
# Turns the settings of the web container into what the Caddyfile reads, then starts Caddy.
set -eu

tls="${HOMELABUI_TLS:-internal}"
case "$tls" in
  internal|"") mode=internal ;;
  off|none|http) mode=off ;;
  *@*) mode=acme ;;
  *) echo "HOMELABUI_TLS must be internal, off or an e-mail address, not: $tls" >&2; exit 1 ;;
esac
export HOMELABUI_TLS_MODE="$mode"

if [ "$mode" = off ]; then
  # Plain HTTP for any name: your own reverse proxy in front does HTTPS.
  export HOMELABUI_SITE_ADDRESS="http://:80"
else
  export HOMELABUI_SITE_ADDRESS="${HOMELABUI_SITE:-localhost}"
fi

options=/etc/caddy/options.caddy
: > "$options"
if [ -n "${HOMELABUI_TRUSTED_PROXIES:-}" ]; then
  printf 'servers {\n\ttrusted_proxies static %s\n}\n' "$(echo "$HOMELABUI_TRUSTED_PROXIES" | tr ',' ' ')" > "$options"
fi

exec "$@"
