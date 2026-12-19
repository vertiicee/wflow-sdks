"""Recursos da API REST do wflow para os clientes síncrono e assíncrono."""

from __future__ import annotations

import mimetypes
import os
from pathlib import Path
from typing import Any, BinaryIO, Mapping, Union, cast

from ._http import AsyncTransport, SyncTransport, encode_path_segment
from .types import (
    CampaignRequest,
    CampaignResponse,
    ChannelStatusResponse,
    ContactDto,
    ContactImportResult,
    ContactListParams,
    ConversationListParams,
    ConversationMessagesParams,
    ConversationPage,
    CreateEndpointRequest,
    CreateMediaUploadResponse,
    DeliveriesParams,
    DeliveryView,
    EndpointSecret,
    EndpointView,
    MediaAssetResponse,
    MediaListParams,
    MediaPolicyItem,
    MessageLog,
    MessageLogsParams,
    MessagePage,
    MessagePresetPageResponse,
    MessagePresetRequest,
    MessagePresetResponse,
    MessageTemplateResponse,
    MetaIntegrationResponse,
    PageContactDto,
    PageMediaAssetResponse,
    PhoneNumberResponse,
    PhoneNumbersParams,
    PresetListParams,
    ScheduleRequest,
    ScheduleResponse,
    SendFriendlyMessageRequest,
    SendFriendlyMessageResponse,
    SyncTemplatesResponse,
    TemplateDraft,
    TemplateListParams,
    TestEventResponse,
    UpdateEndpointRequest,
    Workflow,
    WorkflowCatalogResponse,
    WorkflowExecution,
    WorkflowRecipeResponse,
    WorkflowRequest,
    WorkflowTestRequest,
    WorkflowTestResponse,
    WorkflowValidationResponse,
)

FileInput = Union[bytes, bytearray, memoryview, BinaryIO, str, os.PathLike[str]]


def _merge_params(
    params: Mapping[str, Any] | None,
    overrides: Mapping[str, Any],
    *,
    snake_to_camel: Mapping[str, str] | None = None,
) -> dict[str, Any]:
    merged: dict[str, Any] = {}
    if params:
        for key, value in params.items():
            if value is None:
                continue
            target_key = snake_to_camel.get(key, key) if snake_to_camel else key
            merged[target_key] = value
    for key, value in overrides.items():
        if value is not None:
            merged[key] = value
    return merged


def _read_upload_input(
    file: FileInput,
    file_name: str | None,
    mime_type: str | None,
    *,
    default_mime: str | None = None,
) -> tuple[bytes, str, str]:
    inferred_name: str | None = None
    data: bytes

    if isinstance(file, (str, os.PathLike)):
        path = Path(file)
        inferred_name = path.name
        data = path.read_bytes()
    elif isinstance(file, (bytes, bytearray, memoryview)):
        data = bytes(file)
    elif hasattr(file, "read"):
        raw_name = getattr(file, "name", None)
        if isinstance(raw_name, str) and raw_name:
            inferred_name = os.path.basename(raw_name)
        chunk = file.read()
        if isinstance(chunk, str):
            data = chunk.encode("utf-8")
        else:
            data = bytes(chunk)
    else:
        raise TypeError(
            "Tipo de arquivo não suportado. Informe bytes, objeto file-like (BinaryIO) ou caminho (str/PathLike)."
        )

    resolved_name = file_name or inferred_name
    if not resolved_name:
        raise ValueError("Informe 'file_name' ao enviar bytes sem caminho de arquivo.")

    resolved_mime = mime_type
    if not resolved_mime:
        guessed, _ = mimetypes.guess_type(resolved_name)
        resolved_mime = guessed or default_mime
    if not resolved_mime:
        raise ValueError(
            f"Não foi possível inferir o MIME type para '{resolved_name}'. Informe 'mime_type' explicitamente."
        )

    return data, resolved_name, resolved_mime


def _read_csv_input(
    csv_data: FileInput,
    file_name: str | None,
) -> tuple[bytes, str]:
    data, resolved_name, _ = _read_upload_input(
        csv_data,
        file_name or ("contacts.csv" if not isinstance(csv_data, (str, os.PathLike)) else None),
        "text/csv",
        default_mime="text/csv",
    )
    return data, resolved_name


# ===========================================================================
# Recursos Síncronos
# ===========================================================================


class MessagesResource:
    """Envio de mensagens e consulta de logs."""

    def __init__(self, transport: SyncTransport) -> None:
        self._transport = transport

    def send(
        self,
        req: SendFriendlyMessageRequest,
        *,
        idempotency_key: str | None = None,
    ) -> SendFriendlyMessageResponse:
        """Envia uma mensagem simplificada (texto, mídia, anexos, botões, lista ou template)."""
        return cast(
            SendFriendlyMessageResponse,
            self._transport.request(
                "POST",
                "/api/v1/messages/send",
                body=dict(req),
                idempotency_key=idempotency_key,
            ),
        )

    def logs(
        self,
        params: MessageLogsParams | Mapping[str, Any] | None = None,
        *,
        page: int | None = None,
        size: int | None = None,
        campaign_id: int | None = None,
        phone: str | None = None,
    ) -> list[MessageLog]:
        """Consulta o histórico de mensagens enviadas e recebidas."""
        query = _merge_params(
            params,
            {"page": page, "size": size, "campaignId": campaign_id, "phone": phone},
            snake_to_camel={"campaign_id": "campaignId"},
        )
        return cast(
            list[MessageLog],
            self._transport.request("GET", "/api/v1/messages/logs", query=query),
        )


class ConversationsResource:
    """Listagem de conversas e histórico de mensagens por contato."""

    def __init__(self, transport: SyncTransport) -> None:
        self._transport = transport

    def list(
        self,
        params: ConversationListParams | Mapping[str, Any] | None = None,
        *,
        before: int | None = None,
        q: str | None = None,
        business_phone_id: str | None = None,
        limit: int | None = None,
    ) -> ConversationPage:
        """Lista conversas ordenadas da mais recente para a mais antiga."""
        query = _merge_params(
            params,
            {"before": before, "q": q, "businessPhoneId": business_phone_id, "limit": limit},
            snake_to_camel={"business_phone_id": "businessPhoneId"},
        )
        return cast(
            ConversationPage,
            self._transport.request("GET", "/api/v1/conversations", query=query),
        )

    def messages(
        self,
        phone: str,
        params: ConversationMessagesParams | Mapping[str, Any] | None = None,
        *,
        before: int | None = None,
        business_phone_id: str | None = None,
        limit: int | None = None,
    ) -> MessagePage:
        """Retorna as mensagens de uma conversa específica pelo telefone do contato."""
        query = _merge_params(
            params,
            {"before": before, "businessPhoneId": business_phone_id, "limit": limit},
            snake_to_camel={"business_phone_id": "businessPhoneId"},
        )
        encoded = encode_path_segment(phone)
        return cast(
            MessagePage,
            self._transport.request("GET", f"/api/v1/conversations/{encoded}/messages", query=query),
        )


class SchedulesResource:
    """Agendamento e cancelamento de mensagens futuras."""

    def __init__(self, transport: SyncTransport) -> None:
        self._transport = transport

    def list(self, params: Mapping[str, Any] | None = None) -> list[ScheduleResponse]:
        """Lista agendamentos de mensagens do tenant."""
        return cast(
            list[ScheduleResponse],
            self._transport.request("GET", "/api/v1/schedules", query=params),
        )

    def create(
        self,
        req: ScheduleRequest,
        *,
        idempotency_key: str | None = None,
    ) -> ScheduleResponse:
        """Agenda uma mensagem para envio futuro."""
        return cast(
            ScheduleResponse,
            self._transport.request(
                "POST",
                "/api/v1/schedules",
                body=dict(req),
                idempotency_key=idempotency_key,
            ),
        )

    def delete(self, schedule_id: int) -> None:
        """Cancela um agendamento pelo ID."""
        self._transport.request("DELETE", f"/api/v1/schedules/{encode_path_segment(schedule_id)}")


class MediaResource:
    """Política, listagem, upload completo em 3 etapas e exclusão de mídias."""

    def __init__(self, transport: SyncTransport) -> None:
        self._transport = transport

    def policy(self) -> list[MediaPolicyItem]:
        """Retorna os tipos MIME permitidos e os limites de tamanho por categoria de mídia."""
        return cast(list[MediaPolicyItem], self._transport.request("GET", "/api/v1/media/policy"))

    def list(
        self,
        params: MediaListParams | Mapping[str, Any] | None = None,
        *,
        kind: str | None = None,
        page: int | None = None,
        size: int | None = None,
    ) -> PageMediaAssetResponse:
        """Lista mídias prontas do tenant."""
        query = _merge_params(params, {"kind": kind, "page": page, "size": size})
        return cast(
            PageMediaAssetResponse,
            self._transport.request("GET", "/api/v1/media", query=query),
        )

    def delete(self, media_id: str) -> None:
        """Remove uma mídia pelo ID."""
        self._transport.request("DELETE", f"/api/v1/media/{encode_path_segment(media_id)}")

    def upload(
        self,
        file: FileInput,
        file_name: str | None = None,
        mime_type: str | None = None,
    ) -> MediaAssetResponse:
        """Executa o fluxo completo de upload de mídia em 3 passos.

        1. ``POST /api/v1/media/uploads`` solicita a URL pré-assinada.
        2. ``PUT uploadUrl`` envia os bytes direto ao armazenamento S3 com os
           ``uploadHeaders`` exatos e ``Content-Length`` real, **sem** ``Authorization``.
        3. ``POST /api/v1/media/{id}/complete`` conclui o upload e retorna o objeto
           ``MediaAssetResponse`` contendo ``publicUrl``.
        """
        data, resolved_name, resolved_mime = _read_upload_input(file, file_name, mime_type)

        upload_init = cast(
            CreateMediaUploadResponse,
            self._transport.request(
                "POST",
                "/api/v1/media/uploads",
                body={
                    "fileName": resolved_name,
                    "mimeType": resolved_mime,
                    "sizeBytes": len(data),
                },
            ),
        )

        media_id = upload_init["id"]
        upload_url = upload_init["uploadUrl"]
        upload_headers = upload_init.get("uploadHeaders") or {}

        self._transport.put_presigned(upload_url, data, upload_headers)

        return cast(
            MediaAssetResponse,
            self._transport.request(
                "POST",
                f"/api/v1/media/{encode_path_segment(media_id)}/complete",
            ),
        )


class ContactsResource:
    """Gestão, tags e importação/exportação CSV de contatos."""

    def __init__(self, transport: SyncTransport) -> None:
        self._transport = transport

    def list(
        self,
        params: ContactListParams | Mapping[str, Any] | None = None,
        *,
        page: int | None = None,
        size: int | None = None,
        query: str | None = None,
    ) -> PageContactDto:
        """Lista contatos paginados com busca opcional."""
        q = _merge_params(params, {"page": page, "size": size, "query": query})
        return cast(PageContactDto, self._transport.request("GET", "/api/v1/contacts", query=q))

    def create(
        self,
        req: ContactDto,
        *,
        idempotency_key: str | None = None,
    ) -> ContactDto:
        """Cria ou atualiza um contato."""
        return cast(
            ContactDto,
            self._transport.request(
                "POST",
                "/api/v1/contacts",
                body=dict(req),
                idempotency_key=idempotency_key,
            ),
        )

    def delete(self, contact_id: int) -> None:
        """Exclui um contato pelo ID."""
        self._transport.request("DELETE", f"/api/v1/contacts/{encode_path_segment(contact_id)}")

    def tags(self) -> list[str]:
        """Lista todas as tags/etiquetas de contatos cadastradas."""
        return cast(list[str], self._transport.request("GET", "/api/v1/contacts/tags"))

    def import_csv(
        self,
        csv_data: FileInput,
        *,
        file_name: str | None = None,
        idempotency_key: str | None = None,
    ) -> ContactImportResult:
        """Importa contatos em massa enviando um arquivo CSV via ``multipart/form-data``."""
        raw_bytes, resolved_name = _read_csv_input(csv_data, file_name)
        return cast(
            ContactImportResult,
            self._transport.request(
                "POST",
                "/api/v1/contacts/import",
                files={"file": (resolved_name, raw_bytes, "text/csv")},
                idempotency_key=idempotency_key,
            ),
        )

    def export(self) -> str:
        """Exporta todos os contatos do tenant em formato CSV (texto UTF-8)."""
        return cast(
            str,
            self._transport.request(
                "GET",
                "/api/v1/contacts/export",
                accept="text/csv, application/json;q=0.9, */*;q=0.8",
                expect_text=True,
            ),
        )


class CampaignsResource:
    """Criação, acompanhamento e controle de campanhas de disparo em massa."""

    def __init__(self, transport: SyncTransport) -> None:
        self._transport = transport

    def list(self, params: Mapping[str, Any] | None = None) -> list[CampaignResponse]:
        """Lista campanhas do tenant."""
        return cast(
            list[CampaignResponse],
            self._transport.request("GET", "/api/v1/campaigns", query=params),
        )

    def get(self, campaign_id: int) -> CampaignResponse:
        """Obtém os detalhes e métricas de uma campanha pelo ID."""
        return cast(
            CampaignResponse,
            self._transport.request("GET", f"/api/v1/campaigns/{encode_path_segment(campaign_id)}"),
        )

    def create(
        self,
        req: CampaignRequest,
        *,
        idempotency_key: str | None = None,
    ) -> CampaignResponse:
        """Cria e inicia (ou agenda) uma nova campanha."""
        return cast(
            CampaignResponse,
            self._transport.request(
                "POST",
                "/api/v1/campaigns",
                body=dict(req),
                idempotency_key=idempotency_key,
            ),
        )

    def pause(self, campaign_id: int) -> None:
        """Pausa uma campanha em execução."""
        self._transport.request("POST", f"/api/v1/campaigns/{encode_path_segment(campaign_id)}/pause")

    def resume(self, campaign_id: int) -> None:
        """Retoma uma campanha pausada."""
        self._transport.request("POST", f"/api/v1/campaigns/{encode_path_segment(campaign_id)}/resume")

    def cancel(self, campaign_id: int) -> None:
        """Cancela uma campanha."""
        self._transport.request("POST", f"/api/v1/campaigns/{encode_path_segment(campaign_id)}/cancel")


class TemplatesResource:
    """Gestão e sincronização de templates oficiais da Meta (WABA)."""

    def __init__(self, transport: SyncTransport) -> None:
        self._transport = transport

    def list(
        self,
        params: TemplateListParams | Mapping[str, Any] | None = None,
        *,
        integration_id: str | None = None,
        status: str | None = None,
        category: str | None = None,
        language: str | None = None,
        query: str | None = None,
    ) -> list[MessageTemplateResponse]:
        """Lista templates da WABA com filtros opcionais."""
        q = _merge_params(
            params,
            {
                "integrationId": integration_id,
                "status": status,
                "category": category,
                "language": language,
                "query": query,
            },
            snake_to_camel={"integration_id": "integrationId"},
        )
        return cast(
            list[MessageTemplateResponse],
            self._transport.request("GET", "/api/v1/templates", query=q),
        )

    def get(self, template_id: str) -> MessageTemplateResponse:
        """Obtém detalhes de um template pelo ID."""
        return cast(
            MessageTemplateResponse,
            self._transport.request("GET", f"/api/v1/templates/{encode_path_segment(template_id)}"),
        )

    def create(
        self,
        req: TemplateDraft,
        *,
        idempotency_key: str | None = None,
    ) -> MessageTemplateResponse:
        """Cria um novo template oficial na Meta."""
        return cast(
            MessageTemplateResponse,
            self._transport.request(
                "POST",
                "/api/v1/templates",
                body=dict(req),
                idempotency_key=idempotency_key,
            ),
        )

    def update(self, template_id: str, req: TemplateDraft) -> MessageTemplateResponse:
        """Atualiza um template oficial existente na Meta."""
        return cast(
            MessageTemplateResponse,
            self._transport.request(
                "PUT",
                f"/api/v1/templates/{encode_path_segment(template_id)}",
                body=dict(req),
            ),
        )

    def delete(self, template_id: str) -> None:
        """Exclui um template oficial na Meta."""
        self._transport.request("DELETE", f"/api/v1/templates/{encode_path_segment(template_id)}")

    def sync(
        self,
        *,
        integration_id: str | None = None,
        idempotency_key: str | None = None,
    ) -> SyncTemplatesResponse:
        """Enfileira a sincronização assíncrona de templates com a Meta."""
        body: dict[str, Any] = {"integrationId": integration_id} if integration_id else {}
        return cast(
            SyncTemplatesResponse,
            self._transport.request(
                "POST",
                "/api/v1/templates/sync",
                body=body,
                idempotency_key=idempotency_key,
            ),
        )


class PresetsResource:
    """CRUD e duplicação de modelos rápidos (``/api/v1/message-presets``)."""

    def __init__(self, transport: SyncTransport) -> None:
        self._transport = transport

    def list(
        self,
        params: PresetListParams | Mapping[str, Any] | None = None,
        *,
        q: str | None = None,
        kind: str | None = None,
        tag: str | None = None,
        page: int | None = None,
        size: int | None = None,
    ) -> MessagePresetPageResponse:
        """Lista modelos rápidos paginados."""
        query = _merge_params(params, {"q": q, "kind": kind, "tag": tag, "page": page, "size": size})
        return cast(
            MessagePresetPageResponse,
            self._transport.request("GET", "/api/v1/message-presets", query=query),
        )

    def get(self, preset_id: str) -> MessagePresetResponse:
        """Detalha um modelo rápido pelo ID."""
        return cast(
            MessagePresetResponse,
            self._transport.request("GET", f"/api/v1/message-presets/{encode_path_segment(preset_id)}"),
        )

    def create(
        self,
        req: MessagePresetRequest,
        *,
        idempotency_key: str | None = None,
    ) -> MessagePresetResponse:
        """Cria um modelo rápido."""
        return cast(
            MessagePresetResponse,
            self._transport.request(
                "POST",
                "/api/v1/message-presets",
                body=dict(req),
                idempotency_key=idempotency_key,
            ),
        )

    def update(self, preset_id: str, req: MessagePresetRequest) -> MessagePresetResponse:
        """Atualiza um modelo rápido existente."""
        return cast(
            MessagePresetResponse,
            self._transport.request(
                "PUT",
                f"/api/v1/message-presets/{encode_path_segment(preset_id)}",
                body=dict(req),
            ),
        )

    def delete(self, preset_id: str) -> None:
        """Remove um modelo rápido pelo ID."""
        self._transport.request("DELETE", f"/api/v1/message-presets/{encode_path_segment(preset_id)}")

    def duplicate(
        self,
        preset_id: str,
        *,
        idempotency_key: str | None = None,
    ) -> MessagePresetResponse:
        """Duplica um modelo rápido existente."""
        return cast(
            MessagePresetResponse,
            self._transport.request(
                "POST",
                f"/api/v1/message-presets/{encode_path_segment(preset_id)}/duplicate",
                idempotency_key=idempotency_key,
            ),
        )


class ChannelsResource:
    """Consulta de status, integrações Meta e números de WhatsApp conectados."""

    def __init__(self, transport: SyncTransport) -> None:
        self._transport = transport

    def status(self) -> ChannelStatusResponse:
        """Retorna o resumo do estado dos canais Meta do tenant."""
        return cast(
            ChannelStatusResponse,
            self._transport.request("GET", "/api/v1/channels/meta/status"),
        )

    def integrations(self) -> list[MetaIntegrationResponse]:
        """Lista as integrações Meta do tenant."""
        return cast(
            list[MetaIntegrationResponse],
            self._transport.request("GET", "/api/v1/channels/meta/integrations"),
        )

    def phone_numbers(
        self,
        params: PhoneNumbersParams | Mapping[str, Any] | None = None,
        *,
        integration_id: str | None = None,
    ) -> list[PhoneNumberResponse]:
        """Lista os números de WhatsApp conectados do tenant."""
        query = _merge_params(
            params,
            {"integrationId": integration_id},
            snake_to_camel={"integration_id": "integrationId"},
        )
        return cast(
            list[PhoneNumberResponse],
            self._transport.request("GET", "/api/v1/channels/meta/phone-numbers", query=query),
        )


class WebhookEndpointsResource:
    """Administração de endpoints de webhooks outbound e reenvio de entregas."""

    def __init__(self, transport: SyncTransport) -> None:
        self._transport = transport

    def list(self) -> list[EndpointView]:
        """Lista os endpoints de webhook outbound cadastrados."""
        return cast(list[EndpointView], self._transport.request("GET", "/api/v1/webhooks/endpoints"))

    def create(
        self,
        req: CreateEndpointRequest,
        *,
        idempotency_key: str | None = None,
    ) -> EndpointSecret:
        """Cadastra um novo endpoint outbound (o segredo é devolvido apenas nesta resposta)."""
        return cast(
            EndpointSecret,
            self._transport.request(
                "POST",
                "/api/v1/webhooks/endpoints",
                body=dict(req),
                idempotency_key=idempotency_key,
            ),
        )

    def update(self, endpoint_id: str, req: UpdateEndpointRequest) -> EndpointView:
        """Altera URL, descrição, eventos ou status ativo de um endpoint."""
        return cast(
            EndpointView,
            self._transport.request(
                "PATCH",
                f"/api/v1/webhooks/endpoints/{encode_path_segment(endpoint_id)}",
                body=dict(req),
            ),
        )

    def delete(self, endpoint_id: str) -> None:
        """Remove um endpoint e seu histórico de entregas."""
        self._transport.request("DELETE", f"/api/v1/webhooks/endpoints/{encode_path_segment(endpoint_id)}")

    def rotate_secret(self, endpoint_id: str) -> EndpointSecret:
        """Rotaciona o segredo de assinatura (o segredo anterior deixa de valer imediatamente)."""
        return cast(
            EndpointSecret,
            self._transport.request(
                "POST",
                f"/api/v1/webhooks/endpoints/{encode_path_segment(endpoint_id)}/rotate-secret",
            ),
        )

    def test(self, endpoint_id: str) -> TestEventResponse:
        """Envia um evento ``webhook.test`` para o endpoint especificado."""
        return cast(
            TestEventResponse,
            self._transport.request(
                "POST",
                f"/api/v1/webhooks/endpoints/{encode_path_segment(endpoint_id)}/test",
            ),
        )

    def deliveries(
        self,
        endpoint_id: str,
        params: DeliveriesParams | Mapping[str, Any] | None = None,
        *,
        status: str | None = None,
    ) -> list[DeliveryView]:
        """Lista as últimas entregas de um endpoint (filtro opcional por status, ex.: ``DEAD``)."""
        query = _merge_params(params, {"status": status})
        return cast(
            list[DeliveryView],
            self._transport.request(
                "GET",
                f"/api/v1/webhooks/endpoints/{encode_path_segment(endpoint_id)}/deliveries",
                query=query,
            ),
        )

    def redeliver(self, delivery_id: str) -> DeliveryView:
        """Solicita o reenvio manual de uma entrega com falha."""
        return cast(
            DeliveryView,
            self._transport.request(
                "POST",
                f"/api/v1/webhooks/deliveries/{encode_path_segment(delivery_id)}/redeliver",
            ),
        )


class WorkflowsResource:
    """Gestão, validação, simulação e histórico de fluxos do orquestrador."""

    def __init__(self, transport: SyncTransport) -> None:
        self._transport = transport

    def list(self) -> list[Workflow]:
        """Lista os fluxos de automação do tenant."""
        return cast(list[Workflow], self._transport.request("GET", "/api/v1/orchestrator/workflows"))

    def create(
        self,
        req: WorkflowRequest,
        *,
        idempotency_key: str | None = None,
    ) -> Workflow:
        """Cria ou atualiza um fluxo de automação."""
        return cast(
            Workflow,
            self._transport.request(
                "POST",
                "/api/v1/orchestrator/workflows",
                body=dict(req),
                idempotency_key=idempotency_key,
            ),
        )

    def validate(self, req: WorkflowRequest) -> WorkflowValidationResponse:
        """Valida a definição de um fluxo sem salvar."""
        return cast(
            WorkflowValidationResponse,
            self._transport.request("POST", "/api/v1/orchestrator/workflows/validate", body=dict(req)),
        )

    def test(self, req: WorkflowTestRequest) -> WorkflowTestResponse:
        """Simula a execução de um fluxo a seco com um payload de teste."""
        return cast(
            WorkflowTestResponse,
            self._transport.request("POST", "/api/v1/orchestrator/workflows/test", body=dict(req)),
        )

    def toggle(self, workflow_id: int) -> Workflow:
        """Ativa ou desativa um fluxo pelo ID."""
        return cast(
            Workflow,
            self._transport.request(
                "POST",
                f"/api/v1/orchestrator/workflows/{encode_path_segment(workflow_id)}/toggle",
            ),
        )

    def delete(self, workflow_id: int) -> None:
        """Remove um fluxo pelo ID."""
        self._transport.request(
            "DELETE",
            f"/api/v1/orchestrator/workflows/{encode_path_segment(workflow_id)}",
        )

    def executions(self, params: Mapping[str, Any] | None = None) -> list[WorkflowExecution]:
        """Lista o histórico de execuções dos fluxos."""
        return cast(
            list[WorkflowExecution],
            self._transport.request("GET", "/api/v1/orchestrator/executions", query=params),
        )

    def catalog(self) -> WorkflowCatalogResponse:
        """Retorna o catálogo de gatilhos, blocos e limites do orquestrador."""
        return cast(
            WorkflowCatalogResponse,
            self._transport.request("GET", "/api/v1/orchestrator/catalog"),
        )

    def recipes(self) -> list[WorkflowRecipeResponse]:
        """Lista modelos prontos (receitas) de fluxos."""
        return cast(
            list[WorkflowRecipeResponse],
            self._transport.request("GET", "/api/v1/orchestrator/recipes"),
        )


# ===========================================================================
# Recursos Assíncronos
# ===========================================================================


class AsyncMessagesResource:
    """Envio assíncrono de mensagens e consulta de logs."""

    def __init__(self, transport: AsyncTransport) -> None:
        self._transport = transport

    async def send(
        self,
        req: SendFriendlyMessageRequest,
        *,
        idempotency_key: str | None = None,
    ) -> SendFriendlyMessageResponse:
        """Envia uma mensagem simplificada de forma assíncrona."""
        return cast(
            SendFriendlyMessageResponse,
            await self._transport.request(
                "POST",
                "/api/v1/messages/send",
                body=dict(req),
                idempotency_key=idempotency_key,
            ),
        )

    async def logs(
        self,
        params: MessageLogsParams | Mapping[str, Any] | None = None,
        *,
        page: int | None = None,
        size: int | None = None,
        campaign_id: int | None = None,
        phone: str | None = None,
    ) -> list[MessageLog]:
        """Consulta o histórico de mensagens de forma assíncrona."""
        query = _merge_params(
            params,
            {"page": page, "size": size, "campaignId": campaign_id, "phone": phone},
            snake_to_camel={"campaign_id": "campaignId"},
        )
        return cast(
            list[MessageLog],
            await self._transport.request("GET", "/api/v1/messages/logs", query=query),
        )


class AsyncConversationsResource:
    """Listagem assíncrona de conversas e histórico de mensagens."""

    def __init__(self, transport: AsyncTransport) -> None:
        self._transport = transport

    async def list(
        self,
        params: ConversationListParams | Mapping[str, Any] | None = None,
        *,
        before: int | None = None,
        q: str | None = None,
        business_phone_id: str | None = None,
        limit: int | None = None,
    ) -> ConversationPage:
        """Lista conversas de forma assíncrona."""
        query = _merge_params(
            params,
            {"before": before, "q": q, "businessPhoneId": business_phone_id, "limit": limit},
            snake_to_camel={"business_phone_id": "businessPhoneId"},
        )
        return cast(
            ConversationPage,
            await self._transport.request("GET", "/api/v1/conversations", query=query),
        )

    async def messages(
        self,
        phone: str,
        params: ConversationMessagesParams | Mapping[str, Any] | None = None,
        *,
        before: int | None = None,
        business_phone_id: str | None = None,
        limit: int | None = None,
    ) -> MessagePage:
        """Retorna as mensagens de uma conversa de forma assíncrona."""
        query = _merge_params(
            params,
            {"before": before, "businessPhoneId": business_phone_id, "limit": limit},
            snake_to_camel={"business_phone_id": "businessPhoneId"},
        )
        encoded = encode_path_segment(phone)
        return cast(
            MessagePage,
            await self._transport.request("GET", f"/api/v1/conversations/{encoded}/messages", query=query),
        )


class AsyncSchedulesResource:
    """Agendamento assíncrono de mensagens."""

    def __init__(self, transport: AsyncTransport) -> None:
        self._transport = transport

    async def list(self, params: Mapping[str, Any] | None = None) -> list[ScheduleResponse]:
        """Lista agendamentos do tenant."""
        return cast(
            list[ScheduleResponse],
            await self._transport.request("GET", "/api/v1/schedules", query=params),
        )

    async def create(
        self,
        req: ScheduleRequest,
        *,
        idempotency_key: str | None = None,
    ) -> ScheduleResponse:
        """Cria um agendamento de mensagem."""
        return cast(
            ScheduleResponse,
            await self._transport.request(
                "POST",
                "/api/v1/schedules",
                body=dict(req),
                idempotency_key=idempotency_key,
            ),
        )

    async def delete(self, schedule_id: int) -> None:
        """Cancela um agendamento pelo ID."""
        await self._transport.request("DELETE", f"/api/v1/schedules/{encode_path_segment(schedule_id)}")


class AsyncMediaResource:
    """Operações assíncronas de política, listagem, upload em 3 etapas e exclusão de mídias."""

    def __init__(self, transport: AsyncTransport) -> None:
        self._transport = transport

    async def policy(self) -> list[MediaPolicyItem]:
        """Retorna a política de mídias aceitas."""
        return cast(list[MediaPolicyItem], await self._transport.request("GET", "/api/v1/media/policy"))

    async def list(
        self,
        params: MediaListParams | Mapping[str, Any] | None = None,
        *,
        kind: str | None = None,
        page: int | None = None,
        size: int | None = None,
    ) -> PageMediaAssetResponse:
        """Lista mídias prontas do tenant."""
        query = _merge_params(params, {"kind": kind, "page": page, "size": size})
        return cast(
            PageMediaAssetResponse,
            await self._transport.request("GET", "/api/v1/media", query=query),
        )

    async def delete(self, media_id: str) -> None:
        """Remove uma mídia pelo ID."""
        await self._transport.request("DELETE", f"/api/v1/media/{encode_path_segment(media_id)}")

    async def upload(
        self,
        file: FileInput,
        file_name: str | None = None,
        mime_type: str | None = None,
    ) -> MediaAssetResponse:
        """Executa o fluxo completo assíncrono de upload de mídia em 3 etapas."""
        data, resolved_name, resolved_mime = _read_upload_input(file, file_name, mime_type)

        upload_init = cast(
            CreateMediaUploadResponse,
            await self._transport.request(
                "POST",
                "/api/v1/media/uploads",
                body={
                    "fileName": resolved_name,
                    "mimeType": resolved_mime,
                    "sizeBytes": len(data),
                },
            ),
        )

        media_id = upload_init["id"]
        upload_url = upload_init["uploadUrl"]
        upload_headers = upload_init.get("uploadHeaders") or {}

        await self._transport.put_presigned(upload_url, data, upload_headers)

        return cast(
            MediaAssetResponse,
            await self._transport.request(
                "POST",
                f"/api/v1/media/{encode_path_segment(media_id)}/complete",
            ),
        )


class AsyncContactsResource:
    """Gestão assíncrona de contatos, tags e importação/exportação CSV."""

    def __init__(self, transport: AsyncTransport) -> None:
        self._transport = transport

    async def list(
        self,
        params: ContactListParams | Mapping[str, Any] | None = None,
        *,
        page: int | None = None,
        size: int | None = None,
        query: str | None = None,
    ) -> PageContactDto:
        """Lista contatos paginados."""
        q = _merge_params(params, {"page": page, "size": size, "query": query})
        return cast(PageContactDto, await self._transport.request("GET", "/api/v1/contacts", query=q))

    async def create(
        self,
        req: ContactDto,
        *,
        idempotency_key: str | None = None,
    ) -> ContactDto:
        """Cria ou atualiza um contato."""
        return cast(
            ContactDto,
            await self._transport.request(
                "POST",
                "/api/v1/contacts",
                body=dict(req),
                idempotency_key=idempotency_key,
            ),
        )

    async def delete(self, contact_id: int) -> None:
        """Exclui um contato pelo ID."""
        await self._transport.request("DELETE", f"/api/v1/contacts/{encode_path_segment(contact_id)}")

    async def tags(self) -> list[str]:
        """Lista tags de contatos."""
        return cast(list[str], await self._transport.request("GET", "/api/v1/contacts/tags"))

    async def import_csv(
        self,
        csv_data: FileInput,
        *,
        file_name: str | None = None,
        idempotency_key: str | None = None,
    ) -> ContactImportResult:
        """Importa contatos a partir de CSV."""
        raw_bytes, resolved_name = _read_csv_input(csv_data, file_name)
        return cast(
            ContactImportResult,
            await self._transport.request(
                "POST",
                "/api/v1/contacts/import",
                files={"file": (resolved_name, raw_bytes, "text/csv")},
                idempotency_key=idempotency_key,
            ),
        )

    async def export(self) -> str:
        """Exporta contatos em formato CSV."""
        return cast(
            str,
            await self._transport.request(
                "GET",
                "/api/v1/contacts/export",
                accept="text/csv, application/json;q=0.9, */*;q=0.8",
                expect_text=True,
            ),
        )


class AsyncCampaignsResource:
    """Gestão assíncrona de campanhas."""

    def __init__(self, transport: AsyncTransport) -> None:
        self._transport = transport

    async def list(self, params: Mapping[str, Any] | None = None) -> list[CampaignResponse]:
        """Lista campanhas."""
        return cast(
            list[CampaignResponse],
            await self._transport.request("GET", "/api/v1/campaigns", query=params),
        )

    async def get(self, campaign_id: int) -> CampaignResponse:
        """Obtém uma campanha pelo ID."""
        return cast(
            CampaignResponse,
            await self._transport.request("GET", f"/api/v1/campaigns/{encode_path_segment(campaign_id)}"),
        )

    async def create(
        self,
        req: CampaignRequest,
        *,
        idempotency_key: str | None = None,
    ) -> CampaignResponse:
        """Cria e inicia uma campanha."""
        return cast(
            CampaignResponse,
            await self._transport.request(
                "POST",
                "/api/v1/campaigns",
                body=dict(req),
                idempotency_key=idempotency_key,
            ),
        )

    async def pause(self, campaign_id: int) -> None:
        """Pausa uma campanha."""
        await self._transport.request("POST", f"/api/v1/campaigns/{encode_path_segment(campaign_id)}/pause")

    async def resume(self, campaign_id: int) -> None:
        """Retoma uma campanha."""
        await self._transport.request("POST", f"/api/v1/campaigns/{encode_path_segment(campaign_id)}/resume")

    async def cancel(self, campaign_id: int) -> None:
        """Cancela uma campanha."""
        await self._transport.request("POST", f"/api/v1/campaigns/{encode_path_segment(campaign_id)}/cancel")


class AsyncTemplatesResource:
    """Gestão assíncrona de templates oficiais da Meta."""

    def __init__(self, transport: AsyncTransport) -> None:
        self._transport = transport

    async def list(
        self,
        params: TemplateListParams | Mapping[str, Any] | None = None,
        *,
        integration_id: str | None = None,
        status: str | None = None,
        category: str | None = None,
        language: str | None = None,
        query: str | None = None,
    ) -> list[MessageTemplateResponse]:
        """Lista templates da WABA."""
        q = _merge_params(
            params,
            {
                "integrationId": integration_id,
                "status": status,
                "category": category,
                "language": language,
                "query": query,
            },
            snake_to_camel={"integration_id": "integrationId"},
        )
        return cast(
            list[MessageTemplateResponse],
            await self._transport.request("GET", "/api/v1/templates", query=q),
        )

    async def get(self, template_id: str) -> MessageTemplateResponse:
        """Detalha um template pelo ID."""
        return cast(
            MessageTemplateResponse,
            await self._transport.request("GET", f"/api/v1/templates/{encode_path_segment(template_id)}"),
        )

    async def create(
        self,
        req: TemplateDraft,
        *,
        idempotency_key: str | None = None,
    ) -> MessageTemplateResponse:
        """Cria um novo template oficial na Meta."""
        return cast(
            MessageTemplateResponse,
            await self._transport.request(
                "POST",
                "/api/v1/templates",
                body=dict(req),
                idempotency_key=idempotency_key,
            ),
        )

    async def update(self, template_id: str, req: TemplateDraft) -> MessageTemplateResponse:
        """Atualiza um template oficial."""
        return cast(
            MessageTemplateResponse,
            await self._transport.request(
                "PUT",
                f"/api/v1/templates/{encode_path_segment(template_id)}",
                body=dict(req),
            ),
        )

    async def delete(self, template_id: str) -> None:
        """Exclui um template oficial."""
        await self._transport.request("DELETE", f"/api/v1/templates/{encode_path_segment(template_id)}")

    async def sync(
        self,
        *,
        integration_id: str | None = None,
        idempotency_key: str | None = None,
    ) -> SyncTemplatesResponse:
        """Enfileira a sincronização de templates com a Meta."""
        body: dict[str, Any] = {"integrationId": integration_id} if integration_id else {}
        return cast(
            SyncTemplatesResponse,
            await self._transport.request(
                "POST",
                "/api/v1/templates/sync",
                body=body,
                idempotency_key=idempotency_key,
            ),
        )


class AsyncPresetsResource:
    """CRUD assíncrono de modelos rápidos."""

    def __init__(self, transport: AsyncTransport) -> None:
        self._transport = transport

    async def list(
        self,
        params: PresetListParams | Mapping[str, Any] | None = None,
        *,
        q: str | None = None,
        kind: str | None = None,
        tag: str | None = None,
        page: int | None = None,
        size: int | None = None,
    ) -> MessagePresetPageResponse:
        """Lista modelos rápidos."""
        query = _merge_params(params, {"q": q, "kind": kind, "tag": tag, "page": page, "size": size})
        return cast(
            MessagePresetPageResponse,
            await self._transport.request("GET", "/api/v1/message-presets", query=query),
        )

    async def get(self, preset_id: str) -> MessagePresetResponse:
        """Detalha um modelo rápido."""
        return cast(
            MessagePresetResponse,
            await self._transport.request("GET", f"/api/v1/message-presets/{encode_path_segment(preset_id)}"),
        )

    async def create(
        self,
        req: MessagePresetRequest,
        *,
        idempotency_key: str | None = None,
    ) -> MessagePresetResponse:
        """Cria um modelo rápido."""
        return cast(
            MessagePresetResponse,
            await self._transport.request(
                "POST",
                "/api/v1/message-presets",
                body=dict(req),
                idempotency_key=idempotency_key,
            ),
        )

    async def update(self, preset_id: str, req: MessagePresetRequest) -> MessagePresetResponse:
        """Atualiza um modelo rápido."""
        return cast(
            MessagePresetResponse,
            await self._transport.request(
                "PUT",
                f"/api/v1/message-presets/{encode_path_segment(preset_id)}",
                body=dict(req),
            ),
        )

    async def delete(self, preset_id: str) -> None:
        """Exclui um modelo rápido."""
        await self._transport.request("DELETE", f"/api/v1/message-presets/{encode_path_segment(preset_id)}")

    async def duplicate(
        self,
        preset_id: str,
        *,
        idempotency_key: str | None = None,
    ) -> MessagePresetResponse:
        """Duplica um modelo rápido."""
        return cast(
            MessagePresetResponse,
            await self._transport.request(
                "POST",
                f"/api/v1/message-presets/{encode_path_segment(preset_id)}/duplicate",
                idempotency_key=idempotency_key,
            ),
        )


class AsyncChannelsResource:
    """Consulta assíncrona de canais Meta e números de WhatsApp."""

    def __init__(self, transport: AsyncTransport) -> None:
        self._transport = transport

    async def status(self) -> ChannelStatusResponse:
        """Retorna o resumo do estado dos canais Meta."""
        return cast(
            ChannelStatusResponse,
            await self._transport.request("GET", "/api/v1/channels/meta/status"),
        )

    async def integrations(self) -> list[MetaIntegrationResponse]:
        """Lista integrações Meta do tenant."""
        return cast(
            list[MetaIntegrationResponse],
            await self._transport.request("GET", "/api/v1/channels/meta/integrations"),
        )

    async def phone_numbers(
        self,
        params: PhoneNumbersParams | Mapping[str, Any] | None = None,
        *,
        integration_id: str | None = None,
    ) -> list[PhoneNumberResponse]:
        """Lista números de WhatsApp do tenant."""
        query = _merge_params(
            params,
            {"integrationId": integration_id},
            snake_to_camel={"integration_id": "integrationId"},
        )
        return cast(
            list[PhoneNumberResponse],
            await self._transport.request("GET", "/api/v1/channels/meta/phone-numbers", query=query),
        )


class AsyncWebhookEndpointsResource:
    """Administração assíncrona de endpoints de webhooks outbound."""

    def __init__(self, transport: AsyncTransport) -> None:
        self._transport = transport

    async def list(self) -> list[EndpointView]:
        """Lista endpoints de webhook outbound."""
        return cast(list[EndpointView], await self._transport.request("GET", "/api/v1/webhooks/endpoints"))

    async def create(
        self,
        req: CreateEndpointRequest,
        *,
        idempotency_key: str | None = None,
    ) -> EndpointSecret:
        """Cadastra um endpoint de webhook outbound."""
        return cast(
            EndpointSecret,
            await self._transport.request(
                "POST",
                "/api/v1/webhooks/endpoints",
                body=dict(req),
                idempotency_key=idempotency_key,
            ),
        )

    async def update(self, endpoint_id: str, req: UpdateEndpointRequest) -> EndpointView:
        """Atualiza um endpoint de webhook outbound."""
        return cast(
            EndpointView,
            await self._transport.request(
                "PATCH",
                f"/api/v1/webhooks/endpoints/{encode_path_segment(endpoint_id)}",
                body=dict(req),
            ),
        )

    async def delete(self, endpoint_id: str) -> None:
        """Remove um endpoint de webhook outbound."""
        await self._transport.request("DELETE", f"/api/v1/webhooks/endpoints/{encode_path_segment(endpoint_id)}")

    async def rotate_secret(self, endpoint_id: str) -> EndpointSecret:
        """Rotaciona o segredo de assinatura de um endpoint."""
        return cast(
            EndpointSecret,
            await self._transport.request(
                "POST",
                f"/api/v1/webhooks/endpoints/{encode_path_segment(endpoint_id)}/rotate-secret",
            ),
        )

    async def test(self, endpoint_id: str) -> TestEventResponse:
        """Dispara um evento de teste ``webhook.test``."""
        return cast(
            TestEventResponse,
            await self._transport.request(
                "POST",
                f"/api/v1/webhooks/endpoints/{encode_path_segment(endpoint_id)}/test",
            ),
        )

    async def deliveries(
        self,
        endpoint_id: str,
        params: DeliveriesParams | Mapping[str, Any] | None = None,
        *,
        status: str | None = None,
    ) -> list[DeliveryView]:
        """Lista as últimas entregas de um endpoint."""
        query = _merge_params(params, {"status": status})
        return cast(
            list[DeliveryView],
            await self._transport.request(
                "GET",
                f"/api/v1/webhooks/endpoints/{encode_path_segment(endpoint_id)}/deliveries",
                query=query,
            ),
        )

    async def redeliver(self, delivery_id: str) -> DeliveryView:
        """Reenvia manualmente uma entrega com falha."""
        return cast(
            DeliveryView,
            await self._transport.request(
                "POST",
                f"/api/v1/webhooks/deliveries/{encode_path_segment(delivery_id)}/redeliver",
            ),
        )


class AsyncWorkflowsResource:
    """Gestão assíncrona de fluxos do orquestrador."""

    def __init__(self, transport: AsyncTransport) -> None:
        self._transport = transport

    async def list(self) -> list[Workflow]:
        """Lista os fluxos de automação."""
        return cast(list[Workflow], await self._transport.request("GET", "/api/v1/orchestrator/workflows"))

    async def create(
        self,
        req: WorkflowRequest,
        *,
        idempotency_key: str | None = None,
    ) -> Workflow:
        """Cria ou atualiza um fluxo."""
        return cast(
            Workflow,
            await self._transport.request(
                "POST",
                "/api/v1/orchestrator/workflows",
                body=dict(req),
                idempotency_key=idempotency_key,
            ),
        )

    async def validate(self, req: WorkflowRequest) -> WorkflowValidationResponse:
        """Valida um fluxo sem salvar."""
        return cast(
            WorkflowValidationResponse,
            await self._transport.request("POST", "/api/v1/orchestrator/workflows/validate", body=dict(req)),
        )

    async def test(self, req: WorkflowTestRequest) -> WorkflowTestResponse:
        """Simula um fluxo a seco."""
        return cast(
            WorkflowTestResponse,
            await self._transport.request("POST", "/api/v1/orchestrator/workflows/test", body=dict(req)),
        )

    async def toggle(self, workflow_id: int) -> Workflow:
        """Ativa ou desativa um fluxo."""
        return cast(
            Workflow,
            await self._transport.request(
                "POST",
                f"/api/v1/orchestrator/workflows/{encode_path_segment(workflow_id)}/toggle",
            ),
        )

    async def delete(self, workflow_id: int) -> None:
        """Remove um fluxo pelo ID."""
        await self._transport.request(
            "DELETE",
            f"/api/v1/orchestrator/workflows/{encode_path_segment(workflow_id)}",
        )

    async def executions(self, params: Mapping[str, Any] | None = None) -> list[WorkflowExecution]:
        """Lista execuções de fluxos."""
        return cast(
            list[WorkflowExecution],
            await self._transport.request("GET", "/api/v1/orchestrator/executions", query=params),
        )

    async def catalog(self) -> WorkflowCatalogResponse:
        """Retorna o catálogo de gatilhos, blocos e limites."""
        return cast(
            WorkflowCatalogResponse,
            await self._transport.request("GET", "/api/v1/orchestrator/catalog"),
        )

    async def recipes(self) -> list[WorkflowRecipeResponse]:
        """Lista modelos prontos de fluxos."""
        return cast(
            list[WorkflowRecipeResponse],
            await self._transport.request("GET", "/api/v1/orchestrator/recipes"),
        )
