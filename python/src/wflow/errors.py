"""Exceções do SDK Python do wflow com suporte completo a RFC 9457 Problem Details."""

from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timezone
from email.utils import parsedate_to_datetime
import json
from typing import Any, Mapping

import httpx


@dataclass(frozen=True)
class FieldError:
    """Erro de validação associado a um campo específico."""

    field: str
    message: str


class WflowError(Exception):
    """Classe base para todas as exceções lançadas pelo SDK do wflow."""


class WflowSignatureError(WflowError):
    """Assinatura de webhook ausente, expirada, malformada ou inválida."""


class WflowNetworkError(WflowError):
    """Falha de rede ou timeout ao se comunicar com a API do wflow."""

    def __init__(self, message: str, *, original_error: Exception | None = None) -> None:
        super().__init__(message)
        self.original_error = original_error


class WflowApiError(WflowError):
    """Erro retornado pela API do wflow (RFC 9457 Problem Details).

    Atributos:
        status: Código de status HTTP.
        code: Código de erro de domínio retornado pelo wflow (ex.: ``INSUFFICIENT_SCOPE``).
        title: Título resumido do problema (RFC 9457).
        detail: Descrição detalhada do erro (RFC 9457).
        type: URI do tipo de problema (RFC 9457).
        instance: URI da instância afetada (RFC 9457).
        trace_id: Identificador de rastreamento para suporte técnico.
        errors: Lista de erros por campo em falhas de validação.
        raw_body: Corpo bruto da resposta HTTP.
        body: Corpo JSON decodificado, quando válido.
        headers: Cabeçalhos da resposta HTTP.
        retry_after: Tempo em segundos indicado pelo cabeçalho ``Retry-After``, se presente.
    """

    def __init__(
        self,
        message: str,
        *,
        status: int,
        code: str | None = None,
        title: str | None = None,
        detail: str | None = None,
        type: str | None = None,
        instance: str | None = None,
        trace_id: str | None = None,
        errors: list[FieldError] | None = None,
        raw_body: str = "",
        body: Any = None,
        headers: Mapping[str, str] | None = None,
        retry_after: float | None = None,
    ) -> None:
        super().__init__(message)
        self.status = status
        self.code = code
        self.title = title
        self.detail = detail
        self.type = type
        self.instance = instance
        self.trace_id = trace_id
        self.errors: list[FieldError] = list(errors) if errors else []
        self.raw_body = raw_body
        self.body = body
        self.headers: dict[str, str] = dict(headers) if headers else {}
        self.retry_after = retry_after

    def __repr__(self) -> str:
        return (
            f"{self.__class__.__name__}(status={self.status!r}, "
            f"code={self.code!r}, title={self.title!r}, trace_id={self.trace_id!r})"
        )


class WflowAuthenticationError(WflowApiError):
    """Erro HTTP 401 — API key ausente, inválida ou revogada."""


class WflowPermissionError(WflowApiError):
    """Erro HTTP 403 — API key sem escopo suficiente para a operação."""


class WflowNotFoundError(WflowApiError):
    """Erro HTTP 404 — recurso não encontrado."""


class WflowConflictError(WflowApiError):
    """Erro HTTP 409 — conflito de estado ou recurso duplicado."""


class WflowValidationError(WflowApiError):
    """Erro HTTP 422 — erro de validação ou regra de negócio."""


class WflowRateLimitError(WflowApiError):
    """Erro HTTP 429 — limite de requisições excedido."""


def parse_retry_after(header_value: str | None) -> float | None:
    """Interpreta o cabeçalho ``Retry-After`` (segundos ou data HTTP)."""
    if not header_value:
        return None
    stripped = header_value.strip()
    if not stripped:
        return None
    try:
        seconds = float(stripped)
        return max(0.0, seconds)
    except ValueError:
        pass
    try:
        target = parsedate_to_datetime(stripped)
        if target.tzinfo is None:
            target = target.replace(tzinfo=timezone.utc)
        delta = (target - datetime.now(timezone.utc)).total_seconds()
        return max(0.0, delta)
    except (TypeError, ValueError, OverflowError):
        return None


def _extract_field_errors(raw_errors: Any) -> list[FieldError]:
    if not isinstance(raw_errors, list):
        return []
    result: list[FieldError] = []
    for item in raw_errors:
        if isinstance(item, Mapping):
            field = str(item.get("field", ""))
            msg = str(item.get("message", ""))
            result.append(FieldError(field=field, message=msg))
    return result


def _as_optional_str(value: Any) -> str | None:
    if value is None:
        return None
    return str(value)


def api_error_from_response(response: httpx.Response) -> WflowApiError:
    """Constrói a exceção ``WflowApiError`` (ou subclasse) a partir de uma resposta HTTP."""
    status = response.status_code
    raw_body = response.text
    parsed: Any = None
    if raw_body:
        try:
            parsed = json.loads(raw_body)
        except ValueError:
            parsed = None

    problem_type: str | None = None
    title: str | None = None
    detail: str | None = None
    instance: str | None = None
    code: str | None = None
    trace_id: str | None = None
    field_errors: list[FieldError] = []

    if isinstance(parsed, Mapping):
        props = parsed.get("properties")
        props_map: Mapping[str, Any] = props if isinstance(props, Mapping) else {}

        problem_type = _as_optional_str(parsed.get("type"))
        title = _as_optional_str(parsed.get("title"))
        detail = _as_optional_str(parsed.get("detail"))
        instance = _as_optional_str(parsed.get("instance"))
        code = _as_optional_str(parsed.get("code") or props_map.get("code"))
        trace_id = _as_optional_str(parsed.get("traceId") or props_map.get("traceId"))
        raw_errors = parsed.get("errors")
        if raw_errors is None:
            raw_errors = props_map.get("errors")
        field_errors = _extract_field_errors(raw_errors)

    retry_after = parse_retry_after(response.headers.get("retry-after"))

    parts: list[str] = [f"Erro HTTP {status}"]
    if code:
        parts.append(f"[{code}]")
    if title:
        parts.append(title)
    if detail and detail != title:
        parts.append(f"— {detail}")

    if status == 403:
        scope_hint = "Permissão negada: verifique se a API key possui o escopo necessário para esta operação."
        if detail:
            if "escopo" not in detail.lower() and "scope" not in detail.lower():
                parts.append(f"({scope_hint})")
        else:
            parts.append(f"— {scope_hint}")
    elif status == 401 and not detail:
        parts.append("— Falha de autenticação: verifique sua API key.")

    if trace_id:
        parts.append(f"(traceId: {trace_id})")

    message = " ".join(parts)

    error_cls: type[WflowApiError]
    if status == 401:
        error_cls = WflowAuthenticationError
    elif status == 403:
        error_cls = WflowPermissionError
    elif status == 404:
        error_cls = WflowNotFoundError
    elif status == 409:
        error_cls = WflowConflictError
    elif status == 422:
        error_cls = WflowValidationError
    elif status == 429:
        error_cls = WflowRateLimitError
    else:
        error_cls = WflowApiError

    return error_cls(
        message,
        status=status,
        code=code,
        title=title,
        detail=detail,
        type=problem_type,
        instance=instance,
        trace_id=trace_id,
        errors=field_errors,
        raw_body=raw_body,
        body=parsed,
        headers=dict(response.headers),
        retry_after=retry_after,
    )
