"""Cliente gRPC opcional do SDK Python do wflow.

Requer a instalação do extra opcional::

    pip install "wflow-sdk[grpc]"

Expõe ``create_grpc_channel``, ``create_async_grpc_channel``, ``WflowGrpcClient`` e os
stubs gerados a partir de ``contract/wflow_service.proto`` (``WhatsAppService``,
``ChannelsService`` e ``WebhooksService``).
"""

from __future__ import annotations

from types import TracebackType
from typing import Any, Sequence

from .._http import mask_api_key

DEFAULT_GRPC_ADDRESS = "grpc.wflow.vertiice.com:443"

_MISSING_GRPC_MSG = (
    "Dependências opcionais de gRPC não estão instaladas. "
    'Instale com: pip install "wflow-sdk[grpc]"'
)

try:
    import grpc
except ImportError as _exc:  # pragma: no cover - exercitado quando [grpc] não está instalado
    raise ImportError(_MISSING_GRPC_MSG) from _exc

from . import wflow_service_pb2, wflow_service_pb2_grpc
from .wflow_service_pb2_grpc import (
    ChannelsServiceStub,
    WebhooksServiceStub,
    WhatsAppServiceStub,
)


class _BearerTokenAuthPlugin(grpc.AuthMetadataPlugin):  # type: ignore[misc]
    """Injeta a metadata ``authorization: Bearer <api_key>`` em todas as chamadas gRPC."""

    def __init__(self, api_key: str) -> None:
        self._header = f"Bearer {api_key}"

    def __call__(
        self,
        context: Any,
        callback: Any,
    ) -> None:
        callback((("authorization", self._header),), None)


def _validate_grpc_api_key(api_key: str) -> str:
    stripped = api_key.strip()
    if not stripped:
        raise ValueError("O parâmetro 'api_key' é obrigatório e não pode ser vazio.")
    return stripped


def _build_channel_credentials(
    api_key: str,
    root_certificates: bytes | None = None,
) -> Any:
    ssl_creds = grpc.ssl_channel_credentials(root_certificates=root_certificates)
    call_creds = grpc.metadata_call_credentials(_BearerTokenAuthPlugin(api_key))
    return grpc.composite_channel_credentials(ssl_creds, call_creds)


def create_grpc_channel(
    api_key: str,
    address: str = DEFAULT_GRPC_ADDRESS,
    *,
    root_certificates: bytes | None = None,
    options: Sequence[tuple[str, Any]] | None = None,
) -> Any:
    """Cria um canal gRPC seguro (TLS) com autenticação automática por API key.

    A metadata ``authorization: Bearer <api_key>`` é injetada automaticamente em
    todas as chamadas feitas através do canal retornado.

    Parâmetros:
        api_key: Chave de API do wflow (``wf_…``).
        address: Endereço ``host:porta`` do servidor gRPC (padrão: ``grpc.wflow.vertiice.com:443``).
        root_certificates: Certificados CA raiz em PEM (opcional; usa os do sistema se omitido).
        options: Lista opcional de pares ``(chave, valor)`` de opções do canal gRPC.
    """
    validated_key = _validate_grpc_api_key(api_key)
    credentials = _build_channel_credentials(validated_key, root_certificates=root_certificates)
    return grpc.secure_channel(address, credentials, options=options)


def create_async_grpc_channel(
    api_key: str,
    address: str = DEFAULT_GRPC_ADDRESS,
    *,
    root_certificates: bytes | None = None,
    options: Sequence[tuple[str, Any]] | None = None,
) -> Any:
    """Cria um canal gRPC assíncrono (``grpc.aio``) seguro (TLS) com auth por metadata."""
    validated_key = _validate_grpc_api_key(api_key)
    credentials = _build_channel_credentials(validated_key, root_certificates=root_certificates)
    return grpc.aio.secure_channel(address, credentials, options=options)


class WflowGrpcClient:
    """Cliente gRPC de conveniência com acesso aos 3 serviços do ``wflow_service.proto``.

    Atributos:
        whatsapp: ``WhatsAppServiceStub`` (envio, agendamento, campanhas, streaming, saúde).
        channels: ``ChannelsServiceStub`` (canais Meta, números, templates, status).
        webhooks: ``WebhooksServiceStub`` (endpoints outbound, entregas, reenvio).
    """

    def __init__(
        self,
        api_key: str,
        address: str = DEFAULT_GRPC_ADDRESS,
        *,
        root_certificates: bytes | None = None,
        options: Sequence[tuple[str, Any]] | None = None,
        channel: Any = None,
    ) -> None:
        self._api_key = _validate_grpc_api_key(api_key)
        self._address = address
        self._owns_channel = channel is None
        self.channel = (
            channel
            if channel is not None
            else create_grpc_channel(
                self._api_key,
                address,
                root_certificates=root_certificates,
                options=options,
            )
        )
        self.whatsapp = WhatsAppServiceStub(self.channel)
        self.channels = ChannelsServiceStub(self.channel)
        self.webhooks = WebhooksServiceStub(self.channel)

    def close(self) -> None:
        """Fecha o canal gRPC subjacente (quando criado por este cliente)."""
        if self._owns_channel:
            self.channel.close()

    def __enter__(self) -> WflowGrpcClient:
        return self

    def __exit__(
        self,
        exc_type: type[BaseException] | None,
        exc_val: BaseException | None,
        exc_tb: TracebackType | None,
    ) -> None:
        self.close()

    def __repr__(self) -> str:
        return f"WflowGrpcClient(api_key={mask_api_key(self._api_key)!r}, address={self._address!r})"

    def __str__(self) -> str:
        return self.__repr__()


__all__ = [
    "DEFAULT_GRPC_ADDRESS",
    "create_grpc_channel",
    "create_async_grpc_channel",
    "WflowGrpcClient",
    "WhatsAppServiceStub",
    "ChannelsServiceStub",
    "WebhooksServiceStub",
    "wflow_service_pb2",
    "wflow_service_pb2_grpc",
]
