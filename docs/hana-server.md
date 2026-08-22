# hana-server

How Kura is hosted on `jimmy@hana-server`. Shared procedure: the `hana-deploy` skill.

Box: Ubuntu, **rootless Podman 5**, user `jimmy`, linger on. LAN `192.168.50.92`, Tailscale `100.86.84.22`. The Mac is `192.168.50.160` (`ssh macbook` from hana).

## Shape

```
browser  →  Caddy :80  →  127.0.0.1:8787  crypto-tax
         →  Caddy :80  →  127.0.0.1:8788  risu
         →  Caddy :80  →  127.0.0.1:8789  kura
```

| Public URL | Upstream |
| --- | --- |
| http://hana-server/ | `/var/www/hana` index |
| http://crypto.hana-server/ | `127.0.0.1:8787` |
| http://risu.hana-server/ | `127.0.0.1:8788` |
| http://kura.hana-server/ | `127.0.0.1:8789` |

Apps bind **localhost only**. UFW exposes **22 (LAN)** and **80 (LAN + Tailscale)**. Do not open 8789.

SPA owns `/` and `/api`. Do not put it under a path prefix (`/kura/…`).

## This app

| | |
| --- | --- |
| Deploy | `./scripts/deploy-hana.sh` |
| Port | `8789` (8787 crypto-tax, 8788 risu) |
| Quadlet | `~/.config/containers/systemd/kura.container` |
| Live sqlite | `~/kura-data/kura.db` |
| Env | `KURA_DB_PATH=/data/kura.db` `HOST=127.0.0.1` `PORT=8789` `SERVE_WEB=1` `Network=host` |
| Backup timer | `kura-backup.timer` (daily, ~01:00 UTC) |
| Hana spool | `~/kura-backups/` |
| Mac archive | `~/Documents/tax/kura-backups/` |

```bash
./scripts/deploy-hana.sh          # rsync, podman build on hana (amd64), restart Quadlet
./scripts/install-hana-backup.sh  # daily WAL snapshot → Mac
```

Do **not** `systemctl --user enable kura.service` — Quadlet units are generated; `enable` fails. `[Install] WantedBy=default.target` plus linger is enough. `daemon-reload` then `restart`.

Build **on hana**. The Mac is ARM.

## Caddy

`/etc/caddy/Caddyfile` block:

```
http://kura.hana-server {
    reverse_proxy 127.0.0.1:8789
}
```

```bash
sudo systemctl reload caddy
```

Link on `/var/www/hana/index.html`.

## DNS

MagicDNS only has **`hana-server`**. On the Mac `/etc/hosts`:

```
192.168.50.92	hana-server crypto.hana-server risu.hana-server kura.hana-server
```

```bash
dscacheutil -flushcache
sudo killall -HUP mDNSResponder
```

Chrome caches NXDOMAIN — use a new tab. Other devices: same names on the **router**.

## Firewall

Do not `ufw allow 8789`. Port 80 is already open to LAN + Tailscale.

## Backup

Daily oneshot: Python `sqlite3.Connection.backup()` (WAL-safe) → hash-named `kura-YYYYMMDD-*.db` + `latest.db` → `rsync` to the Mac as `jxhui@macbook`. Unchanged hash = no new file. Mac asleep = keep spool, retry next day.

SSH key: same as crypto-tax / risu, `~/.ssh/id_ed25519_cryptotax` on hana, `Host macbook` → `192.168.50.160`.
