from __future__ import annotations

from pydantic import BaseModel, ConfigDict, Field, StrictInt, field_validator

REFERENCE_PATTERN = r"^[A-Za-z0-9][A-Za-z0-9_-]{5,63}$"


class _Strict(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)


class _Money(_Strict):
    reference: str = Field(pattern=REFERENCE_PATTERN)
    amount: StrictInt = Field(gt=0)
    msisdn: str = Field(pattern=r"^256[0-9]{9}$")
    narrative: str = Field(min_length=3, max_length=160)

    @field_validator("narrative")
    @classmethod
    def _plain_text(cls, value: str) -> str:
        if value != value.strip() or not value.isprintable():
            raise ValueError("narrative must be plain single-line text")
        return value


class PayoutRequest(_Money):
    account_provider_code: str | None = Field(default=None, pattern=r"^[A-Z0-9_]{2,32}$")


class AirtimeRequest(_Money):
    """Airtime sent to a phone. Money leaves the Yo account, so it is guarded like a payout."""


class CollectionRequest(_Money):
    """A payment prompt sent to a payer's phone. Money comes in only if the payer approves it."""

    account_provider_code: str | None = Field(default=None, pattern=r"^[A-Z0-9_]{2,32}$")
    provider_reference_text: str | None = Field(default=None, min_length=1, max_length=80)
    notify_url: str | None = Field(default=None, min_length=12, max_length=600)
    failure_url: str | None = Field(default=None, min_length=12, max_length=600)

    @field_validator("provider_reference_text", "notify_url", "failure_url")
    @classmethod
    def _plain_optional(cls, value: str | None) -> str | None:
        if value is not None and (value != value.strip() or not value.isprintable()):
            raise ValueError("must be plain single-line text")
        return value


class StatusRequest(_Strict):
    reference: str = Field(pattern=REFERENCE_PATTERN)
