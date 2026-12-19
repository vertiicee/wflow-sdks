# Changelog

## 0.1.0 — 2026-12-19

Primeira versão pública.

- `wflow-sdk`: cliente REST sobre `java.net.http` (Java 17+) com builder, retries com backoff e `Retry-After`
  só em chamadas seguras ou com `Idempotency-Key`, chave mascarada em `toString`; recursos de mensagens,
  conversas, agendamentos, mídia (upload em 3 etapas), contatos (import/export CSV), campanhas, templates,
  modelos rápidos, canais, endpoints de webhook e fluxos; `request()` genérico; `SendMessageRequest` tipado.
- Erros RFC 9457 como `WflowApiException` e subclasses por status, com `code`, `detail`, `traceId` e erros por campo.
- `WflowWebhooks.verifySignature` / `constructEvent` com `MessageDigest.isEqual` e janela anti-replay.
- `wflow-grpc`: stubs do `wflow.v1`, `WflowGrpc.channel(apiKey)` com TLS e interceptor de autenticação.
