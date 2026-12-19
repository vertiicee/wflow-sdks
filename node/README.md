# @vertiice/wflow

SDK oficial do **wflow** para Node.js e TypeScript — cliente tipado para a API REST (WhatsApp Cloud API oficial), verificação de assinatura de webhooks outbound e cliente gRPC opcional.

- **Node.js ≥ 18** (usa `fetch` nativo, zero dependências obrigatórias em runtime).
- **TypeScript estrito** com tipos gerados diretamente do contrato OpenAPI (`ESM` + `CJS` + `.d.ts`).
- **gRPC opcional** via subpath `@vertiice/wflow/grpc` (quem usa só REST não precisa instalar `@grpc/grpc-js`).

## Instalação

### 1. Pelo link de distribuição no site (antes da publicação no registro)

```bash
npm install https://wflow.vertiice.com/assets/sdk/vertiice-wflow-0.1.0.tgz
```

Ou a partir do arquivo `.tgz` baixado localmente:

```bash
npm install ./vertiice-wflow-0.1.0.tgz
```

### 2. Pelo registro npm (quando publicado)

```bash
npm install @vertiice/wflow
```

### Dependências opcionais para gRPC

Instale apenas se for utilizar o subpath `@vertiice/wflow/grpc`:

```bash
npm install @grpc/grpc-js @grpc/proto-loader
```

## Configuração inicial

Crie uma API key no painel do wflow em **Desenvolvedores → Chaves de API** (formato `wf_…`) com os escopos necessários para cada recurso e guarde-a em variável de ambiente.

```ts
import { Wflow } from '@vertiice/wflow';

const client = new Wflow({
  apiKey: process.env.WFLOW_API_KEY!,
  baseUrl: 'https://wflow.vertiice.com', // padrão
  timeout: 30_000,                       // padrão: 30s
  maxRetries: 2,                         // padrão: 2 (apenas métodos idempotentes ou POST com idempotencyKey)
});
```

> A API key nunca é exibida em logs: `client.toString()` e `console.log(client)` mascaram a chave no formato `wf_…abcd`.

## Exemplos de uso

### Envio de mensagem de texto

```ts
import { Wflow } from '@vertiice/wflow';

const client = new Wflow({ apiKey: process.env.WFLOW_API_KEY! });

const resposta = await client.messages.send(
  {
    to: '5511987654321',
    text: 'Olá! Recebemos o seu pedido #1234.',
    customId: 'pedido-1234',
  },
  {
    // Opcional: envia Idempotency-Key e habilita retry automático em erros transitórios (429/502/503/504)
    idempotencyKey: 'pedido-1234-confirmacao',
  },
);

console.log(resposta.messageId, resposta.status);
```

### Envio com anexo (upload de mídia + envio)

O método `client.media.upload` executa automaticamente o fluxo completo em 3 etapas: criação do upload no wflow, `PUT` direto no armazenamento S3 com `uploadHeaders` e `Content-Length` exato (sem enviar `Authorization`), e finalização para obter o ativo com `publicUrl`.

```ts
import { Wflow } from '@vertiice/wflow';

const client = new Wflow({ apiKey: process.env.WFLOW_API_KEY! });

// Aceita caminho de arquivo, Buffer, Uint8Array, ArrayBuffer ou Blob
const midia = await client.media.upload(
  './arquivos/proposta.pdf',
  'proposta.pdf',
  'application/pdf',
);

const envio = await client.messages.send({
  to: '5511987654321',
  text: 'Segue a proposta comercial em anexo.',
  attachments: [
    {
      mediaId: midia.id,
      url: midia.publicUrl,
      kind: 'DOCUMENT',
      fileName: 'proposta.pdf',
      caption: 'Proposta comercial',
    },
  ],
});

console.log('Enviado:', envio.messageId);
```

### Templates oficiais da Meta

```ts
import { Wflow } from '@vertiice/wflow';

const client = new Wflow({ apiKey: process.env.WFLOW_API_KEY! });

// Listar templates aprovados
const templates = await client.templates.list({
  status: 'APPROVED',
  category: 'UTILITY',
  language: 'pt_BR',
});

// Sincronizar templates com a Meta Graph API
await client.templates.sync();

// Enviar mensagem usando um template aprovado
const resposta = await client.messages.send({
  to: '5511987654321',
  template: {
    name: templates[0]?.name ?? 'confirmacao_pedido',
    language: 'pt_BR',
    bodyParameters: ['Maria', '#1234'],
  },
});

console.log(resposta.messageId);
```

### Contatos (criar, listar, tags, importar e exportar CSV)

```ts
import { writeFile } from 'node:fs/promises';
import { Wflow } from '@vertiice/wflow';

const client = new Wflow({ apiKey: process.env.WFLOW_API_KEY! });

// Cadastrar contato
const contato = await client.contacts.create({
  name: 'Maria Silva',
  phone: '5511987654321',
  email: 'maria@exemplo.com.br',
  tags: ['vip', 'sp'],
  optIn: true,
});

// Listar contatos e tags
const pagina = await client.contacts.list({ page: 0, size: 20, query: 'Maria' });
const tags = await client.contacts.tags();

// Importar CSV (a partir de caminho de arquivo ou Buffer/Uint8Array)
const importacao = await client.contacts.importCsv('./contatos.csv');
console.log(`Importados: ${importacao.importedCount}, erros: ${importacao.errorCount}`);

// Exportar contatos em CSV (retorna Buffer UTF-8)
const csvBuffer = await client.contacts.export();
await writeFile('./contatos-exportados.csv', csvBuffer);
```

### Webhooks outbound com Express (`express.raw`)

Valide sempre a assinatura sobre o **corpo bruto** (`Buffer`) antes de parsear o JSON. Responda `2xx` rapidamente e processe o evento de forma assíncrona.

```ts
import express from 'express';
import { Webhooks, WflowSignatureError } from '@vertiice/wflow';

const app = express();
const WEBHOOK_SECRET = process.env.WFLOW_WEBHOOK_SECRET!;

// IMPORTANTE: use express.raw na rota de webhook antes de qualquer express.json() global
app.post(
  '/webhooks/wflow',
  express.raw({ type: 'application/json' }),
  (req, res) => {
    const signature = req.header('X-Wflow-Signature');
    const rawBody = req.body as Buffer;

    try {
      const event = Webhooks.constructEvent(WEBHOOK_SECRET, signature, rawBody);

      switch (event.type) {
        case 'message.received':
          console.log('Mensagem recebida de:', event.data.from, event.data.text);
          break;
        case 'message.status':
          console.log('Status atualizado:', event.data.wamid, event.data.status);
          break;
        case 'channel.connected':
          console.log('Canal conectado:', event.data.displayPhoneNumber);
          break;
        default:
          console.log('Evento recebido:', event.type ?? event.event);
      }

      res.sendStatus(200);
    } catch (err) {
      if (err instanceof WflowSignatureError) {
        res.status(401).send(err.message);
        return;
      }
      res.sendStatus(500);
    }
  },
);

app.listen(3000);
```

Se preferir apenas validar o cabeçalho sem parsear o JSON, use `Webhooks.verifySignature(secret, signatureHeader, rawBody, toleranceSeconds = 300)`.

### Cliente gRPC opcional (`@vertiice/wflow/grpc`)

Conecta em `grpc.wflow.vertiice.com:443` com **TLS ativado por padrão** e injeta automaticamente `authorization: Bearer <apiKey>` na metadata de todas as chamadas nos serviços `WhatsAppService`, `ChannelsService` e `WebhooksService`.

```ts
import { createGrpcClient } from '@vertiice/wflow/grpc';

const grpcClient = createGrpcClient({
  apiKey: process.env.WFLOW_API_KEY!,
  // address: 'grpc.wflow.vertiice.com:443', // padrão
});

grpcClient.whatsapp.CheckHealth({}, (err, health) => {
  if (err) {
    console.error('Erro gRPC:', err);
    return;
  }
  console.log('Status do serviço:', health);
});

grpcClient.channels.GetChannelStatus({}, (err, status) => {
  if (!err) console.log('Canais:', status);
});

grpcClient.webhooks.ListWebhookEndpoints({}, (err, reply) => {
  if (!err) console.log('Endpoints:', reply);
  grpcClient.close();
});
```

## Recursos disponíveis

| Recurso | Métodos |
|---|---|
| `client.messages` | `send(req, options?)`, `logs(params?)` |
| `client.conversations` | `list(params?)`, `messages(phone, params?)` |
| `client.schedules` | `list(params?)`, `create(req)`, `delete(id)` |
| `client.media` | `policy()`, `list(params?)`, `delete(id)`, `upload(file, fileName, mimeType)` |
| `client.contacts` | `list(params?)`, `create(req)`, `delete(id)`, `tags()`, `importCsv(csv)`, `export()` |
| `client.campaigns` | `list(params?)`, `get(id)`, `create(req)`, `pause(id)`, `resume(id)`, `cancel(id)` |
| `client.templates` | `list(params?)`, `get(id)`, `create(req)`, `update(id, req)`, `delete(id)`, `sync(req?)` |
| `client.presets` | `list(params?)`, `get(id)`, `create(req)`, `update(id, req)`, `delete(id)`, `duplicate(id)` |
| `client.channels` | `status()`, `integrations()`, `phoneNumbers(params?)` |
| `client.webhookEndpoints` | `list()`, `create(req)`, `update(id, req)`, `delete(id)`, `rotateSecret(id)`, `test(id)`, `deliveries(id, params?)`, `redeliver(deliveryId)` |
| `client.workflows` | `list()`, `create(req)`, `validate(req)`, `test(req)`, `toggle(id)`, `delete(id)`, `executions(params?)`, `catalog()`, `recipes()` |
| `client.request` | `request(method, path, body?, query?, options?)` para qualquer outra rota pública do contrato |

## Tratamento de erros (RFC 9457 Problem Details)

Todas as respostas de erro HTTP da API lançam `WflowApiError` (ou uma subclasse específica) com `status`, `code`, `title`, `detail`, `traceId`, `errors` e `rawBody`:

- `401` → `WflowAuthenticationError`
- `403` → `WflowForbiddenError` (indica escopo faltando ou permissão insuficiente)
- `404` → `WflowNotFoundError`
- `409` → `WflowConflictError`
- `422` → `WflowValidationError` (`errors[]` com `field` e `message`)
- `429` → `WflowRateLimitError` (`retryAfterMs` quando o cabeçalho `Retry-After` é enviado)
- Erro de rede / timeout → `WflowNetworkError` (`isTimeout`)
- Assinatura de webhook inválida → `WflowSignatureError`

```ts
import { WflowApiError, WflowForbiddenError, WflowValidationError } from '@vertiice/wflow';

try {
  await client.messages.send({ to: 'invalido', text: '' });
} catch (err) {
  if (err instanceof WflowForbiddenError) {
    console.error('Verifique os escopos da API key:', err.message);
  } else if (err instanceof WflowValidationError) {
    console.error('Campos inválidos:', err.errors, 'traceId:', err.traceId);
  } else if (err instanceof WflowApiError) {
    console.error(`HTTP ${err.status} (${err.code}): ${err.detail}`);
  }
}
```

## Licença

MIT — consulte o arquivo `LICENSE` na raiz do repositório.
