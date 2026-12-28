"""YEDA Payments Gateway: five fixed Yo operations behind signed requests. Not a proxy."""
from __future__ import annotations

import hashlib
import hmac
import json
import os
import re
import time
import uuid
from typing import Any, Callable

import httpx
from fastapi import FastAPI, Request
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import JSONResponse
from pydantic import BaseModel, ValidationError

from . import auth
from .config import Settings, load_settings
from .models import REFERENCE_PATTERN, AirtimeRequest, CollectionRequest, PayoutRequest, StatusRequest
from .ratelimit import RateLimiter
from .redact import audit, mask_msisdn, scrub_text
from .store import Store
from .yo_client import (
    YoClient,
    YoNotSent,
    YoParseError,
    YoResponse,
    YoUncertain,
    build_airtime_xml,
    build_balance_xml,
    build_collection_xml,
    build_payout_xml,
    build_status_xml,
    classify_payout,
    classify_status,
    parse_response,
)

MAX_BODY_BYTES = 4096
NEXT_ACTION = {
    "succeeded": "none",
    "pending": "status_lookup",
    "submitting": "status_lookup",
    "uncertain": "status_lookup_then_manual_reconciliation",
    "failed": "new_release_through_normal_approval_with_new_reference",
}


class ApiError(Exception):
    def __init__(self, status: int, code: str, **extra: Any) -> None:
        super().__init__(code)
        self.status, self.code, self.extra = status, code, extra


def _provider_fields(resp: YoResponse) -> dict[str, Any]:
    return {
        "provider_status": resp.status,
        "provider_status_code": resp.status_code,
        "provider_status_message": scrub_text(resp.status_message or resp.error_message),
        "provider_transaction_status": resp.transaction_status,
        "provider_transaction_reference": scrub_text(resp.transaction_reference, 120),
        "provider_mno_reference": scrub_text(resp.mno_reference, 120),
    }


def _view(record: dict[str, Any], duplicate: bool) -> dict[str, Any]:
    return {
        "reference": record["reference"],
        "state": record["state"],
        "state_reason": record["state_reason"],
        "duplicate": duplicate,
        "amount": record["amount"],
        "msisdn_masked": record["msisdn_masked"],
        "provider": {
            "status": record["provider_status"],
            "status_code": record["provider_status_code"],
            "status_message": record["provider_status_message"],
            "transaction_status": record["provider_transaction_status"],
            "transaction_reference": record["provider_transaction_reference"],
            "mno_reference": record["provider_mno_reference"],
        },
        "resend_allowed": False,
        "next_action": NEXT_ACTION[record["state"]],
    }


def create_app(settings: Settings, transport: httpx.BaseTransport | None = None, clock: Callable[[], float] = time.time) -> FastAPI:
    app = FastAPI(title="YEDA Payments Gateway", docs_url=None, redoc_url=None, openapi_url=None)
    store = Store(settings.db_path, clock)
    recovered = store.recover_incomplete()
    if recovered:
        audit("startup_marked_uncertain", count=recovered)
    client = YoClient(settings, transport)
    limiter = RateLimiter(clock)
    app.state.store, app.state.settings = store, settings

    def reply(payload: dict[str, Any], status: int, rid: str) -> JSONResponse:
        return JSONResponse(payload, status_code=status, headers={"Cache-Control": "no-store", "X-Request-Id": rid})

    @app.exception_handler(ApiError)
    async def _api_error(request: Request, exc: ApiError) -> JSONResponse:
        return reply({"error": exc.code, **exc.extra}, exc.status, getattr(request.state, "rid", "-"))

    @app.exception_handler(Exception)
    async def _crash(request: Request, exc: Exception) -> JSONResponse:
        audit("internal_error", request_id=getattr(request.state, "rid", "-"), kind=type(exc).__name__)
        return reply({"error": "internal_error"}, 500, getattr(request.state, "rid", "-"))

    def client_ip(request: Request) -> str:
        forwarded = request.headers.get("x-forwarded-for", "")
        if settings.trusted_proxy and forwarded:
            return forwarded.split(",")[-1].strip()[:64]
        return request.client.host if request.client else "unknown"

    async def enter(request: Request, bucket: str, limit: int, with_body: bool) -> tuple[str, bytes]:
        """Size check, signature check, then the per-operation limit. Returns (key id, body)."""
        request.state.rid = uuid.uuid4().hex
        ip = client_ip(request)
        if limiter.blocked("auth_fail", ip, settings.rate_auth_fail_per_min):
            raise ApiError(429, "too_many_requests")
        body = b""
        if with_body:
            declared = request.headers.get("content-length", "")
            if not declared.isdigit() or int(declared) > MAX_BODY_BYTES:
                raise ApiError(413, "body_too_large")
            if request.headers.get("content-type", "").split(";")[0].strip().lower() != "application/json":
                raise ApiError(415, "json_required")
            body = await request.body()
            if len(body) > MAX_BODY_BYTES:
                raise ApiError(413, "body_too_large")
        path = request.url.path + (f"?{request.url.query}" if request.url.query else "")
        try:
            key_id = await run_in_threadpool(auth.verify, request.headers, request.method, path, body, settings, store, clock())
        except auth.AuthError as exc:
            limiter.record("auth_fail", ip)
            audit("auth_rejected", request_id=request.state.rid, reason=exc.reason, path=request.url.path)
            raise ApiError(401, "unauthorized") from None
        if not limiter.allow(bucket, key_id, limit):
            audit("rate_limited", request_id=request.state.rid, bucket=bucket)
            raise ApiError(429, "too_many_requests")
        return key_id, body

    def parse(model: type[BaseModel], body: bytes) -> Any:
        try:
            return model.model_validate(json.loads(body))
        except ValidationError as exc:
            fields = sorted({".".join(str(p) for p in e["loc"]) or "body" for e in exc.errors()})
            raise ApiError(422, "invalid_request", fields=fields) from None
        except (ValueError, RecursionError):
            raise ApiError(422, "invalid_request", fields=["body"]) from None

    def fingerprint(kind: str, data: Any) -> str:
        parts = [data.reference, str(data.amount), data.msisdn, data.narrative, getattr(data, "account_provider_code", None) or ""]
        if kind != "payout":  # payouts keep their original fingerprint so saved records still match
            parts = [kind, *parts, getattr(data, "provider_reference_text", None) or "", getattr(data, "notify_url", None) or "", getattr(data, "failure_url", None) or ""]
        return hmac.new(settings.fingerprint_secret.encode(), "|".join(parts).encode(), hashlib.sha256).hexdigest()

    def notify_url_allowed(url: str | None) -> bool:
        """Callback addresses may only point at the live system's own functions, never anywhere else."""
        return url is None or any(url.startswith(prefix) for prefix in settings.notify_url_prefixes)

    def guard(kind: str, data: Any, rid: str) -> None:
        def refuse(reason: str) -> None:
            audit("payout_refused", request_id=rid, kind=kind, reference=data.reference, reason=reason)
            raise ApiError(503, reason)

        if kind == "collection":
            if not settings.collections_enabled:
                refuse("collections_disabled")
            top = settings.max_collection_ugx
        else:
            if not settings.payouts_enabled:
                refuse("payouts_disabled")
            if kind == "airtime" and not settings.airtime_enabled:
                refuse("airtime_disabled")
            assert settings.max_payout_ugx is not None
            top = settings.max_payout_ugx if kind == "payout" else min(settings.max_airtime_ugx, settings.max_payout_ugx)
        if not settings.min_payout_ugx <= data.amount <= top:
            raise ApiError(422, "amount_out_of_bounds")
        code = getattr(data, "account_provider_code", None)
        if code and code not in settings.yo_account_provider_codes:
            raise ApiError(422, "provider_code_not_allowed")
        if kind == "collection" and not (notify_url_allowed(data.notify_url) and notify_url_allowed(data.failure_url)):
            raise ApiError(422, "notify_url_not_allowed")

    def request_xml(kind: str, data: Any) -> str:
        if kind == "airtime":
            return build_airtime_xml(settings, data.reference, data.amount, data.msisdn, data.narrative)
        if kind == "collection":
            return build_collection_xml(settings, data.reference, data.amount, data.msisdn, data.narrative, data.account_provider_code, data.provider_reference_text, data.notify_url, data.failure_url)
        return build_payout_xml(settings, data.reference, data.amount, data.msisdn, data.narrative, data.account_provider_code)

    def do_payout(data: Any, key_id: str, rid: str, kind: str = "payout") -> dict[str, Any]:
        """One saved record and one Yo request per reference, for a payout, airtime or a collection prompt."""
        guard(kind, data, rid)
        masked = mask_msisdn(data.msisdn)
        try:
            record, created = store.claim(data.reference, fingerprint(kind, data), data.amount, masked, key_id)
        except Exception as exc:  # no durable record means no provider call
            audit("payout_refused", request_id=rid, reference=data.reference, reason="store_unavailable", kind=type(exc).__name__)
            raise ApiError(503, "store_unavailable") from None
        if not created:
            if not hmac.compare_digest(record["fingerprint"], fingerprint(kind, data)):
                store.note(data.reference, "reference_conflict", {"key_id": key_id})
                audit("payout_conflict", request_id=rid, reference=data.reference)
                raise ApiError(409, "reference_conflict")
            audit("payout_duplicate", request_id=rid, reference=data.reference, state=record["state"])
            return _view(record, duplicate=True)

        provider: dict[str, Any] = {}
        started = clock()
        try:
            resp = parse_response(client.post(request_xml(kind, data)))
            state, reason = classify_payout(resp)
            provider = _provider_fields(resp)
        except YoNotSent:
            state, reason = "failed", "not_sent_connection_not_made"
        except YoUncertain as exc:
            state, reason = "uncertain", exc.reason
        except YoParseError:
            state, reason = "uncertain", "provider_reply_unreadable"
        except Exception:
            state, reason = "uncertain", "gateway_error_after_claim"
        try:
            final = store.finish(data.reference, state, reason, provider)
        except Exception:
            final = None
        if final is None:  # outcome could not be saved: never report more than 'uncertain'
            audit("payout_outcome_not_saved", request_id=rid, reference=data.reference, seen_state=state)
            final = {**record, **provider, "state": "uncertain", "state_reason": "outcome_not_saved"}
        audit(
            "payout_outcome",
            request_id=rid,
            kind=kind,
            reference=data.reference,
            amount=data.amount,
            msisdn_masked=masked,
            state=final["state"],
            reason=final["state_reason"],
            provider_status_code=final.get("provider_status_code"),
            seconds=round(clock() - started, 3),
        )
        return _view(final, duplicate=False)

    def do_status(reference: str, rid: str) -> dict[str, Any]:
        record = store.get(reference)
        try:
            resp = parse_response(client.post(build_status_xml(settings, reference)))
        except (YoNotSent, YoUncertain, YoParseError) as exc:
            audit("status_lookup_unavailable", request_id=rid, reference=reference, kind=type(exc).__name__)
            return {"reference": reference, "lookup": "unavailable", "provider": None, "payout": _view(record, True) if record else None}
        lookup = classify_status(resp)
        provider = _provider_fields(resp)
        if record:
            changed = None
            if lookup == "succeeded":
                changed = store.apply_status(reference, ("pending", "uncertain"), "succeeded", "provider_status_succeeded", provider)
                if changed is None:  # Yo says paid, but this was recorded as failed: a person must reconcile
                    changed = store.apply_status(reference, ("failed",), "uncertain", "status_contradicts_recorded_failure", provider)
            elif lookup == "failed":
                changed = store.apply_status(reference, ("pending", "uncertain"), "failed", "provider_status_failed", provider)
            elif lookup == "pending":
                changed = store.apply_status(reference, ("pending", "uncertain"), "pending", "provider_status_pending", provider)
            elif lookup == "indeterminate":
                changed = store.apply_status(reference, ("pending", "uncertain"), "uncertain", "provider_indeterminate", provider)
            if changed is None:
                store.note(reference, "status_lookup_no_change", {"lookup": lookup, "state": record["state"]})
            record = store.get(reference)
        audit("status_lookup", request_id=rid, reference=reference, lookup=lookup, state=record["state"] if record else None)
        return {
            "reference": reference,
            "lookup": lookup,
            "provider": {k.removeprefix("provider_"): v for k, v in provider.items()},
            "payout": _view(record, True) if record else None,
        }

    def do_balance(rid: str) -> dict[str, Any]:
        try:
            resp = parse_response(client.post(build_balance_xml(settings)))
        except (YoNotSent, YoUncertain, YoParseError) as exc:
            audit("balance_unavailable", request_id=rid, kind=type(exc).__name__)
            raise ApiError(502, "provider_unreachable") from None
        if resp.status != "OK":
            code = "provider_ip_not_allowlisted" if resp.status_code == "-21" else "provider_error"
            audit("balance_refused", request_id=rid, provider_status_code=resp.status_code)
            raise ApiError(502, code, provider_status_code=resp.status_code, provider_status_message=scrub_text(resp.status_message or resp.error_message))
        total = sum((amount for code, amount in resp.balances if code.upper().startswith("UGX")), start=0)
        audit("balance_read", request_id=rid, currencies=len(resp.balances))
        return {"balances": [{"currency": c, "balance": str(a)} for c, a in resp.balances], "total_ugx": str(total)}

    @app.get("/healthz")
    async def healthz() -> JSONResponse:
        return JSONResponse({"status": "ok"}, headers={"Cache-Control": "no-store"})

    @app.post("/v1/yo/payouts")
    async def payouts(request: Request) -> JSONResponse:
        key_id, body = await enter(request, "payout", settings.rate_payout_per_min, True)
        data = parse(PayoutRequest, body)
        return reply(await run_in_threadpool(do_payout, data, key_id, request.state.rid), 200, request.state.rid)

    @app.post("/v1/yo/airtime")
    async def airtime(request: Request) -> JSONResponse:
        key_id, body = await enter(request, "airtime", settings.rate_payout_per_min, True)
        data = parse(AirtimeRequest, body)
        return reply(await run_in_threadpool(do_payout, data, key_id, request.state.rid, "airtime"), 200, request.state.rid)

    @app.post("/v1/yo/collections")
    async def collections(request: Request) -> JSONResponse:
        key_id, body = await enter(request, "collection", settings.rate_payout_per_min, True)
        data = parse(CollectionRequest, body)
        return reply(await run_in_threadpool(do_payout, data, key_id, request.state.rid, "collection"), 200, request.state.rid)

    @app.get("/v1/yo/payouts/{reference}")
    async def payout_record(reference: str, request: Request) -> JSONResponse:
        await enter(request, "status", settings.rate_status_per_min, False)
        if not re.fullmatch(REFERENCE_PATTERN, reference):
            raise ApiError(422, "invalid_request", fields=["reference"])
        record = await run_in_threadpool(store.get, reference)
        if record is None:
            raise ApiError(404, "unknown_reference")
        return reply(_view(record, duplicate=True), 200, request.state.rid)

    @app.post("/v1/yo/status")
    async def status(request: Request) -> JSONResponse:
        _, body = await enter(request, "status", settings.rate_status_per_min, True)
        data = parse(StatusRequest, body)
        return reply(await run_in_threadpool(do_status, data.reference, request.state.rid), 200, request.state.rid)

    @app.post("/v1/yo/balance")
    async def balance(request: Request) -> JSONResponse:
        _, body = await enter(request, "balance", settings.rate_balance_per_min, True)
        if body not in (b"", b"{}"):
            raise ApiError(422, "invalid_request", fields=["body"])
        return reply(await run_in_threadpool(do_balance, request.state.rid), 200, request.state.rid)

    return app


def app_from_env() -> FastAPI:
    """Entry point for uvicorn: `uvicorn app.main:app_from_env --factory`."""
    import logging

    logging.basicConfig(level=logging.INFO, format="%(message)s")
    return create_app(load_settings(os.environ))
