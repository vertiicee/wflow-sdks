"""Verificação de assinatura HMAC-SHA256 e construção de eventos de webhooks outbound do wflow."""

from __future__ import annotations

import hashlib
import hmac
import json
import time
from typing import Union, cast

from .errors import WflowSignatureError
from .types import WebhookEvent

DEFAULT_TOLERANCE_SECONDS = 300
RawBody = Union[bytes, bytearray, memoryview, str]


def _to_raw_bytes(raw_body: RawBody) -> bytes:
    if isinstance(raw_body, bytes):
        return raw_body
    if isinstance(raw_body, (bytearray, memoryview)):
        return bytes(raw_body)
    if isinstance(raw_body, str):
        return raw_body.encode("utf-8")
    raise TypeError("O corpo bruto do webhook ('raw_body') deve ser bytes ou str.")


def _parse_signature_header(signature_header: str) -> tuple[int, str] | None:
    timestamp: int | None = None
    signature_v1: str | None = None

    for part in signature_header.split(","):
        piece = part.strip()
        if not piece or "=" not in piece:
            continue
        key, value = piece.split("=", 1)
        key = key.strip()
        value = value.strip()
        if key == "t":
            if not value or timestamp is not None:
                return None
            try:
                # Rejeita valores não inteiros ou com sinal/espaço inesperado
                if value.startswith(("+", "-")):
                    return None
                timestamp = int(value)
            except ValueError:
                return None
        elif key == "v1":
            if not value or signature_v1 is not None:
                return None
            signature_v1 = value

    if timestamp is None or not signature_v1:
        return None
    return timestamp, signature_v1


def verify_signature(
    secret: str,
    signature_header: str | None,
    raw_body: RawBody,
    tolerance_seconds: int = DEFAULT_TOLERANCE_SECONDS,
    now: float | None = None,
) -> bool:
    """Verifica a assinatura ``X-Wflow-Signature`` sobre o corpo bruto da requisição.

    A assinatura segue o formato ``t=<epoch>,v1=<hex>`` calculado com
    ``HMAC-SHA256(secret, "<t>.<corpo bruto>")`` e comparada em tempo constante
    com ``hmac.compare_digest``.

    Parâmetros:
        secret: Segredo do endpoint retornado no cadastro ou na rotação (``whsec_…``).
        signature_header: Valor do cabeçalho ``X-Wflow-Signature``.
        raw_body: Corpo HTTP **bruto** exatamente como recebido (``bytes`` recomendado).
        tolerance_seconds: Janela máxima de diferença de relógio em segundos (padrão: 300 s).
        now: Timestamp epoch em segundos para validação (padrão: relógio atual do sistema).

    Retorna:
        ``True`` se a assinatura for válida e estiver dentro da tolerância; caso contrário, ``False``.
    """
    if not secret or not signature_header or tolerance_seconds < 0:
        return False

    parsed = _parse_signature_header(signature_header)
    if parsed is None:
        return False
    timestamp, provided_v1 = parsed

    current_ts = time.time() if now is None else float(now)
    if abs(current_ts - timestamp) > tolerance_seconds:
        return False

    raw_bytes = _to_raw_bytes(raw_body)
    signed_payload = f"{timestamp}.".encode("utf-8") + raw_bytes
    expected = hmac.new(secret.encode("utf-8"), signed_payload, hashlib.sha256).hexdigest()
    return hmac.compare_digest(expected, provided_v1)


def construct_event(
    secret: str,
    signature_header: str | None,
    raw_body: RawBody,
    tolerance_seconds: int = DEFAULT_TOLERANCE_SECONDS,
    now: float | None = None,
) -> WebhookEvent:
    """Valida a assinatura ``X-Wflow-Signature`` e retorna o evento JSON parseado.

    Lança ``WflowSignatureError`` se o cabeçalho estiver ausente/malformado, fora da
    janela de tolerância, com HMAC inválido ou se o corpo não for um objeto JSON válido.
    """
    if not secret:
        raise WflowSignatureError("Segredo do webhook não informado.")
    if not signature_header:
        raise WflowSignatureError("Cabeçalho 'X-Wflow-Signature' ausente.")

    parsed = _parse_signature_header(signature_header)
    if parsed is None:
        raise WflowSignatureError(
            "Cabeçalho 'X-Wflow-Signature' malformado: esperado formato 't=<epoch>,v1=<hex>'."
        )

    timestamp, _ = parsed
    current_ts = time.time() if now is None else float(now)
    if tolerance_seconds < 0 or abs(current_ts - timestamp) > tolerance_seconds:
        raise WflowSignatureError(
            "Assinatura do webhook expirada ou fora da tolerância de relógio permitida."
        )

    if not verify_signature(
        secret,
        signature_header,
        raw_body,
        tolerance_seconds=tolerance_seconds,
        now=current_ts,
    ):
        raise WflowSignatureError("Assinatura HMAC do webhook wflow inválida.")

    raw_bytes = _to_raw_bytes(raw_body)
    try:
        payload = json.loads(raw_bytes.decode("utf-8"))
    except (UnicodeDecodeError, json.JSONDecodeError) as exc:
        raise WflowSignatureError(f"Corpo do webhook não é um JSON UTF-8 válido: {exc}") from exc

    if not isinstance(payload, dict):
        raise WflowSignatureError("Corpo do webhook deve ser um objeto JSON.")

    return cast(WebhookEvent, payload)


class Webhooks:
    """Namespace utilitário para verificação e construção de eventos de webhook."""

    verify_signature = staticmethod(verify_signature)
    construct_event = staticmethod(construct_event)
