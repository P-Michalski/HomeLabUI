#!/usr/bin/env bash
# Starts HomeLabUI: Caddy (HTTPS, the web app, /api forwarded) and the Spring Boot API, as the unprivileged user.
# If either stops, the other is stopped too, so Docker restarts the container as a whole.
set -euo pipefail

if [ "$(id -u)" = 0 ]; then
  # Volumes made by earlier versions (or by Docker) may belong to root.
  chown -R homelabui:homelabui /data /config /etc/caddy
  exec setpriv --reuid=homelabui --regid=homelabui --init-groups -- "$0" "$@"
fi

# The settings of the container, turned into what the Caddyfile reads.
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

caddy run --config /etc/caddy/Caddyfile --adapter caddyfile &
caddy_pid=$!
java -jar /app/app.jar &
java_pid=$!

stop() { kill -TERM "$java_pid" "$caddy_pid" 2>/dev/null || true; }
trap stop TERM INT

set +e
wait -n "$java_pid" "$caddy_pid"
status=$?
stop
wait "$java_pid" "$caddy_pid"
exit "$status"
