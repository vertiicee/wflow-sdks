# Changelog

## 0.1.0 — 2026-12-19

Primeira versão pública.

- Cliente REST com autenticação por chave, retries com backoff (429/502/503/504 e rede) só em chamadas seguras
  ou com `idempotencyKey`, timeout configurável e chave mascarada em `__toString`/`var_dump`.
- Recursos: mensagens, conversas, agendamentos, mídia (upload completo em 3 etapas), contatos, campanhas,
  templates, modelos rápidos, canais, endpoints de webhook e fluxos; `request()` genérico para as demais rotas.
- Erros RFC 9457 como exceções tipadas, com `problemCode()`, `detail`, `traceId` e erros por campo.
- `Webhooks::verifySignature()` / `constructEvent()` com comparação em tempo constante e janela anti-replay.
