"""Clientes oficiais síncrono (``Wflow``) e assíncrono (``AsyncWflow``) para a API REST do wflow."""

from __future__ import annotations

from types import TracebackType
from typing import Any, Mapping

import httpx

from ._http import (
    DEFAULT_BASE_URL,
    DEFAULT_MAX_RETRIES,
    DEFAULT_TIMEOUT,
    AsyncTransport,
    SyncTransport,
    mask_api_key,
)
from .resources import (
    AsyncCampaignsResource,
    AsyncChannelsResource,
    AsyncContactsResource,
    AsyncConversationsResource,
    AsyncMediaResource,
    AsyncMessagesResource,
    AsyncPresetsResource,
    AsyncSchedulesResource,
    AsyncTemplatesResource,
    AsyncWebhookEndpointsResource,
    AsyncWorkflowsResource,
    CampaignsResource,
    ChannelsResource,
    ContactsResource,
    ConversationsResource,
    MediaResource,
    MessagesResource,
    PresetsResource,
    SchedulesResource,
    TemplatesResource,
    WebhookEndpointsResource,
    WorkflowsResource,
)


class Wflow:
    """Cliente síncrono oficial para a API REST do wflow.

    Exemplo básico::

        from wflow import Wflow

        with Wflow("wf_live_...") as client:
            resp = client.messages.send({"to": "5511999998888", "text": "Olá!"})
            print(resp["messageId"])
    """

    def __init__(
        self,
        api_key: str,
        base_url: str = DEFAULT_BASE_URL,
        *,
        timeout: float | httpx.Timeout = DEFAULT_TIMEOUT,
        max_retries: int = DEFAULT_MAX_RETRIES,
        http_client: httpx.Client | None = None,
    ) -> None:
        self._transport = SyncTransport(
            api_key,
            base_url=base_url,
            timeout=timeout,
            max_retries=max_retries,
            http_client=http_client,
        )
        self.messages = MessagesResource(self._transport)
        self.conversations = ConversationsResource(self._transport)
        self.schedules = SchedulesResource(self._transport)
        self.media = MediaResource(self._transport)
        self.contacts = ContactsResource(self._transport)
        self.campaigns = CampaignsResource(self._transport)
        self.templates = TemplatesResource(self._transport)
        self.presets = PresetsResource(self._transport)
        self.channels = ChannelsResource(self._transport)
        self.webhook_endpoints = WebhookEndpointsResource(self._transport)
        self.workflows = WorkflowsResource(self._transport)

    @property
    def base_url(self) -> str:
        """URL base configurada para a API REST do wflow."""
        return self._transport.base_url

    @property
    def max_retries(self) -> int:
        """Número máximo de tentativas adicionais em erros transitórios."""
        return self._transport.max_retries

    def request(
        self,
        method: str,
        path: str,
        body: Any = None,
        query: Mapping[str, Any] | None = None,
        *,
        headers: Mapping[str, str] | None = None,
        idempotency_key: str | None = None,
        files: Any = None,
        accept: str = "application/json",
        expect_text: bool = False,
    ) -> Any:
        """Executa uma requisição genérica autenticada na API do wflow.

        Útil para rotas avançadas do contrato sem wrapper dedicado (ex.:
        ``/api/v1/channels/meta/signup-sessions``, ``/api/v1/channels/meta/manual``,
        ``/api/v1/orchestrator/endpoints`` e ``/api/v1/webhooks/events``).
        """
        return self._transport.request(
            method,
            path,
            body=body,
            query=query,
            headers=headers,
            idempotency_key=idempotency_key,
            files=files,
            accept=accept,
            expect_text=expect_text,
        )

    def close(self) -> None:
        """Fecha o cliente HTTP subjacente (quando criado pelo próprio SDK)."""
        self._transport.close()

    def __enter__(self) -> Wflow:
        return self

    def __exit__(
        self,
        exc_type: type[BaseException] | None,
        exc_val: BaseException | None,
        exc_tb: TracebackType | None,
    ) -> None:
        self.close()

    def __repr__(self) -> str:
        masked = mask_api_key(self._transport.api_key)
        return f"Wflow(api_key={masked!r}, base_url={self._transport.base_url!r})"

    def __str__(self) -> str:
        return self.__repr__()


class AsyncWflow:
    """Cliente assíncrono oficial para a API REST do wflow (baseado em ``httpx.AsyncClient``).

    Exemplo básico::

        import asyncio
        from wflow import AsyncWflow

        async def main():
            async with AsyncWflow("wf_live_...") as client:
                resp = await client.messages.send({"to": "5511999998888", "text": "Olá!"})
                print(resp["messageId"])

        asyncio.run(main())
    """

    def __init__(
        self,
        api_key: str,
        base_url: str = DEFAULT_BASE_URL,
        *,
        timeout: float | httpx.Timeout = DEFAULT_TIMEOUT,
        max_retries: int = DEFAULT_MAX_RETRIES,
        http_client: httpx.AsyncClient | None = None,
    ) -> None:
        self._transport = AsyncTransport(
            api_key,
            base_url=base_url,
            timeout=timeout,
            max_retries=max_retries,
            http_client=http_client,
        )
        self.messages = AsyncMessagesResource(self._transport)
        self.conversations = AsyncConversationsResource(self._transport)
        self.schedules = AsyncSchedulesResource(self._transport)
        self.media = AsyncMediaResource(self._transport)
        self.contacts = AsyncContactsResource(self._transport)
        self.campaigns = AsyncCampaignsResource(self._transport)
        self.templates = AsyncTemplatesResource(self._transport)
        self.presets = AsyncPresetsResource(self._transport)
        self.channels = AsyncChannelsResource(self._transport)
        self.webhook_endpoints = AsyncWebhookEndpointsResource(self._transport)
        self.workflows = AsyncWorkflowsResource(self._transport)

    @property
    def base_url(self) -> str:
        """URL base configurada para a API REST do wflow."""
        return self._transport.base_url

    @property
    def max_retries(self) -> int:
        """Número máximo de tentativas adicionais em erros transitórios."""
        return self._transport.max_retries

    async def request(
        self,
        method: str,
        path: str,
        body: Any = None,
        query: Mapping[str, Any] | None = None,
        *,
        headers: Mapping[str, str] | None = None,
        idempotency_key: str | None = None,
        files: Any = None,
        accept: str = "application/json",
        expect_text: bool = False,
    ) -> Any:
        """Executa uma requisição assíncrona genérica autenticada na API do wflow."""
        return await self._transport.request(
            method,
            path,
            body=body,
            query=query,
            headers=headers,
            idempotency_key=idempotency_key,
            files=files,
            accept=accept,
            expect_text=expect_text,
        )

    async def aclose(self) -> None:
        """Fecha o cliente HTTP assíncrono subjacente (quando criado pelo próprio SDK)."""
        await self._transport.aclose()

    async def __aenter__(self) -> AsyncWflow:
        return self

    async def __aexit__(
        self,
        exc_type: type[BaseException] | None,
        exc_val: BaseException | None,
        exc_tb: TracebackType | None,
    ) -> None:
        await self.aclose()

    def __repr__(self) -> str:
        masked = mask_api_key(self._transport.api_key)
        return f"AsyncWflow(api_key={masked!r}, base_url={self._transport.base_url!r})"

    def __str__(self) -> str:
        return self.__repr__()
