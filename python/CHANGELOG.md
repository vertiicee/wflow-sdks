# Changelog

Todas as alterações relevantes do SDK Python do wflow (`wflow-sdk`) são documentadas neste arquivo.

## [0.1.0] - 2026-12-19

### Adicionado

- Clientes síncrono (`Wflow`) e assíncrono (`AsyncWflow`) sobre `httpx` com suporte a context manager e mascaramento da API key em `repr`/`str`.
- Cobertura completa dos recursos REST da API pública do wflow: `messages`, `conversations`, `schedules`, `media` (incluindo upload completo em 3 etapas com `PUT` direto sem `Authorization`), `contacts` (incluindo importação e exportação CSV), `campaigns`, `templates`, `presets`, `channels`, `webhook_endpoints`, `workflows` e método genérico `request`.
- Modelos tipados (`TypedDict` + `py.typed`) fiéis aos esquemas do contrato OpenAPI 3, compatíveis com Python >= 3.9 sem dependências extras.
- Tratamento estruturado de erros RFC 9457 Problem Details (`WflowApiError` e subclasses para 401, 403, 404, 409, 422 e 429).
- Retries com backoff exponencial + jitter (base 500 ms) e suporte a `Retry-After` para status `429/502/503/504` e falhas de rede apenas em operações idempotentes (`GET`, `PUT`, `DELETE`) ou `POST` com `idempotency_key`.
- Módulo `wflow.webhooks` com `verify_signature` (comparação em tempo constante via `hmac.compare_digest`) e `construct_event`.
- Extra opcional `wflow-sdk[grpc]` com stubs gerados a partir de `contract/wflow_service.proto`, `create_grpc_channel`, `create_async_grpc_channel` e `WflowGrpcClient` (TLS + injeção automática de metadata `authorization`).
