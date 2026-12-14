#!/bin/bash
ROOT=/workspace/minuteway

while true; do
  if ! /usr/bin/docker info >/dev/null 2>&1; then
    /usr/bin/setsid /usr/bin/dockerd >/tmp/dockerd.log 2>&1 < /dev/null &
    sleep 8
  fi
  cd "$ROOT" || exit 1
  /usr/bin/docker compose up -d >/tmp/minuteway-compose.log 2>&1
  if ! pgrep -f '[k]eepalive.sh' >/dev/null; then
    /usr/bin/setsid "$ROOT/scripts/keepalive.sh" >/tmp/keepalive.log 2>&1 < /dev/null &
  fi
  sleep 20
done
