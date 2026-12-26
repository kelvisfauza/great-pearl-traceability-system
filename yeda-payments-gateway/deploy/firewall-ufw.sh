#!/usr/bin/env bash
# Minimal firewall for the gateway server. Run on the server, by its administrator, after review.
#   ADMIN_SSH_CIDR=203.0.113.10/32 sudo -E bash deploy/firewall-ufw.sh          # shows the plan
#   ADMIN_SSH_CIDR=203.0.113.10/32 APPLY=yes sudo -E bash deploy/firewall-ufw.sh  # applies it
# Inbound: SSH from the administrator's address only, 80 (certificate renewal) and 443.
# Outbound: DNS, time, HTTP/HTTPS only. Everything else is refused.
set -euo pipefail
: "${ADMIN_SSH_CIDR:?set ADMIN_SSH_CIDR to the administrator address allowed to use SSH, e.g. 203.0.113.10/32}"
if [[ "$ADMIN_SSH_CIDR" == "0.0.0.0/0" ]]; then echo "Refusing to open SSH to everyone." >&2; exit 1; fi

rules=(
  "default deny incoming"
  "default deny outgoing"
  "allow in proto tcp from ${ADMIN_SSH_CIDR} to any port 22"
  "allow in 80/tcp"
  "allow in 443/tcp"
  "allow out 53"
  "allow out 123/udp"
  "allow out 80/tcp"
  "allow out 443/tcp"
)
if [[ "${APPLY:-no}" != "yes" ]]; then
  echo "Plan only (set APPLY=yes to apply):"; printf '  ufw %s\n' "${rules[@]}"; exit 0
fi
for rule in "${rules[@]}"; do ufw $rule; done
ufw --force enable
ufw status verbose
