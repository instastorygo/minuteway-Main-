#!/bin/bash
ROOT=/workspace/minuteway

if ! /usr/bin/docker info >/dev/null 2>&1; then
  /usr/bin/setsid /usr/bin/dockerd >/tmp/dockerd.log 2>&1 < /dev/null &
  for _ in $(seq 1 30); do
    /usr/bin/docker info >/dev/null 2>&1 && break
    sleep 1
  done
fi
cd "$ROOT" || exit 1
/usr/bin/docker compose up -d
if ! pgrep -f '[k]eepalive.sh' >/dev/null; then
  /usr/bin/setsid "$ROOT/scripts/keepalive.sh" >/tmp/keepalive.log 2>&1 < /dev/null &
fi
if ! pgrep -f '[w]atchdog.sh' >/dev/null; then
  /usr/bin/setsid "$ROOT/scripts/watchdog.sh" >/tmp/watchdog.log 2>&1 < /dev/null &
fi
