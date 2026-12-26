# Deployment guide (for later, after review)

Nothing in this guide has been carried out. No server was created, bought or changed.

## Prerequisites to confirm first

1. **The server.** A DigitalOcean Droplet that YEDA demonstrably controls. A Droplet was billed
   last month, but its address, who can log in, and what else runs on it are **not verified**.
   Confirm in the DigitalOcean control panel: owner account, region, public IPv4, SSH access,
   existing workload. Prefer a Droplet used for nothing else (Ubuntu LTS, smallest size is enough).
2. **A fixed outgoing address.** A Droplet keeps its public IPv4 for as long as it exists; destroying
   or rebuilding it can change the address. If a DigitalOcean Reserved IP is used so the address
   survives a rebuild, note that outgoing traffic does **not** use it unless the Droplet's default
   route is changed to the anchor gateway (DigitalOcean: "How to Send Outbound Traffic Over a
   Reserved IP"). Whatever is chosen, only the measured address counts (step 5).
3. **A host name** for the gateway (for example `pay.<yeda domain>`) with a DNS A record to the
   server, so a public HTTPS certificate can be issued.
4. **From Yo:** the current API specification; confirmation of the open items in
   `YO_API_CONTRACT.md`; a sandbox account; how to submit the address for allowlisting and
   whether more than one address can be listed (useful while moving over).
5. **A named administrator** for the server (SSH key, their own fixed address for SSH) and a second
   person who knows where the secrets are kept.

## Steps

```bash
# 1. Server basics (as the administrator)
sudo apt update && sudo apt -y upgrade && sudo apt -y install ufw chrony python3-venv
sudo timedatectl set-ntp true

# 2. Firewall: review the plan, then apply
ADMIN_SSH_CIDR=<admin address>/32 sudo -E bash deploy/firewall-ufw.sh
ADMIN_SSH_CIDR=<admin address>/32 APPLY=yes sudo -E bash deploy/firewall-ufw.sh

# 3. Code and settings
sudo mkdir -p /opt/yeda-gateway /etc/yeda-gateway
sudo cp -r app fixtures requirements.txt /opt/yeda-gateway/
sudo python3 -m venv /opt/yeda-gateway/.venv
sudo /opt/yeda-gateway/.venv/bin/pip install -r /opt/yeda-gateway/requirements.txt
sudo install -m 600 -o root -g root .env.example /etc/yeda-gateway/gateway.env
sudoedit /etc/yeda-gateway/gateway.env          # fill in; keep GATEWAY_PAYOUTS_ENABLED=false

# 4. Service + HTTPS (systemd option; Caddy from its official apt repository)
sudo cp deploy/yeda-gateway.service /etc/systemd/system/
sudo systemctl daemon-reload && sudo systemctl enable --now yeda-gateway
sudo cp deploy/Caddyfile /etc/caddy/Caddyfile   # first replace {$GATEWAY_DOMAIN} with the gateway host name
sudo systemctl reload caddy
curl -fsS https://<gateway host>/healthz        # {"status":"ok"}

# 5. Measure the outgoing address (harmless; nothing is sent to Yo)
bash deploy/verify-egress-ip.sh
```

Container option instead of steps 3-4: `GATEWAY_DOMAIN=<gateway host> docker compose up -d --build`
(the env file is still `/etc/yeda-gateway/gateway.env`; set `GATEWAY_DB_PATH=/var/lib/yeda-gateway/gateway.db`).

## Proving the address and the allowlisting, without any payment

| Stage | Check | Proves |
| --- | --- | --- |
| A | `verify-egress-ip.sh` on the server, repeated over several days and after a reboot | The address outgoing traffic really uses, and that it is stable |
| B | `YO_MODE=sandbox` with Yo **sandbox** credentials, then `python3 tools/gateway_call.py balance` | The gateway reaches Yo and the XML is accepted. Moves no money |
| C | Give Yo the address from A; wait for their written confirmation | Allowlisting requested |
| D | Production settings on the production instance, **payouts still off**, then `gateway_call.py balance` | `200` with balances = Yo accepts this address. `502 provider_ip_not_allowlisted` (Yo code -21) = not allowlisted yet |
| E | `gateway_call.py status <a reference Yo already knows>` | Status lookups work from this address |

Only after A-E, the open contract items and the integration review should
`GATEWAY_PAYOUTS_ENABLED=true` and `GATEWAY_MAX_PAYOUT_UGX` be set, starting with one small,
normally approved payout that Fauza chooses.

**Do not state that the address is fixed, that the gateway is deployed, or that Yo has allowlisted
it until stages A, D and Yo's confirmation are recorded with dates.**

## Operations

- Logs: `journalctl -u yeda-gateway` (JSON lines). Alert on `payout_outcome` with `state":"uncertain`,
  on `payout_outcome_not_saved`, and on `startup_marked_uncertain`.
- Backup `/var/lib/yeda-gateway/gateway.db` daily (SQLite `.backup`). Losing it loses duplicate
  protection for past references, so **never start with an empty database after payouts began**;
  restore the latest backup first and reconcile anything sent after it.
- Updates: stop the service only when no payout is in flight; a payout interrupted by a restart
  is marked `uncertain` on purpose.
- Rollback: set `YO_GATEWAY_ENABLED` off on the caller side (see `INTEGRATION_PLAN.md`); the
  gateway's records stay for reconciliation.

## Not verified in this build

- The Docker image and compose file were written but not built (no Docker in the build sandbox).
- The systemd unit and firewall script were not run on a server (the script's plan output and
  shell syntax were checked). The Caddyfile passed `caddy validate`.
- No real certificate was issued. No request went to Yo's sandbox or production.
