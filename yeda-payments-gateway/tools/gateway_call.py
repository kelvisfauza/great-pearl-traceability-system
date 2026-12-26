#!/usr/bin/env python3
"""Signed read-only calls to the gateway, for checks after deployment.

Only balance, status lookup and reading a saved record are offered here. This tool
cannot send a payout. Credentials come from the environment and are never printed.

  GATEWAY_URL=https://pay.example.org GATEWAY_HMAC_KEY_ID=... GATEWAY_HMAC_SECRET=... \
    python3 tools/gateway_call.py balance
  ... python3 tools/gateway_call.py status AR-1a2b3c4d-1700000000000
  ... python3 tools/gateway_call.py record AR-1a2b3c4d-1700000000000
"""
from __future__ import annotations

import hashlib
import hmac
import json
import os
import secrets
import sys
import time

import httpx


def main() -> int:
    args = sys.argv[1:]
    if not args or args[0] not in {"balance", "status", "record"} or (args[0] != "balance" and len(args) != 2):
        print(__doc__)
        return 2
    base = os.environ["GATEWAY_URL"].rstrip("/")
    if not base.startswith("https://") and not base.startswith("http://127.0.0.1"):
        print("GATEWAY_URL must use https (plain http is allowed only for 127.0.0.1)")
        return 2
    key_id, secret = os.environ["GATEWAY_HMAC_KEY_ID"], os.environ["GATEWAY_HMAC_SECRET"]
    if args[0] == "balance":
        method, path, body = "POST", "/v1/yo/balance", b"{}"
    elif args[0] == "status":
        method, path, body = "POST", "/v1/yo/status", json.dumps({"reference": args[1]}).encode()
    else:
        method, path, body = "GET", f"/v1/yo/payouts/{args[1]}", b""
    timestamp, nonce = str(int(time.time())), secrets.token_hex(16)
    text = "\n".join(["v1", method, path, timestamp, nonce, hashlib.sha256(body).hexdigest()])
    headers = {
        "X-YEDA-Key-Id": key_id,
        "X-YEDA-Timestamp": timestamp,
        "X-YEDA-Nonce": nonce,
        "X-YEDA-Signature": hmac.new(secret.encode(), text.encode(), hashlib.sha256).hexdigest(),
        "Content-Type": "application/json",
    }
    response = httpx.request(method, base + path, content=body, headers=headers, timeout=90, trust_env=False)
    print(response.status_code, response.text)
    return 0 if response.status_code == 200 else 1


if __name__ == "__main__":
    raise SystemExit(main())
