"""Camada de transporte HTTP (síncrona e assíncrona) com retries, timeouts e cabeçalhos."""

from __future__ import annotations

import asyncio
import platform
import random
import time
from typing import Any, Mapping
from urllib.parse import quote

import httpx

from ._version import __version__
from .errors import WflowNetworkError, api_error_from_response, parse_retry_after

DEFAULT_BASE_URL = "https://wflow.vertiice.com"
DEFAULT_TIMEOUT = 30.0
DEFAULT_MAX_RETRIES = 2
RETRY_BASE_DELAY_SECONDS = 0.5
RETRYABLE_STATUS_CODES = frozenset({429, 502, 503, 504})
IDEMPOTENT_METHODS = frozenset({"GET", "DELETE", "PUT"})


def mask_api_key(api_key: str) -> str:
    """Mascara a API key para exibição segura em ``repr``/``str`` (ex.: ``wf_…abcd``)."""
    if not api_key:
        return ""
    if len(api_key) <= 4:
        return "****"
    suffix = api_key[-4:]
    if api_key.startswith("wf_") and len(api_key) > 7:
        return f"wf_…{suffix}"
    return f"{api_key[:3]}…{suffix}"


def build_user_agent() -> str:
    """Monta o cabeçalho ``User-Agent`` padrão do SDK Python."""
    return f"wflow-sdk-python/{__version__} (python/{platform.python_version()})"


def is_retryable_request(method: str, idempotency_key: str | None) -> bool:
    """Retorna ``True`` apenas para métodos idempotentes ou ``POST`` com ``Idempotency-Key``."""
    upper = method.upper()
    if upper in IDEMPOTENT_METHODS:
        return True
    if upper == "POST" and idempotency_key:
        return True
    return False


def compute_backoff_seconds(attempt: int, retry_after: float | None = None) -> float:
    """Calcula o atraso de retry com backoff exponencial + jitter (base 500 ms).

    Quando ``Retry-After`` está presente na resposta, esse valor é respeitado.
    """
    if retry_after is not None and retry_after >= 0:
        return retry_after
    base = RETRY_BASE_DELAY_SECONDS * (2**attempt)
    jitter = random.uniform(0.0, 0.25 * base)
    return float(base + jitter)


def clean_query(query: Mapping[str, Any] | None) -> dict[str, Any] | None:
    """Remove chaves com valor ``None`` de parâmetros de consulta."""
    if not query:
        return None
    cleaned = {k: v for k, v in query.items() if v is not None}
    return cleaned or None


def encode_path_segment(value: str | int) -> str:
    """Codifica com segurança um segmento de caminho de URL."""
    return quote(str(value), safe="")


def _normalize_base_url(base_url: str) -> str:
    stripped = base_url.strip().rstrip("/")
    if not stripped:
        raise ValueError("O parâmetro 'base_url' não pode ser vazio.")
    return stripped


def _validate_api_key(api_key: str) -> str:
    stripped = api_key.strip()
    if not stripped:
        raise ValueError("O parâmetro 'api_key' é obrigatório e não pode ser vazio.")
    return stripped


def _validate_max_retries(max_retries: int) -> int:
    if max_retries < 0:
        raise ValueError("O parâmetro 'max_retries' deve ser maior ou igual a zero.")
    return max_retries


def _build_api_url(base_url: str, path: str) -> str:
    if path.startswith("http://") or path.startswith("https://"):
        return path
    if not path.startswith("/"):
        path = "/" + path
    return f"{base_url}{path}"


def _build_api_headers(
    api_key: str,
    user_agent: str,
    *,
    accept: str = "application/json",
    idempotency_key: str | None = None,
    extra_headers: Mapping[str, str] | None = None,
) -> dict[str, str]:
    headers: dict[str, str] = {
        "Authorization": f"Bearer {api_key}",
        "Accept": accept,
        "User-Agent": user_agent,
    }
    if idempotency_key:
        headers["Idempotency-Key"] = idempotency_key
    if extra_headers:
        headers.update(extra_headers)
    return headers


def _build_s3_put_headers(upload_headers: Mapping[str, str] | None, size_bytes: int) -> dict[str, str]:
    """Monta cabeçalhos do PUT direto ao S3, preservando ``uploadHeaders`` sem ``Authorization``."""
    headers: dict[str, str] = {}
    if upload_headers:
        for k, v in upload_headers.items():
            if k.lower() == "authorization":
                continue
            headers[k] = v
    # Garante Content-Length igual ao tamanho real em bytes
    has_cl = False
    for existing_key in list(headers.keys()):
        if existing_key.lower() == "content-length":
            headers[existing_key] = str(size_bytes)
            has_cl = True
    if not has_cl:
        headers["Content-Length"] = str(size_bytes)
    return headers


def _parse_response_payload(response: httpx.Response, *, expect_text: bool = False) -> Any:
    if response.status_code == 204 or not response.content:
        return "" if expect_text else None
    if expect_text:
        return response.text
    content_type = response.headers.get("content-type", "").lower()
    if "json" in content_type or content_type == "":
        try:
            return response.json()
        except ValueError:
            return response.text
    # Alguns endpoints OpenAPI declaram '*/*' mas retornam JSON válido.
    try:
        return response.json()
    except ValueError:
        return response.text


class SyncTransport:
    """Transporte HTTP síncrono baseado em ``httpx.Client``."""

    def __init__(
        self,
        api_key: str,
        *,
        base_url: str = DEFAULT_BASE_URL,
        timeout: float | httpx.Timeout = DEFAULT_TIMEOUT,
        max_retries: int = DEFAULT_MAX_RETRIES,
        http_client: httpx.Client | None = None,
    ) -> None:
        self.api_key = _validate_api_key(api_key)
        self.base_url = _normalize_base_url(base_url)
        self.timeout = timeout
        self.max_retries = _validate_max_retries(max_retries)
        self.user_agent = build_user_agent()
        self._owns_client = http_client is None
        self._client = http_client if http_client is not None else httpx.Client(timeout=timeout)

    def close(self) -> None:
        if self._owns_client:
            self._client.close()

    def request(
        self,
        method: str,
        path: str,
        *,
        body: Any = None,
        query: Mapping[str, Any] | None = None,
        headers: Mapping[str, str] | None = None,
        idempotency_key: str | None = None,
        files: Any = None,
        accept: str = "application/json",
        expect_text: bool = False,
    ) -> Any:
        url = _build_api_url(self.base_url, path)
        req_headers = _build_api_headers(
            self.api_key,
            self.user_agent,
            accept=accept,
            idempotency_key=idempotency_key,
            extra_headers=headers,
        )
        cleaned_query = clean_query(query)
        can_retry = is_retryable_request(method, idempotency_key)
        attempts = (self.max_retries + 1) if can_retry else 1

        for attempt in range(attempts):
            try:
                req = self._client.build_request(
                    method.upper(),
                    url,
                    params=cleaned_query,
                    json=body if (body is not None and files is None) else None,
                    files=files,
                    headers=req_headers,
                    timeout=self.timeout,
                )
                response = self._client.send(req)
            except httpx.TransportError as exc:
                if can_retry and attempt < attempts - 1:
                    time.sleep(compute_backoff_seconds(attempt))
                    continue
                raise WflowNetworkError(
                    f"Falha de rede ao executar {method.upper()} {path}: {exc}",
                    original_error=exc,
                ) from exc

            if response.status_code in RETRYABLE_STATUS_CODES and can_retry and attempt < attempts - 1:
                retry_after = parse_retry_after(response.headers.get("retry-after"))
                time.sleep(compute_backoff_seconds(attempt, retry_after))
                continue

            if response.status_code >= 400:
                raise api_error_from_response(response)

            return _parse_response_payload(response, expect_text=expect_text)

        raise WflowNetworkError(f"Falha inesperada ao executar {method.upper()} {path}.")

    def put_presigned(
        self,
        upload_url: str,
        data: bytes,
        upload_headers: Mapping[str, str] | None = None,
    ) -> None:
        """Executa ``PUT`` direto à URL pré-assinada do armazenamento, sem ``Authorization``."""
        put_headers = _build_s3_put_headers(upload_headers, len(data))
        attempts = self.max_retries + 1

        for attempt in range(attempts):
            try:
                # httpx.Request explícito garante que nenhum cabeçalho padrão do cliente seja injetado.
                req = httpx.Request("PUT", upload_url, content=data, headers=put_headers)
                response = self._client.send(req)
            except httpx.TransportError as exc:
                if attempt < attempts - 1:
                    time.sleep(compute_backoff_seconds(attempt))
                    continue
                raise WflowNetworkError(
                    f"Falha de rede durante o upload de mídia para o armazenamento: {exc}",
                    original_error=exc,
                ) from exc

            if response.status_code in RETRYABLE_STATUS_CODES and attempt < attempts - 1:
                retry_after = parse_retry_after(response.headers.get("retry-after"))
                time.sleep(compute_backoff_seconds(attempt, retry_after))
                continue

            if response.status_code >= 400:
                raise api_error_from_response(response)

            return


class AsyncTransport:
    """Transporte HTTP assíncrono baseado em ``httpx.AsyncClient``."""

    def __init__(
        self,
        api_key: str,
        *,
        base_url: str = DEFAULT_BASE_URL,
        timeout: float | httpx.Timeout = DEFAULT_TIMEOUT,
        max_retries: int = DEFAULT_MAX_RETRIES,
        http_client: httpx.AsyncClient | None = None,
    ) -> None:
        self.api_key = _validate_api_key(api_key)
        self.base_url = _normalize_base_url(base_url)
        self.timeout = timeout
        self.max_retries = _validate_max_retries(max_retries)
        self.user_agent = build_user_agent()
        self._owns_client = http_client is None
        self._client = http_client if http_client is not None else httpx.AsyncClient(timeout=timeout)

    async def aclose(self) -> None:
        if self._owns_client:
            await self._client.aclose()

    async def request(
        self,
        method: str,
        path: str,
        *,
        body: Any = None,
        query: Mapping[str, Any] | None = None,
        headers: Mapping[str, str] | None = None,
        idempotency_key: str | None = None,
        files: Any = None,
        accept: str = "application/json",
        expect_text: bool = False,
    ) -> Any:
        url = _build_api_url(self.base_url, path)
        req_headers = _build_api_headers(
            self.api_key,
            self.user_agent,
            accept=accept,
            idempotency_key=idempotency_key,
            extra_headers=headers,
        )
        cleaned_query = clean_query(query)
        can_retry = is_retryable_request(method, idempotency_key)
        attempts = (self.max_retries + 1) if can_retry else 1

        for attempt in range(attempts):
            try:
                req = self._client.build_request(
                    method.upper(),
                    url,
                    params=cleaned_query,
                    json=body if (body is not None and files is None) else None,
                    files=files,
                    headers=req_headers,
                    timeout=self.timeout,
                )
                response = await self._client.send(req)
            except httpx.TransportError as exc:
                if can_retry and attempt < attempts - 1:
                    await asyncio.sleep(compute_backoff_seconds(attempt))
                    continue
                raise WflowNetworkError(
                    f"Falha de rede ao executar {method.upper()} {path}: {exc}",
                    original_error=exc,
                ) from exc

            if response.status_code in RETRYABLE_STATUS_CODES and can_retry and attempt < attempts - 1:
                retry_after = parse_retry_after(response.headers.get("retry-after"))
                await asyncio.sleep(compute_backoff_seconds(attempt, retry_after))
                continue

            if response.status_code >= 400:
                raise api_error_from_response(response)

            return _parse_response_payload(response, expect_text=expect_text)

        raise WflowNetworkError(f"Falha inesperada ao executar {method.upper()} {path}.")

    async def put_presigned(
        self,
        upload_url: str,
        data: bytes,
        upload_headers: Mapping[str, str] | None = None,
    ) -> None:
        """Executa ``PUT`` assíncrono direto à URL pré-assinada do armazenamento, sem ``Authorization``."""
        put_headers = _build_s3_put_headers(upload_headers, len(data))
        attempts = self.max_retries + 1

        for attempt in range(attempts):
            try:
                req = httpx.Request("PUT", upload_url, content=data, headers=put_headers)
                response = await self._client.send(req)
            except httpx.TransportError as exc:
                if attempt < attempts - 1:
                    await asyncio.sleep(compute_backoff_seconds(attempt))
                    continue
                raise WflowNetworkError(
                    f"Falha de rede durante o upload de mídia para o armazenamento: {exc}",
                    original_error=exc,
                ) from exc

            if response.status_code in RETRYABLE_STATUS_CODES and attempt < attempts - 1:
                retry_after = parse_retry_after(response.headers.get("retry-after"))
                await asyncio.sleep(compute_backoff_seconds(attempt, retry_after))
                continue

            if response.status_code >= 400:
                raise api_error_from_response(response)

            return
