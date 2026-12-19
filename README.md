# SDKs oficiais do wflow

Bibliotecas oficiais para integrar com o [wflow](https://wflow.vertiice.com), a plataforma da
[Vertiice](https://vertiice.com) sobre a **WhatsApp Cloud API oficial**: envio de mensagens (texto, botões, lista,
anexos, templates), mídia, contatos, campanhas, templates da Meta, modelos rápidos, webhooks e fluxos.

| Linguagem | Pasta | Pacote | gRPC | Instalação hoje |
|---|---|---|---|---|
| Node.js / TypeScript | [`node/`](node) | `@vertiice/wflow` | sim | `npm install https://wflow.vertiice.com/assets/sdk/vertiice-wflow-0.1.0.tgz` |
| Python | [`python/`](python) | `wflow-sdk` (módulo `wflow`) | sim (extra `[grpc]`) | `pip install https://wflow.vertiice.com/assets/sdk/wflow_sdk-0.1.0-py3-none-any.whl` |
| Java 17+ | [`java/`](java) | `wflow-sdk`, `wflow-grpc` | sim | JitPack: `com.github.vertiicee.wflow-sdks:wflow-sdk:v0.1.0` |
| PHP 8.1+ | [`php/`](php) | `vertiice/wflow-sdk` | não (só REST) | `composer config repositories.wflow vcs https://github.com/vertiicee/wflow-sdks` + `composer require vertiice/wflow-sdk:^0.1` |

A publicação em npm, PyPI, Maven Central e Packagist vem a seguir; os nomes dos pacotes já são os definitivos.

## O que todos os SDKs fazem

- Autenticação por chave de API (`Authorization: Bearer wf_…`), criada no painel em **Configurações › APIs e MCP**
  com só os escopos necessários. A chave nunca aparece em logs nem no `toString` do cliente.
- Erros da API (RFC 9457 Problem Details) viram exceções tipadas com `status`, `code`, `detail` e `traceId`;
  403 indica escopo faltando.
- Repetição automática em 429, 502, 503, 504 e falha de rede, com backoff e `Retry-After` — só em chamadas seguras
  (GET, PUT, DELETE) ou com `Idempotency-Key`, para nunca duplicar um envio.
- `media.upload` faz o fluxo completo de anexo: URL pré-assinada, envio direto ao armazenamento e confirmação.
- Verificação da assinatura dos webhooks (`X-Wflow-Signature: t=…,v1=…`, HMAC-SHA256 sobre o corpo bruto, tempo
  constante, janela de 5 minutos).
- `request(método, caminho, …)` para qualquer outra rota do contrato.

## Contrato

A pasta [`contract/`](contract) traz a fonte da verdade usada pelos SDKs, a mesma publicada no painel:

- `wflow-openapi.json` — OpenAPI 3 das rotas que aceitam chave de API, cada uma com `x-wflow-scopes`;
- `wflow_service.proto` — gRPC (`wflow.v1`) em `grpc.wflow.vertiice.com:443` (TLS, chave na metadata
  `authorization`);
- `wflow.postman_collection.json` — coleção Postman/Insomnia/Bruno;
- `webhooks-outbound.md` — eventos enviados ao seu sistema e como verificar a assinatura.

## Desenvolvimento

Cada pasta é independente e tem seus testes (sem rede externa). O CI roda as quatro em todo push.

```bash
cd node && npm ci && npm run build && npm test
cd python && pip install -e '.[dev,grpc]' && pytest
cd java && mvn -B verify
cd php && composer install && vendor/bin/phpunit
```

## Licença

[MIT](LICENSE) © Vertiice
