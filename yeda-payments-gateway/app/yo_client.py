"""The only place that talks to Yo! Payments: five fixed XML requests, nothing else.

Field names follow Yo's API Specification (general formats 3.2-3.5, status codes 10)
and Yo's own published client library. See docs/YO_API_CONTRACT.md for what was
checked and what still needs Yo's confirmation.
"""
from __future__ import annotations

from dataclasses import dataclass, field
from decimal import Decimal, InvalidOperation
from xml.sax.saxutils import escape

import httpx
from defusedxml import ElementTree as SafeET

from .config import Settings

MAX_RESPONSE_BYTES = 64 * 1024
METHOD_PAYOUT = "acwithdrawfunds"
METHOD_AIRTIME = "acsendairtimemobile"
METHOD_COLLECTION = "acdepositfunds"
METHOD_STATUS = "actransactioncheckstatus"
METHOD_BALANCE = "acacctbalance"


class YoNotSent(Exception):
    """The connection was never made, so Yo cannot have received the request."""


class YoUncertain(Exception):
    """The request may have reached Yo; the outcome is unknown."""

    def __init__(self, reason: str) -> None:
        super().__init__(reason)
        self.reason = reason


class YoParseError(Exception):
    pass


@dataclass(frozen=True)
class YoResponse:
    status: str
    status_code: str | None
    status_message: str | None
    error_message: str | None
    transaction_status: str | None
    transaction_reference: str | None
    mno_reference: str | None
    balances: list[tuple[str, Decimal]] = field(default_factory=list)


def _envelope(settings: Settings, method: str, inner: str) -> str:
    return (
        '<?xml version="1.0" encoding="UTF-8"?>'
        "<AutoCreate><Request>"
        f"<APIUsername>{escape(settings.yo_api_username)}</APIUsername>"
        f"<APIPassword>{escape(settings.yo_api_password)}</APIPassword>"
        f"<Method>{method}</Method>{inner}"
        "</Request></AutoCreate>"
    )


def build_payout_xml(settings: Settings, reference: str, amount: int, msisdn: str, narrative: str, provider_code: str | None) -> str:
    inner = f"<NonBlocking>TRUE</NonBlocking><Amount>{int(amount)}</Amount><Account>{escape(msisdn)}</Account>"
    if provider_code:
        inner += f"<AccountProviderCode>{escape(provider_code)}</AccountProviderCode>"
    inner += f"<Narrative>{escape(narrative)}</Narrative>"
    tag = settings.yo_payout_reference_tag
    inner += f"<{tag}>{escape(reference)}</{tag}>"
    return _envelope(settings, METHOD_PAYOUT, inner)


def build_airtime_xml(settings: Settings, reference: str, amount: int, msisdn: str, narrative: str) -> str:
    """Same fields the live system has always sent for airtime; a reference tag only if configured."""
    inner = f"<NonBlocking>TRUE</NonBlocking><Amount>{int(amount)}</Amount><Account>{escape(msisdn)}</Account><Narrative>{escape(narrative)}</Narrative>"
    tag = settings.yo_airtime_reference_tag
    if tag:
        inner += f"<{tag}>{escape(reference)}</{tag}>"
    return _envelope(settings, METHOD_AIRTIME, inner)


def build_collection_xml(
    settings: Settings,
    reference: str,
    amount: int,
    msisdn: str,
    narrative: str,
    provider_code: str | None,
    provider_reference_text: str | None,
    notify_url: str | None,
    failure_url: str | None,
) -> str:
    inner = f"<NonBlocking>TRUE</NonBlocking><Amount>{int(amount)}</Amount><Account>{escape(msisdn)}</Account>"
    if provider_code:
        inner += f"<AccountProviderCode>{escape(provider_code)}</AccountProviderCode>"
    inner += f"<Narrative>{escape(narrative)}</Narrative>"
    inner += f"<ExternalReference>{escape(reference)}</ExternalReference>"
    inner += f"<PrivateTransactionReference>{escape(reference)}</PrivateTransactionReference>"
    if provider_reference_text:
        inner += f"<ProviderReferenceText>{escape(provider_reference_text)}</ProviderReferenceText>"
    if notify_url:
        inner += f"<InstantNotificationUrl>{escape(notify_url)}</InstantNotificationUrl>"
    if failure_url:
        inner += f"<FailureNotificationUrl>{escape(failure_url)}</FailureNotificationUrl>"
    return _envelope(settings, METHOD_COLLECTION, inner)


def build_status_xml(settings: Settings, reference: str) -> str:
    return _envelope(settings, METHOD_STATUS, f"<PrivateTransactionReference>{escape(reference)}</PrivateTransactionReference>")


def build_balance_xml(settings: Settings) -> str:
    return _envelope(settings, METHOD_BALANCE, "")


def parse_response(text: str) -> YoResponse:
    try:
        root = SafeET.fromstring(text.strip())
    except Exception as exc:  # malformed XML, or entity/DTD tricks refused by defusedxml
        raise YoParseError("not_xml") from exc
    response = root.find("Response") if root.tag == "AutoCreate" else None
    if response is None:
        raise YoParseError("no_response_element")

    def text_of(name: str) -> str | None:
        value = response.findtext(name)
        return value.strip() if value and value.strip() else None

    status = text_of("Status")
    if status not in {"OK", "ERROR"}:
        raise YoParseError("no_status")
    balances: list[tuple[str, Decimal]] = []
    for currency in response.findall("Balance/Currency"):
        code = (currency.findtext("Code") or "").strip()
        try:
            amount = Decimal((currency.findtext("Balance") or "").strip())
        except InvalidOperation as exc:
            raise YoParseError("bad_balance") from exc
        if not code or not amount.is_finite():
            raise YoParseError("bad_balance")
        balances.append((code, amount))
    tx_status = text_of("TransactionStatus")
    return YoResponse(
        status=status,
        status_code=text_of("StatusCode"),
        status_message=text_of("StatusMessage"),
        error_message=text_of("ErrorMessage"),
        transaction_status=tx_status.upper() if tx_status else None,
        transaction_reference=text_of("TransactionReference"),
        mno_reference=text_of("MNOTransactionReferenceId"),
        balances=balances,
    )


def _code(resp: YoResponse) -> int | None:
    try:
        return int(resp.status_code) if resp.status_code is not None else None
    except ValueError:
        return None


def classify_payout(resp: YoResponse) -> tuple[str, str]:
    """Map Yo's reply to one payout outcome. Anything not clearly decided is 'uncertain'."""
    code, tx = _code(resp), resp.transaction_status
    if code == -22:  # needs extra authorisation in Yo; "do not re-submit"
        return "pending", "provider_awaiting_authorization"
    if resp.status == "OK":
        if code == 0 and tx == "SUCCEEDED":
            return "succeeded", "provider_succeeded"
        if code == 1 and tx == "PENDING":
            return "pending", "provider_accepted_pending"
        return "uncertain", "provider_reply_not_recognised"
    if tx == "INDETERMINATE":
        return "uncertain", "provider_indeterminate"
    if code == -8:  # "likely a duplicate transaction": an earlier submission may exist
        return "uncertain", "provider_reported_possible_duplicate"
    if code == -21:
        return "failed", "provider_ip_not_allowlisted"
    if tx == "FAILED":
        return "failed", "provider_rejected"
    if code is not None and code < 0:  # spec 10.1: the request failed and no transaction was created
        return "failed", "provider_rejected_before_processing"
    return "uncertain", "provider_reply_not_recognised"


def classify_status(resp: YoResponse) -> str:
    tx = resp.transaction_status
    if resp.status == "OK" and tx == "SUCCEEDED":
        return "succeeded"
    if tx == "FAILED":
        return "failed"
    if resp.status == "OK" and tx == "PENDING":
        return "pending"
    if tx == "INDETERMINATE":
        return "indeterminate"
    if resp.status == "ERROR" and _code(resp) == -30:
        return "not_found"
    return "unknown"


class YoClient:
    def __init__(self, settings: Settings, transport: httpx.BaseTransport | None = None) -> None:
        self._url = settings.yo_api_url
        self._http = httpx.Client(
            transport=transport,
            timeout=httpx.Timeout(connect=settings.yo_connect_timeout, read=settings.yo_read_timeout, write=10.0, pool=5.0),
            follow_redirects=False,
            trust_env=False,
        )

    def close(self) -> None:
        self._http.close()

    def post(self, xml: str) -> str:
        """One POST, never repeated here. Raises YoNotSent or YoUncertain."""
        try:
            response = self._http.post(
                self._url,
                content=xml.encode("utf-8"),
                headers={"Content-Type": "text/xml", "Content-transfer-encoding": "text"},
            )
        except (httpx.ConnectError, httpx.ConnectTimeout) as exc:
            raise YoNotSent("connection_not_made") from exc
        except httpx.TimeoutException as exc:
            raise YoUncertain("provider_timeout") from exc
        except httpx.HTTPError as exc:
            raise YoUncertain("provider_connection_broken") from exc
        if response.status_code != 200:
            raise YoUncertain(f"provider_http_{response.status_code}")
        if len(response.content) > MAX_RESPONSE_BYTES:
            raise YoUncertain("provider_reply_too_large")
        return response.text
