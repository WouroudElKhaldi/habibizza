# Deployment guide

## What you need first
| Thing | Note |
|---|---|
| Domain | Names `api.`, `staff.`, `table.` and `cdn.` |
| Virtual machine | Ubuntu 24.04, 4 CPU, 8 GB, region near Lebanon |
| Managed PostgreSQL 18 | Private network, point-in-time recovery, users `app`, `migrate`, `report` |
| Object storage with CDN | One bucket for photos, one for backups in another account |
| Container registry | |
| Apple Developer and Google Play accounts | In the restaurant's name. Approval can take days, so start early |
| Whish merchant account, SMS sender, Firebase project, error tracker | |

## First time
```bash
# as root on the new machine
apt-get update && apt-get -y upgrade
apt-get -y install docker.io docker-compose-v2 ufw fail2ban unattended-upgrades
ufw default deny incoming && ufw allow OpenSSH && ufw allow 80/tcp && ufw allow 443/tcp && ufw enable
adduser --disabled-password deploy && usermod -aG docker deploy
install -d -m 750 -o deploy /etc/pizzeria /opt/pizzeria
```
Then as `deploy`: copy `docker-compose.prod.yml` as `docker-compose.yml` and the `Caddyfile` to `/opt/pizzeria`; put `api.env`, `web.env` and `redis.env` (one line, `REDIS_PASSWORD=…`) in `/etc/pizzeria` with mode 600; add DNS records; limit SSH to your address or VPN.

Being in the `docker` group equals root. Only the deployment key may use this account.

## Each release
```bash
cd /opt/pizzeria
export DOMAIN=example.com REGISTRY=registry.example.com/pizzeria TAG=<commit>
docker compose pull
docker compose run --rm --env-from-file /etc/pizzeria/migrate.env api npx prisma migrate deploy
docker compose up -d --wait
curl -fsS "https://api.$DOMAIN/v1/health/ready"
```
`migrate.env` holds the `DATABASE_URL` of the `migrate` user. Plain Compose replaces containers with a short gap of a few seconds. Release outside opening hours until there are two machines.

## Going back
Set `TAG` to the previous commit and run `docker compose up -d --wait`. This works because migrations always fit the version before (see [migration plan](../07-database/migration-plan.md)).

## Clean stopping
On SIGTERM the API answers `ready` with 503, ends event streams with a "reconnect" hint, finishes open requests in 25 s, closes the database. The worker finishes its current job.

## After the first release
- [ ] `pnpm api owner:create`, sign in, turn on two-step sign-in
- [ ] Branch, hours, zones, currency, tables; print QR codes
- [ ] Pair the kitchen tablet and the till
- [ ] One real order each: cash, Whish 1 USD, table with split; then refund them
- [ ] Cause each alert once
- [ ] Restore drill
