"""Local stand-in for Yo! Payments. Sandbox only; it never contacts Yo.

Replies follow the general formats in Yo's API Specification (3.3 success, 3.4 error,
3.5 pending). They were written from the specification, not captured from Yo's servers.
The last four digits of the Account pick the scenario for a payout.
"""
from __future__ import annotations

import asyncio
from dataclasses import dataclass, field

import httpx
from defusedxml import ElementTree as SafeET
from fastapi import FastAPI, Request
from fastapi.responses import PlainTextResponse

SCENARIOS = {
    "0001": "succeeded",
    "0002": "awaiting_authorization",
    "0003": "declined",
    "0004": "limit_reached",
    "0005": "indeterminate",
    "0006": "timeout",
    "0007": "garbage",
    "0008": "http_500",
    "0009": "connect_error",
    "0010": "ip_not_allowed",
    "0011": "possible_duplicate",
    "0012": "empty",
}


def _xml(inner: str) -> str:
    return f'<?xml version="1.0" encoding="UTF-8"?><AutoCreate><Response>{inner}</Response></AutoCreate>'


def _error(code: int, message: str, tx_status: str | None = None) -> str:
    tx = f"<TransactionStatus>{tx_status}</TransactionStatus>" if tx_status else ""
    return _xml(f"<Status>ERROR</Status><StatusCode>{code}</StatusCode><StatusMessage>{message}</StatusMessage>{tx}")


@dataclass
class MockYo:
    calls: list[dict[str, str]] = field(default_factory=list)
    bodies: list[str] = field(default_factory=list)
    transactions: dict[str, str] = field(default_factory=dict)  # our reference -> TransactionStatus
    balance_mode: str = "ok"
    status_mode: str = "normal"
    _serial: int = 0

    def count(self, method: str) -> int:
        return sum(1 for c in self.calls if c.get("Method") == method)

    def respond(self, body: str) -> tuple[str, str]:
        """Returns (kind, payload) where kind is 'xml', 'timeout', 'connect_error', 'http_500'."""
        self.bodies.append(body)
        request = SafeET.fromstring(body).find("Request")
        fields = {child.tag: (child.text or "") for child in request}
        self.calls.append(fields)
        method = fields.get("Method")
        if method == "acacctbalance":
            if self.balance_mode == "ip_not_allowed":
                return "xml", _error(-21, "Your IP address is not permitted to carry out transactions on this account.")
            if self.balance_mode == "timeout":
                return "timeout", ""
            return "xml", _xml(
                "<Status>OK</Status><StatusCode>0</StatusCode><Balance>"
                "<Currency><Code>UGX-MTNMM</Code><Balance>150000.00</Balance></Currency>"
                "<Currency><Code>UGX-WARIDMM</Code><Balance>50500.50</Balance></Currency>"
                "</Balance>"
            )
        if method == "actransactioncheckstatus":
            if self.status_mode == "timeout":
                return "timeout", ""
            reference = fields.get("PrivateTransactionReference", "")
            status = self.transactions.get(reference)
            if status is None:
                return "xml", _error(-30, "The transaction was not found in the system. Please verify your transaction reference.")
            code = {"SUCCEEDED": 0, "PENDING": 1}.get(status)
            if code is None:
                return "xml", _error(9, "Transaction did not complete", status)
            return "xml", _xml(
                f"<Status>OK</Status><StatusCode>{code}</StatusCode><TransactionStatus>{status}</TransactionStatus>"
                f"<TransactionReference>MOCK-{reference}</TransactionReference>"
            )
        if method == "acwithdrawfunds":
            return self._payout(fields)
        if method in {"acsendairtimemobile", "acdepositfunds"}:
            return self._payout(fields)
        return "xml", _error(-9999, "Invalid XML or unsupported method")

    def _payout(self, fields: dict[str, str]) -> tuple[str, str]:
        reference = fields.get("PrivateTransactionReference") or fields.get("ExternalReference") or ""
        scenario = SCENARIOS.get(fields.get("Account", "")[-4:], "accepted_pending")
        self._serial += 1
        tx_ref = f"MOCK-{reference or self._serial}"
        if scenario == "accepted_pending":
            self.transactions[reference] = "PENDING"
            return "xml", _xml(f"<Status>OK</Status><StatusCode>1</StatusCode><TransactionStatus>PENDING</TransactionStatus><TransactionReference>{tx_ref}</TransactionReference>")
        if scenario == "succeeded":
            self.transactions[reference] = "SUCCEEDED"
            return "xml", _xml(f"<Status>OK</Status><StatusCode>0</StatusCode><TransactionStatus>SUCCEEDED</TransactionStatus><TransactionReference>{tx_ref}</TransactionReference>")
        if scenario == "awaiting_authorization":
            self.transactions[reference] = "PENDING"
            return "xml", _error(-22, "This transaction requires extra authorization before it may be completed.")
        if scenario == "declined":
            self.transactions[reference] = "FAILED"
            return "xml", _error(26, f"Transaction declined for {fields.get('Account', '')}", "FAILED")
        if scenario == "limit_reached":
            return "xml", _error(-23, "This transaction has been declined because you have reached or exceeded one or more of your limits.")
        if scenario == "indeterminate":
            self.transactions[reference] = "INDETERMINATE"
            return "xml", _error(9, "Indeterminate Transaction.", "INDETERMINATE")
        if scenario == "timeout":
            self.transactions[reference] = "PENDING"  # the request arrived; only the reply was lost
            return "timeout", ""
        if scenario == "garbage":
            return "xml", "<html><body>Service temporarily unavailable"
        if scenario == "ip_not_allowed":
            return "xml", _error(-21, "Your IP address is not permitted to carry out transactions on this account.")
        if scenario == "possible_duplicate":
            return "xml", _error(-8, "This is likely a duplicate transaction.")
        if scenario == "empty":
            return "xml", ""
        return scenario, ""

    def transport(self) -> httpx.MockTransport:
        """In-process transport for tests: no socket is opened."""

        def handler(request: httpx.Request) -> httpx.Response:
            kind, payload = self.respond(request.content.decode("utf-8"))
            if kind == "timeout":
                raise httpx.ReadTimeout("mock read timeout", request=request)
            if kind == "connect_error":
                self.calls.pop()  # a failed connection never reaches the provider
                self.bodies.pop()
                raise httpx.ConnectError("mock connection refused", request=request)
            if kind == "http_500":
                return httpx.Response(500, text="Internal Server Error")
            return httpx.Response(200, text=payload, headers={"Content-Type": "text/xml"})

        return httpx.MockTransport(handler)


def build_server() -> FastAPI:
    """Standalone fixture: `uvicorn fixtures.mock_yo:build_server --factory --host 127.0.0.1 --port 9099`."""
    mock = MockYo()
    server = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)

    @server.post("/ybs/task.php")
    async def task(request: Request) -> PlainTextResponse:
        kind, payload = mock.respond((await request.body()).decode("utf-8"))
        if kind == "timeout":
            await asyncio.sleep(600)
        if kind in {"http_500", "connect_error"}:
            return PlainTextResponse("Internal Server Error", status_code=500)
        return PlainTextResponse(payload, media_type="text/xml")

    return server
