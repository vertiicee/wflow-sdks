"""Vetor oficial de assinatura dos webhooks do wflow."""

import pytest

from wflow.errors import WflowSignatureError
from wflow.webhooks import construct_event, verify_signature

SECRET = "whsec_teste_wflow"
T = 1767225600
BODY = '{"event":"webhook.test","data":{"message":"olá"}}'.encode("utf-8")
HEADER = f"t={T},v1=5f13994481577183c1110367df86f3c0aa65f9ab4a29620be56fd422a1902e28"


def test_valid() -> None:
    assert verify_signature(SECRET, HEADER, BODY, now=T)


def test_body_changed_by_one_byte() -> None:
    assert not verify_signature(SECRET, HEADER, BODY[:-1] + b" ", now=T)


def test_expired() -> None:
    assert not verify_signature(SECRET, HEADER, BODY, now=T + 301)


def test_missing_v1() -> None:
    assert not verify_signature(SECRET, f"t={T}", BODY, now=T)


def test_construct_event() -> None:
    import time

    real = time.time
    time.time = lambda: float(T)  # type: ignore[assignment]
    try:
        assert construct_event(SECRET, HEADER, BODY)["event"] == "webhook.test"
        with pytest.raises(WflowSignatureError):
            construct_event(SECRET, HEADER, BODY + b" ")
    finally:
        time.time = real  # type: ignore[assignment]
