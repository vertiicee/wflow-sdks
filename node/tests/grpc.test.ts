import * as grpc from '@grpc/grpc-js';
import { afterEach, describe, expect, it } from 'vitest';
import {
  DEFAULT_GRPC_ADDRESS,
  createGrpcClient,
  loadWflowProto,
  type WflowGrpcClient,
} from '../src/grpc.js';

const serversToClose: grpc.Server[] = [];
const clientsToClose: WflowGrpcClient[] = [];

afterEach(async () => {
  while (clientsToClose.length > 0) {
    clientsToClose.pop()!.close();
  }
  while (serversToClose.length > 0) {
    const server = serversToClose.pop()!;
    await new Promise<void>((resolve) => {
      server.tryShutdown(() => resolve());
    });
  }
});

describe('gRPC opcional (@vertiice/wflow/grpc)', () => {
  it('usa grpc.wflow.vertiice.com:443 com TLS por padrão e mascara a API key em toString', () => {
    const client = createGrpcClient({ apiKey: 'wf_live_grpc_secret_7788' });
    clientsToClose.push(client);

    expect(client.address).toBe(DEFAULT_GRPC_ADDRESS);
    expect(DEFAULT_GRPC_ADDRESS).toBe('grpc.wflow.vertiice.com:443');
    expect(client.toString()).toContain('wf_…7788');
    expect(client.toString()).not.toContain('wf_live_grpc_secret_7788');
    expect(typeof client.whatsapp.SendMessage).toBe('function');
    expect(typeof client.channels.GetChannelStatus).toBe('function');
    expect(typeof client.webhooks.ListWebhookEndpoints).toBe('function');
  });

  it('injeta metadata authorization em chamadas para WhatsAppService, ChannelsService e WebhooksService', async () => {
    const proto = loadWflowProto();
    const server = new grpc.Server();
    const receivedAuthHeaders: string[] = [];

    const captureAuth = (call: grpc.ServerUnaryCall<unknown, unknown>): void => {
      const values = call.metadata.get('authorization');
      receivedAuthHeaders.push(String(values[0] ?? ''));
    };

    server.addService(proto.wflow.v1.WhatsAppService.service, {
      CheckHealth(
        call: grpc.ServerUnaryCall<Record<string, unknown>, Record<string, unknown>>,
        callback: grpc.sendUnaryData<Record<string, unknown>>,
      ) {
        captureAuth(call);
        callback(null, {
          status: 'UP',
          version: '1.0.0',
          meta_api_connected: true,
          sandbox_mode: false,
        });
      },
    });

    server.addService(proto.wflow.v1.ChannelsService.service, {
      GetChannelStatus(
        call: grpc.ServerUnaryCall<Record<string, unknown>, Record<string, unknown>>,
        callback: grpc.sendUnaryData<Record<string, unknown>>,
      ) {
        captureAuth(call);
        callback(null, {
          overall: 'CONNECTED',
          can_send: true,
          default_phone_number_id: 'phone-uuid-1',
        });
      },
    });

    server.addService(proto.wflow.v1.WebhooksService.service, {
      ListWebhookEndpoints(
        call: grpc.ServerUnaryCall<Record<string, unknown>, Record<string, unknown>>,
        callback: grpc.sendUnaryData<Record<string, unknown>>,
      ) {
        captureAuth(call);
        callback(null, {
          endpoints: [
            {
              id: 'ep-1',
              url: 'https://crm.exemplo.com.br/webhooks/wflow',
              events: ['message.received'],
              active: true,
            },
          ],
        });
      },
    });

    const port = await new Promise<number>((resolve, reject) => {
      server.bindAsync(
        '127.0.0.1:0',
        grpc.ServerCredentials.createInsecure(),
        (err, boundPort) => {
          if (err) reject(err);
          else resolve(boundPort);
        },
      );
    });
    serversToClose.push(server);

    const apiKey = 'wf_test_grpc_token_4321';
    const client = createGrpcClient({
      apiKey,
      address: `127.0.0.1:${port}`,
      insecure: true,
    });
    clientsToClose.push(client);

    const health = await new Promise<Record<string, unknown>>((resolve, reject) => {
      client.whatsapp.CheckHealth({}, (err, res) => (err ? reject(err) : resolve(res)));
    });
    expect(health['status']).toBe('UP');
    expect(health['meta_api_connected']).toBe(true);

    const channelStatus = await new Promise<Record<string, unknown>>((resolve, reject) => {
      client.channels.GetChannelStatus({}, (err, res) => (err ? reject(err) : resolve(res)));
    });
    expect(channelStatus['overall']).toBe('CONNECTED');
    expect(channelStatus['can_send']).toBe(true);

    const endpoints = await new Promise<Record<string, unknown>>((resolve, reject) => {
      client.webhooks.ListWebhookEndpoints({}, (err, res) => (err ? reject(err) : resolve(res)));
    });
    expect(Array.isArray(endpoints['endpoints'])).toBe(true);
    expect((endpoints['endpoints'] as Array<Record<string, unknown>>)[0]?.['id']).toBe('ep-1');

    expect(receivedAuthHeaders).toEqual([
      `Bearer ${apiKey}`,
      `Bearer ${apiKey}`,
      `Bearer ${apiKey}`,
    ]);
  });
});
