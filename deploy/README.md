# 24/7 deployment

This bundle runs MinuteWay on a VPS with Docker Compose, Caddy and automatic HTTPS.

1. Install Docker on the server.
2. Put this repository at `/opt/minuteway`.
3. Copy `deploy/.env.example` to `deploy/.env` and set the domain, secret and database password.
4. Point the domain's DNS A record at the server IP.
5. Open ports 80 and 443 in the firewall.
6. Start the stack:

```bash
cd /opt/minuteway/deploy
docker compose -f docker-compose.prod.yml up -d --build
```

For boot and crash recovery, install the systemd unit:

```bash
sudo cp systemd/minuteway.service /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now minuteway
```

Seed demo data only if this is a demo server:

```bash
docker compose -f docker-compose.prod.yml exec -T backend python -m scripts.seed_demo
```
