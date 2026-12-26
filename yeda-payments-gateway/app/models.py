from __future__ import annotations

from pydantic import BaseModel, ConfigDict, Field, StrictInt, field_validator

REFERENCE_PATTERN = r"^[A-Za-z0-9][A-Za-z0-9_-]{5,63}$"


class _Strict(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)


class PayoutRequest(_Strict):
    reference: str = Field(pattern=REFERENCE_PATTERN)
    amount: StrictInt = Field(gt=0)
    msisdn: str = Field(pattern=r"^256[0-9]{9}$")
    narrative: str = Field(min_length=3, max_length=160)
    account_provider_code: str | None = Field(default=None, pattern=r"^[A-Z0-9_]{2,32}$")

    @field_validator("narrative")
    @classmethod
    def _plain_text(cls, value: str) -> str:
        if value != value.strip() or not value.isprintable():
            raise ValueError("narrative must be plain single-line text")
        return value


class StatusRequest(_Strict):
    reference: str = Field(pattern=REFERENCE_PATTERN)
