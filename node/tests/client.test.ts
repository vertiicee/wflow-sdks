import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { inspect } from 'node:util';
import { afterEach, describe, expect, it } from 'vitest';
import {
  Wflow,
  WflowApiError,
  WflowAuthenticationError,
  WflowConflictError,
  WflowForbiddenError,
  WflowNetworkError,
  WflowNotFoundError,
  WflowRateLimitError,
  WflowValidationError,
} from '../src/index.js';

interface RecordedRequest {
  method: string;
  url: string;
  headers: IncomingMessage['headers'];
  body: Buffer;
}

type RequestHandler = (
  req: RecordedRequest,
  res: ServerResponse,
) => void | Promise<void>;

async function startMockServer(handler: RequestHandler): Promise<{
  server: Server;
  baseUrl: string;
  requests: RecordedRequest[];
}> {
  const requests: RecordedRequest[] = [];
  const server = createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on('data', (chunk: Buffer) => chunks.push(chunk));
    req.on('end', () => {
      const recorded: RecordedRequest = {
        method: req.method ?? 'GET',
        url: req.url ?? '/',
        headers: req.headers,
        body: Buffer.concat(chunks),
      };
      requests.push(recorded);
      Promise.resolve(handler(recorded, res)).catch((err) => {
        res.statusCode = 500;
        res.end(String(err));
      });
    });
  });

  await new Promise<void>((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve());
  });

  const address = server.address();
  if (!address || typeof address === 'string') {
    throw new Error('Falha ao obter porta do servidor local.');
  }

  return {
    server,
    baseUrl: `http://127.0.0.1:${address.port}`,
    requests,
  };
}

const activeServers: Server[] = [];

async function closeServer(server: Server): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    server.close((err) => (err ? reject(err) : resolve()));
  });
}

afterEach(async () => {
  while (activeServers.length > 0) {
    const server = activeServers.pop()!;
    await closeServer(server);
  }
});

describe('Wflow REST client', () => {
  it('envia Authorization, Accept e User-Agent e mascara a API key em toString/inspect', async () => {
    const mock = await startMockServer((req, res) => {
      res.setHeader('Content-Type', 'application/json');
      res.end(
        JSON.stringify({
          success: true,
          messageId: 'wamid.123',
          status: 'SENT',
        }),
      );
    });
    activeServers.push(mock.server);

    const apiKey = 'wf_live_segredo_super_confidencial_abcd';
    const client = new Wflow({ apiKey, baseUrl: mock.baseUrl });

    expect(client.toString()).toContain('wf_…abcd');
    expect(client.toString()).not.toContain(apiKey);
    expect(inspect(client)).toContain('wf_…abcd');
    expect(inspect(client)).not.toContain(apiKey);

    const result = await client.messages.send({
      to: '5511987654321',
      text: 'Olá pelo wflow!',
      customId: 'pedido-42',
    });

    expect(result.success).toBe(true);
    expect(result.messageId).toBe('wamid.123');
    expect(mock.requests).toHaveLength(1);

    const recorded = mock.requests[0]!;
    expect(recorded.method).toBe('POST');
    expect(recorded.url).toBe('/api/v1/messages/send');
    expect(recorded.headers['authorization']).toBe(`Bearer ${apiKey}`);
    expect(recorded.headers['accept']).toBe('application/json');
    expect(recorded.headers['content-type']).toBe('application/json');
    expect(recorded.headers['user-agent']).toMatch(/^wflow-sdk-node\/0\.1\.0 \(node\/.+\)$/);

    const sentPayload = JSON.parse(recorded.body.toString('utf8'));
    expect(sentPayload).toEqual({
      to: '5511987654321',
      text: 'Olá pelo wflow!',
      customId: 'pedido-42',
    });
  });

  it('aceita assinatura construtora alternativa new Wflow(apiKey, options)', async () => {
    const mock = await startMockServer((_req, res) => {
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ overall: 'CONNECTED', canSend: true }));
    });
    activeServers.push(mock.server);

    const client = new Wflow('wf_live_alt_9999', { baseUrl: mock.baseUrl });
    const status = await client.channels.status();

    expect(status.canSend).toBe(true);
    expect(mock.requests[0]?.headers['authorization']).toBe('Bearer wf_live_alt_9999');
  });

  it('converte Problem Details (RFC 9457) em WflowApiError e subclasses específicas', async () => {
    const cases: Array<{
      status: number;
      expectedClass: new (...args: never[]) => WflowApiError;
      problem: Record<string, unknown>;
      extraHeaders?: Record<string, string>;
    }> = [
      {
        status: 401,
        expectedClass: WflowAuthenticationError,
        problem: {
          type: 'https://wflow.vertiice.com/errors/unauthorized',
          title: 'Unauthorized',
          status: 401,
          detail: 'Chave revogada',
          code: 'AUTH_INVALID_KEY',
          traceId: 'trace-401',
        },
      },
      {
        status: 403,
        expectedClass: WflowForbiddenError,
        problem: {
          type: 'https://wflow.vertiice.com/errors/forbidden',
          title: 'Forbidden',
          status: 403,
          detail: 'Escopo messages:write obrigatório',
          code: 'AUTH_MISSING_SCOPE',
          traceId: 'trace-403',
        },
      },
      {
        status: 404,
        expectedClass: WflowNotFoundError,
        problem: {
          title: 'Not Found',
          status: 404,
          detail: 'Campanha não encontrada',
          code: 'NOT_FOUND',
          traceId: 'trace-404',
        },
      },
      {
        status: 409,
        expectedClass: WflowConflictError,
        problem: {
          title: 'Conflict',
          status: 409,
          detail: 'Endpoint já cadastrado',
          code: 'DUPLICATE_ENDPOINT',
          traceId: 'trace-409',
        },
      },
      {
        status: 422,
        expectedClass: WflowValidationError,
        problem: {
          type: 'https://wflow.vertiice.com/errors/validation',
          title: 'Validation Failed',
          status: 422,
          detail: 'Campos inválidos',
          code: 'VALIDATION_ERROR',
          traceId: 'trace-422',
          errors: [
            { field: 'to', message: 'Telefone inválido' },
            { field: 'text', message: 'Obrigatório quando não há mídia' },
          ],
        },
      },
      {
        status: 429,
        expectedClass: WflowRateLimitError,
        problem: {
          title: 'Too Many Requests',
          status: 429,
          detail: 'Limite por minuto excedido',
          code: 'RATE_LIMITED',
          traceId: 'trace-429',
        },
        extraHeaders: { 'Retry-After': '12' },
      },
    ];

    for (const testCase of cases) {
      const mock = await startMockServer((_req, res) => {
        res.statusCode = testCase.status;
        res.setHeader('Content-Type', 'application/problem+json');
        if (testCase.extraHeaders) {
          for (const [k, v] of Object.entries(testCase.extraHeaders)) {
            res.setHeader(k, v);
          }
        }
        res.end(JSON.stringify(testCase.problem));
      });
      activeServers.push(mock.server);

      const client = new Wflow({
        apiKey: 'wf_test_err_1234',
        baseUrl: mock.baseUrl,
        maxRetries: 0,
      });

      let caught: unknown;
      try {
        await client.messages.send({ to: '5511999999999', text: 'teste' });
      } catch (err) {
        caught = err;
      }

      expect(caught).toBeInstanceOf(WflowApiError);
      expect(caught).toBeInstanceOf(testCase.expectedClass);

      const apiErr = caught as WflowApiError;
      expect(apiErr.status).toBe(testCase.status);
      expect(apiErr.code).toBe(testCase.problem['code']);
      expect(apiErr.title).toBe(testCase.problem['title']);
      expect(apiErr.detail).toBe(testCase.problem['detail']);
      expect(apiErr.traceId).toBe(testCase.problem['traceId']);
      expect(apiErr.rawBody).toBe(JSON.stringify(testCase.problem));

      if (testCase.status === 403) {
        expect(apiErr.message.toLowerCase()).toContain('escopo faltando');
      }
      if (testCase.status === 422) {
        expect(apiErr.errors).toEqual([
          { field: 'to', message: 'Telefone inválido' },
          { field: 'text', message: 'Obrigatório quando não há mídia' },
        ]);
      }
      if (testCase.status === 429) {
        expect(apiErr.retryAfterMs).toBe(12_000);
      }
    }
  });

  it('repete GET em 503 até ter sucesso e NÃO repete POST sem idempotencyKey', async () => {
    let getAttempts = 0;
    let postAttempts = 0;

    const mock = await startMockServer((req, res) => {
      if (req.method === 'GET' && req.url === '/api/v1/contacts/tags') {
        getAttempts += 1;
        if (getAttempts < 3) {
          res.statusCode = 503;
          res.setHeader('Content-Type', 'application/problem+json');
          res.end(JSON.stringify({ status: 503, title: 'Service Unavailable', detail: 'Tente novamente' }));
          return;
        }
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify(['vip', 'leads']));
        return;
      }

      if (req.method === 'POST' && req.url === '/api/v1/messages/send') {
        postAttempts += 1;
        res.statusCode = 503;
        res.setHeader('Content-Type', 'application/problem+json');
        res.end(JSON.stringify({ status: 503, title: 'Service Unavailable', detail: 'Indisponível' }));
        return;
      }

      res.statusCode = 404;
      res.end();
    });
    activeServers.push(mock.server);

    const client = new Wflow({
      apiKey: 'wf_test_retry_1234',
      baseUrl: mock.baseUrl,
      maxRetries: 2,
      retryBaseDelayMs: 5,
    });

    const tags = await client.contacts.tags();
    expect(tags).toEqual(['vip', 'leads']);
    expect(getAttempts).toBe(3);

    await expect(
      client.messages.send({ to: '5511999999999', text: 'Sem chave de idempotência' }),
    ).rejects.toBeInstanceOf(WflowApiError);
    expect(postAttempts).toBe(1);
  });

  it('repete POST em 503 quando idempotencyKey é informada e envia o cabeçalho Idempotency-Key', async () => {
    let attempts = 0;
    const mock = await startMockServer((req, res) => {
      attempts += 1;
      if (attempts === 1) {
        res.statusCode = 503;
        res.setHeader('Retry-After', '0');
        res.setHeader('Content-Type', 'application/problem+json');
        res.end(JSON.stringify({ status: 503, title: 'Service Unavailable' }));
        return;
      }
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ success: true, messageId: 'wamid.idem-1', status: 'SENT' }));
    });
    activeServers.push(mock.server);

    const client = new Wflow({
      apiKey: 'wf_test_idem_1234',
      baseUrl: mock.baseUrl,
      maxRetries: 2,
      retryBaseDelayMs: 5,
    });

    const resp = await client.messages.send(
      { to: '5511999999999', text: 'Com idempotência' },
      { idempotencyKey: 'msg-pedido-999' },
    );

    expect(resp.messageId).toBe('wamid.idem-1');
    expect(attempts).toBe(2);
    expect(mock.requests[0]?.headers['idempotency-key']).toBe('msg-pedido-999');
    expect(mock.requests[1]?.headers['idempotency-key']).toBe('msg-pedido-999');
  });

  it('repete GET em 429 respeitando Retry-After e em erro de rede', async () => {
    let rateLimitAttempts = 0;
    const rateMock = await startMockServer((_req, res) => {
      rateLimitAttempts += 1;
      if (rateLimitAttempts === 1) {
        res.statusCode = 429;
        res.setHeader('Retry-After', '0');
        res.setHeader('Content-Type', 'application/problem+json');
        res.end(JSON.stringify({ status: 429, title: 'Too Many Requests' }));
        return;
      }
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify([]));
    });
    activeServers.push(rateMock.server);

    const client = new Wflow({
      apiKey: 'wf_test_429_1234',
      baseUrl: rateMock.baseUrl,
      maxRetries: 2,
      retryBaseDelayMs: 5,
    });

    const list = await client.campaigns.list();
    expect(list).toEqual([]);
    expect(rateLimitAttempts).toBe(2);

    // Simula erro de rede transitório seguido de sucesso usando fetch customizado
    let networkAttempts = 0;
    const networkClient = new Wflow({
      apiKey: 'wf_test_net_1234',
      baseUrl: rateMock.baseUrl,
      maxRetries: 2,
      retryBaseDelayMs: 5,
      fetch: async (input, init) => {
        networkAttempts += 1;
        if (networkAttempts === 1) {
          throw new TypeError('fetch failed: ECONNRESET');
        }
        return globalThis.fetch(input, init);
      },
    });

    await networkClient.campaigns.list();
    expect(networkAttempts).toBe(2);
  });

  it('respeita o timeout configurado e lança WflowNetworkError com isTimeout=true', async () => {
    const mock = await startMockServer(async (_req, res) => {
      await new Promise((r) => setTimeout(r, 250));
      res.end('{}');
    });
    activeServers.push(mock.server);

    const client = new Wflow({
      apiKey: 'wf_test_timeout_1234',
      baseUrl: mock.baseUrl,
      timeout: 40,
      maxRetries: 0,
    });

    let caught: unknown;
    try {
      await client.channels.status();
    } catch (err) {
      caught = err;
    }

    expect(caught).toBeInstanceOf(WflowNetworkError);
    expect((caught as WflowNetworkError).isTimeout).toBe(true);
  });

  it('executa o fluxo completo de media.upload (3 chamadas, PUT S3 sem Authorization e com Content-Length exato)', async () => {
    const fileContent = Buffer.from('conteudo-binario-do-pdf-\x00\x01\x02-olá', 'utf8');

    const s3Mock = await startMockServer((_req, res) => {
      res.statusCode = 200;
      res.setHeader('ETag', '"etag-123"');
      res.end();
    });
    activeServers.push(s3Mock.server);

    const presignedUrl = `${s3Mock.baseUrl}/bucket/tenant-1/media-uuid-1?X-Amz-Signature=abc`;
    const apiMock = await startMockServer((req, res) => {
      res.setHeader('Content-Type', 'application/json');

      if (req.method === 'POST' && req.url === '/api/v1/media/uploads') {
        const body = JSON.parse(req.body.toString('utf8'));
        expect(body).toEqual({
          fileName: 'proposta.pdf',
          mimeType: 'application/pdf',
          sizeBytes: fileContent.byteLength,
        });
        res.end(
          JSON.stringify({
            id: 'media-uuid-1',
            uploadUrl: presignedUrl,
            uploadHeaders: {
              'Content-Type': 'application/pdf',
              'x-amz-meta-tenant': 'tenant-1',
            },
            expiresAt: '2026-12-19T18:00:00Z',
          }),
        );
        return;
      }

      if (req.method === 'POST' && req.url === '/api/v1/media/media-uuid-1/complete') {
        res.end(
          JSON.stringify({
            id: 'media-uuid-1',
            fileName: 'proposta.pdf',
            mimeType: 'application/pdf',
            sizeBytes: fileContent.byteLength,
            kind: 'DOCUMENT',
            publicUrl: 'https://cdn.wflow.vertiice.com/media-uuid-1/proposta.pdf',
            createdAt: '2026-12-19T17:00:00Z',
          }),
        );
        return;
      }

      res.statusCode = 404;
      res.end();
    });
    activeServers.push(apiMock.server);

    const client = new Wflow({ apiKey: 'wf_live_media_5678', baseUrl: apiMock.baseUrl });
    const asset = await client.media.upload(fileContent, 'proposta.pdf', 'application/pdf');

    expect(asset.id).toBe('media-uuid-1');
    expect(asset.publicUrl).toBe('https://cdn.wflow.vertiice.com/media-uuid-1/proposta.pdf');

    // Etapa 1 e 3 na API wflow (com Authorization)
    expect(apiMock.requests).toHaveLength(2);
    expect(apiMock.requests[0]?.url).toBe('/api/v1/media/uploads');
    expect(apiMock.requests[0]?.headers['authorization']).toBe('Bearer wf_live_media_5678');
    expect(apiMock.requests[1]?.url).toBe('/api/v1/media/media-uuid-1/complete');
    expect(apiMock.requests[1]?.headers['authorization']).toBe('Bearer wf_live_media_5678');

    // Etapa 2 no S3 (sem Authorization, com uploadHeaders e Content-Length exato)
    expect(s3Mock.requests).toHaveLength(1);
    const putReq = s3Mock.requests[0]!;
    expect(putReq.method).toBe('PUT');
    expect(putReq.headers['authorization']).toBeUndefined();
    expect(putReq.headers['content-type']).toBe('application/pdf');
    expect(putReq.headers['x-amz-meta-tenant']).toBe('tenant-1');
    expect(putReq.headers['content-length']).toBe(String(fileContent.byteLength));
    expect(putReq.body.equals(fileContent)).toBe(true);
  });

  it('suporta media.upload e contacts.importCsv a partir de caminho de arquivo e contacts.export em CSV', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'wflow-sdk-test-'));
    try {
      const csvPath = join(dir, 'clientes.csv');
      await writeFile(csvPath, 'name,phone\nMaria,5511999990000\n', 'utf8');

      const mock = await startMockServer((req, res) => {
        if (req.method === 'POST' && req.url === '/api/v1/contacts/import') {
          expect(req.headers['content-type']).toMatch(/^multipart\/form-data; boundary=/);
          const raw = req.body.toString('utf8');
          expect(raw).toContain('name="file"');
          expect(raw).toContain('filename="clientes.csv"');
          expect(raw).toContain('Maria,5511999990000');
          res.setHeader('Content-Type', 'application/json');
          res.end(
            JSON.stringify({
              totalProcessed: 1,
              importedCount: 1,
              updatedCount: 0,
              errorCount: 0,
              errorDetails: [],
            }),
          );
          return;
        }

        if (req.method === 'GET' && req.url === '/api/v1/contacts/export') {
          res.setHeader('Content-Type', 'text/csv; charset=utf-8');
          res.end('name,phone\nMaria,5511999990000\n');
          return;
        }

        res.statusCode = 404;
        res.end();
      });
      activeServers.push(mock.server);

      const client = new Wflow({ apiKey: 'wf_live_csv_1111', baseUrl: mock.baseUrl });
      const importResult = await client.contacts.importCsv(csvPath);
      expect(importResult.importedCount).toBe(1);

      const exported = await client.contacts.export();
      expect(Buffer.isBuffer(exported)).toBe(true);
      expect(exported.toString('utf8')).toContain('Maria,5511999990000');
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it('mapeia corretamente todos os recursos obrigatórios e o método genérico client.request', async () => {
    const mock = await startMockServer((req, res) => {
      res.setHeader('Content-Type', 'application/json');
      if (req.method === 'DELETE' || req.url.endsWith('/pause') || req.url.endsWith('/resume') || req.url.endsWith('/cancel')) {
        res.statusCode = 200;
        res.end();
        return;
      }
      res.end(JSON.stringify({ ok: true, method: req.method, url: req.url }));
    });
    activeServers.push(mock.server);

    const client = new Wflow({ apiKey: 'wf_live_all_2222', baseUrl: mock.baseUrl });

    await client.messages.logs({ page: 0, size: 20, phone: '5511999999999' });
    await client.conversations.list({ q: 'joão', limit: 10 });
    await client.conversations.messages('5511999999999', { limit: 25 });
    await client.schedules.list();
    await client.schedules.create({
      message: { to: '5511999999999', text: 'Agendada' },
      scheduledAt: '2026-12-25T12:00:00Z',
    });
    await client.schedules.delete(10);
    await client.media.policy();
    await client.media.list({ kind: 'IMAGE', page: 0, size: 10 });
    await client.media.delete('media-1');
    await client.contacts.list({ page: 0, size: 50, query: 'maria' });
    await client.contacts.create({ name: 'Maria', phone: '5511988887777' });
    await client.contacts.delete(7);
    await client.campaigns.list();
    await client.campaigns.get(3);
    await client.campaigns.create({
      name: 'Black Friday',
      messageTemplate: { text: 'Promoção!' },
    });
    await client.campaigns.pause(3);
    await client.campaigns.resume(3);
    await client.campaigns.cancel(3);
    await client.templates.list({ status: 'APPROVED', category: 'UTILITY' });
    await client.templates.get('tpl-1');
    await client.templates.create({ name: 'boas_vindas', language: 'pt_BR', category: 'UTILITY' });
    await client.templates.update('tpl-1', { name: 'boas_vindas', language: 'pt_BR', category: 'UTILITY' });
    await client.templates.delete('tpl-1');
    await client.templates.sync({ integrationId: 'int-1' });
    await client.presets.list({ q: 'saudação', kind: 'TEXT' });
    await client.presets.get('pre-1');
    await client.presets.create({ name: 'Boas-vindas', kind: 'TEXT', payload: { text: 'Olá!' } });
    await client.presets.update('pre-1', {
      name: 'Boas-vindas v2',
      kind: 'TEXT',
      payload: { text: 'Oi!' },
    });
    await client.presets.delete('pre-1');
    await client.presets.duplicate('pre-1');
    await client.channels.status();
    await client.channels.integrations();
    await client.channels.phoneNumbers({ integrationId: 'int-1' });
    await client.webhookEndpoints.list();
    await client.webhookEndpoints.create({
      url: 'https://crm.exemplo.com.br/webhooks/wflow',
      events: ['message.received'],
    });
    await client.webhookEndpoints.update('ep-1', { active: false });
    await client.webhookEndpoints.delete('ep-1');
    await client.webhookEndpoints.rotateSecret('ep-1');
    await client.webhookEndpoints.test('ep-1');
    await client.webhookEndpoints.deliveries('ep-1', { status: 'DEAD' });
    await client.webhookEndpoints.redeliver('del-1');
    await client.workflows.list();
    await client.workflows.create({ name: 'Fluxo CRM', triggerType: 'WHATSAPP_INCOMING' });
    await client.workflows.validate({ name: 'Fluxo CRM', triggerType: 'WHATSAPP_INCOMING' });
    await client.workflows.test({
      workflow: { name: 'Fluxo CRM', triggerType: 'WHATSAPP_INCOMING' },
    });
    await client.workflows.toggle(9);
    await client.workflows.delete(9);
    await client.workflows.executions();
    await client.workflows.catalog();
    await client.workflows.recipes();
    await client.request('GET', '/api/v1/webhooks/events');

    const calledRoutes = mock.requests.map((r) => `${r.method} ${r.url}`);
    expect(calledRoutes).toEqual([
      'GET /api/v1/messages/logs?page=0&size=20&phone=5511999999999',
      'GET /api/v1/conversations?q=jo%C3%A3o&limit=10',
      'GET /api/v1/conversations/5511999999999/messages?limit=25',
      'GET /api/v1/schedules',
      'POST /api/v1/schedules',
      'DELETE /api/v1/schedules/10',
      'GET /api/v1/media/policy',
      'GET /api/v1/media?kind=IMAGE&page=0&size=10',
      'DELETE /api/v1/media/media-1',
      'GET /api/v1/contacts?page=0&size=50&query=maria',
      'POST /api/v1/contacts',
      'DELETE /api/v1/contacts/7',
      'GET /api/v1/campaigns',
      'GET /api/v1/campaigns/3',
      'POST /api/v1/campaigns',
      'POST /api/v1/campaigns/3/pause',
      'POST /api/v1/campaigns/3/resume',
      'POST /api/v1/campaigns/3/cancel',
      'GET /api/v1/templates?status=APPROVED&category=UTILITY',
      'GET /api/v1/templates/tpl-1',
      'POST /api/v1/templates',
      'PUT /api/v1/templates/tpl-1',
      'DELETE /api/v1/templates/tpl-1',
      'POST /api/v1/templates/sync?integrationId=int-1',
      'GET /api/v1/message-presets?q=sauda%C3%A7%C3%A3o&kind=TEXT',
      'GET /api/v1/message-presets/pre-1',
      'POST /api/v1/message-presets',
      'PUT /api/v1/message-presets/pre-1',
      'DELETE /api/v1/message-presets/pre-1',
      'POST /api/v1/message-presets/pre-1/duplicate',
      'GET /api/v1/channels/meta/status',
      'GET /api/v1/channels/meta/integrations',
      'GET /api/v1/channels/meta/phone-numbers?integrationId=int-1',
      'GET /api/v1/webhooks/endpoints',
      'POST /api/v1/webhooks/endpoints',
      'PATCH /api/v1/webhooks/endpoints/ep-1',
      'DELETE /api/v1/webhooks/endpoints/ep-1',
      'POST /api/v1/webhooks/endpoints/ep-1/rotate-secret',
      'POST /api/v1/webhooks/endpoints/ep-1/test',
      'GET /api/v1/webhooks/endpoints/ep-1/deliveries?status=DEAD',
      'POST /api/v1/webhooks/deliveries/del-1/redeliver',
      'GET /api/v1/orchestrator/workflows',
      'POST /api/v1/orchestrator/workflows',
      'POST /api/v1/orchestrator/workflows/validate',
      'POST /api/v1/orchestrator/workflows/test',
      'POST /api/v1/orchestrator/workflows/9/toggle',
      'DELETE /api/v1/orchestrator/workflows/9',
      'GET /api/v1/orchestrator/executions',
      'GET /api/v1/orchestrator/catalog',
      'GET /api/v1/orchestrator/recipes',
      'GET /api/v1/webhooks/events',
    ]);
  });
});
