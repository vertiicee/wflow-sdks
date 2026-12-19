# Changelog

Todas as mudanças relevantes do pacote `@vertiice/wflow` são documentadas neste arquivo.

## [0.1.0] - 2026-12-19

### Adicionado
- Cliente REST oficial (`Wflow`) baseado em `fetch` nativo do Node.js (≥ 18), sem dependências obrigatórias em runtime.
- Tipos TypeScript estritos gerados diretamente de `contract/wflow-openapi.json` via `openapi-typescript` (`src/generated/openapi.ts`).
- Recursos completos: `messages`, `conversations`, `schedules`, `media` (incluindo upload em 3 etapas direto para S3 sem `Authorization`), `contacts` (incluindo importação e exportação CSV), `campaigns`, `templates`, `presets`, `channels`, `webhookEndpoints`, `workflows` e método genérico `client.request(...)`.
- Tratamento de erros RFC 9457 Problem Details (`WflowApiError` e subclasses `401`, `403`, `404`, `409`, `422`, `429`, `WflowNetworkError` e `WflowSignatureError`).
- Retries automáticos com backoff exponencial + jitter e suporte a `Retry-After` em `429`, `502`, `503`, `504` e falhas de rede exclusivamente para métodos idempotentes (`GET`, `DELETE`, `PUT`) e `POST` com `idempotencyKey`.
- Verificação de assinatura de webhooks outbound (`Webhooks.verifySignature` e `Webhooks.constructEvent`) com `crypto.timingSafeEqual` e proteção contra replay.
- Cliente gRPC opcional no subpath `@vertiice/wflow/grpc` (`createGrpcClient`) com TLS padrão em `grpc.wflow.vertiice.com:443`, injeção automática de metadata `authorization` e empacotamento de `wflow_service.proto`.
- Build dual ESM + CJS + declarações `.d.ts` e suíte de testes Vitest sem chamadas externas.
