#!/bin/bash
# Keeps the sandbox runtime warm. The runtime idle timeout is 20 minutes.
while true; do
  curl -sS -m 5 http://localhost:60000/health >/dev/null 2>&1
  sleep 300
done
