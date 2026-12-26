#!/usr/bin/env bash
# Shows which public IPv4 address this server's outgoing connections really come from.
# Harmless: it asks two independent "what is my address" services and sends nothing to Yo.
#   bash deploy/verify-egress-ip.sh                # prints the address seen
#   EXPECTED_IP=203.0.113.10 bash deploy/verify-egress-ip.sh   # also compares
# Run it on the server itself, several times over a few days and after a reboot,
# before giving the address to Yo. An address assigned in a hosting control panel is
# not proof: only what outside services see counts.
set -euo pipefail
a="$(curl -4 -fsS --max-time 15 https://api.ipify.org)"
b="$(curl -4 -fsS --max-time 15 https://checkip.amazonaws.com | tr -d '[:space:]')"
echo "Seen by service 1: $a"
echo "Seen by service 2: $b"
if [[ "$a" != "$b" ]]; then echo "RESULT: the two services disagree. Outgoing address is NOT confirmed." >&2; exit 1; fi
if [[ -n "${EXPECTED_IP:-}" && "$a" != "$EXPECTED_IP" ]]; then
  echo "RESULT: outgoing address $a is not the expected $EXPECTED_IP. Do not give it to Yo yet." >&2; exit 1
fi
echo "RESULT: outgoing IPv4 address at $(date -u +%FT%TZ) is $a"
