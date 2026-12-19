import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import * as grpc from '@grpc/grpc-js';
import * as protoLoader from '@grpc/proto-loader';
import { WflowError } from './errors.js';
import { maskApiKey } from './http.js';

/** Endereço gRPC padrão de produção do wflow (com TLS). */
export const DEFAULT_GRPC_ADDRESS = 'grpc.wflow.vertiice.com:443';

const INSPECT_CUSTOM = Symbol.for('nodejs.util.inspect.custom');

/** Opções de criação do cliente gRPC opcional do wflow. */
export interface CreateGrpcClientOptions {
  /** API key do tenant no formato `wf_…` enviada na metadata `authorization: Bearer <key>`. */
  apiKey: string;
  /** Endereço `host:porta` do servidor gRPC (padrão: `grpc.wflow.vertiice.com:443`). */
  address?: string;
  /** Credenciais gRPC customizadas (padrão: TLS via `grpc.credentials.createSsl()`). */
  credentials?: grpc.ChannelCredentials;
  /**
   * Usa conexão sem TLS (`grpc.credentials.createInsecure()`).
   * Indicado apenas para desenvolvimento ou testes locais. Padrão: `false` (TLS ligado).
   */
  insecure?: boolean;
  /** Opções adicionais do canal `@grpc/grpc-js`. */
  channelOptions?: grpc.ChannelOptions;
  /** Caminho alternativo para o arquivo `wflow_service.proto` (opcional). */
  protoPath?: string;
}

/** Callback padrão de chamadas unárias no `@grpc/grpc-js`. */
export type GrpcUnaryCallback<TResponse> = (
  error: grpc.ServiceError | null,
  response: TResponse,
) => void;

/** Assinatura de um método RPC unário do `@grpc/grpc-js`. */
export interface GrpcUnaryMethod<TRequest = Record<string, unknown>, TResponse = Record<string, unknown>> {
  (request: TRequest, callback: GrpcUnaryCallback<TResponse>): grpc.ClientUnaryCall;
  (
    request: TRequest,
    metadata: grpc.Metadata,
    callback: GrpcUnaryCallback<TResponse>,
  ): grpc.ClientUnaryCall;
  (
    request: TRequest,
    options: Partial<grpc.CallOptions>,
    callback: GrpcUnaryCallback<TResponse>,
  ): grpc.ClientUnaryCall;
  (
    request: TRequest,
    metadata: grpc.Metadata,
    options: Partial<grpc.CallOptions>,
    callback: GrpcUnaryCallback<TResponse>,
  ): grpc.ClientUnaryCall;
}

/** Assinatura de um método RPC server-streaming do `@grpc/grpc-js`. */
export interface GrpcServerStreamMethod<
  TRequest = Record<string, unknown>,
  TResponse = Record<string, unknown>,
> {
  (request: TRequest, options?: Partial<grpc.CallOptions>): grpc.ClientReadableStream<TResponse>;
  (
    request: TRequest,
    metadata?: grpc.Metadata,
    options?: Partial<grpc.CallOptions>,
  ): grpc.ClientReadableStream<TResponse>;
}

/** Cliente tipado do serviço `wflow.v1.WhatsAppService`. */
export interface WhatsAppServiceClient extends grpc.Client {
  SendMessage: GrpcUnaryMethod;
  ScheduleMessage: GrpcUnaryMethod;
  LaunchCampaign: GrpcUnaryMethod;
  GetCampaignStatus: GrpcUnaryMethod;
  StreamCampaignProgress: GrpcServerStreamMethod;
  CheckHealth: GrpcUnaryMethod;
}

/** Cliente tipado do serviço `wflow.v1.ChannelsService`. */
export interface ChannelsServiceClient extends grpc.Client {
  CreateSignupSession: GrpcUnaryMethod;
  CompleteSignup: GrpcUnaryMethod;
  ConnectManual: GrpcUnaryMethod;
  ListIntegrations: GrpcUnaryMethod;
  ListPhoneNumbers: GrpcUnaryMethod;
  ListTemplates: GrpcUnaryMethod;
  SyncTemplates: GrpcUnaryMethod;
  GetChannelStatus: GrpcUnaryMethod;
}

/** Cliente tipado do serviço `wflow.v1.WebhooksService`. */
export interface WebhooksServiceClient extends grpc.Client {
  ListWebhookEndpoints: GrpcUnaryMethod;
  CreateWebhookEndpoint: GrpcUnaryMethod;
  UpdateWebhookEndpoint: GrpcUnaryMethod;
  DeleteWebhookEndpoint: GrpcUnaryMethod;
  RotateWebhookSecret: GrpcUnaryMethod;
  SendWebhookTest: GrpcUnaryMethod;
  ListWebhookDeliveries: GrpcUnaryMethod;
  RedeliverWebhook: GrpcUnaryMethod;
}

/** Conjunto dos três serviços gRPC do wflow com autenticação injetada automaticamente. */
export interface WflowGrpcClient {
  /** Endereço gRPC utilizado por este cliente. */
  readonly address: string;
  /** Serviço `wflow.v1.WhatsAppService`. */
  readonly whatsapp: WhatsAppServiceClient;
  /** Serviço `wflow.v1.ChannelsService`. */
  readonly channels: ChannelsServiceClient;
  /** Serviço `wflow.v1.WebhooksService`. */
  readonly webhooks: WebhooksServiceClient;
  /** Encerra os canais gRPC abertos pelos três serviços. */
  close(): void;
  /** Representação segura com a API key mascarada (`wf_…abcd`). */
  toString(): string;
}

interface WflowProtoPackage {
  wflow: {
    v1: {
      WhatsAppService: grpc.ServiceClientConstructor;
      ChannelsService: grpc.ServiceClientConstructor;
      WebhooksService: grpc.ServiceClientConstructor;
    };
  };
}

/**
 * Localiza o arquivo `wflow_service.proto` empacotado junto com o SDK.
 */
export function resolveProtoPath(overridePath?: string): string {
  if (overridePath) {
    if (!existsSync(overridePath)) {
      throw new WflowError(`Arquivo proto não encontrado no caminho informado: ${overridePath}`);
    }
    return overridePath;
  }

  const baseDir = typeof __dirname === 'string' ? __dirname : dirname(process.argv[1] ?? '.');
  const candidates = [
    resolve(baseDir, '../proto/wflow_service.proto'),
    resolve(baseDir, './proto/wflow_service.proto'),
    resolve(baseDir, '../../contract/wflow_service.proto'),
  ];

  for (const candidate of candidates) {
    if (existsSync(candidate)) {
      return candidate;
    }
  }

  throw new WflowError(
    `Não foi possível localizar o arquivo wflow_service.proto. Caminhos verificados: ${candidates.join(', ')}`,
  );
}

/**
 * Carrega a definição gRPC de `wflow_service.proto` via `@grpc/proto-loader`.
 */
export function loadWflowProto(protoPath?: string): WflowProtoPackage {
  const resolved = resolveProtoPath(protoPath);
  const packageDefinition = protoLoader.loadSync(resolved, {
    keepCase: true,
    longs: String,
    enums: String,
    defaults: true,
    oneofs: true,
  });

  return grpc.loadPackageDefinition(packageDefinition) as unknown as WflowProtoPackage;
}

function createAuthInterceptor(apiKey: string): grpc.Interceptor {
  return (options, nextCall) => {
    return new grpc.InterceptingCall(nextCall(options), {
      start(metadata, listener, next) {
        if (metadata.get('authorization').length === 0) {
          metadata.set('authorization', `Bearer ${apiKey}`);
        }
        next(metadata, listener);
      },
    });
  };
}

/**
 * Cria os três clientes gRPC do wflow (`whatsapp`, `channels` e `webhooks`) sobre
 * `wflow_service.proto`, com TLS ativado por padrão (`grpc.wflow.vertiice.com:443`)
 * e metadata `authorization: Bearer <apiKey>` injetada automaticamente em toda chamada.
 */
export function createGrpcClient(options: CreateGrpcClientOptions): WflowGrpcClient {
  if (!options.apiKey || options.apiKey.trim().length === 0) {
    throw new WflowError('A API key do wflow é obrigatória para criar o cliente gRPC.');
  }

  const address = (options.address ?? DEFAULT_GRPC_ADDRESS).trim();
  if (!address) {
    throw new WflowError('O endereço gRPC não pode estar vazio.');
  }

  const proto = loadWflowProto(options.protoPath);
  const v1 = proto.wflow.v1;

  const credentials =
    options.credentials ??
    (options.insecure ? grpc.credentials.createInsecure() : grpc.credentials.createSsl());

  const authInterceptor = createAuthInterceptor(options.apiKey);
  const existingInterceptors = Array.isArray(options.channelOptions?.interceptors)
    ? (options.channelOptions.interceptors as grpc.Interceptor[])
    : [];

  const clientOptions: grpc.ClientOptions = {
    ...options.channelOptions,
    interceptors: [authInterceptor, ...existingInterceptors],
  };

  const whatsapp = new v1.WhatsAppService(
    address,
    credentials,
    clientOptions,
  ) as unknown as WhatsAppServiceClient;
  const channels = new v1.ChannelsService(
    address,
    credentials,
    clientOptions,
  ) as unknown as ChannelsServiceClient;
  const webhooks = new v1.WebhooksService(
    address,
    credentials,
    clientOptions,
  ) as unknown as WebhooksServiceClient;

  const maskedKey = maskApiKey(options.apiKey);

  const grpcClient: WflowGrpcClient & { [INSPECT_CUSTOM](): string } = {
    address,
    whatsapp,
    channels,
    webhooks,
    close() {
      whatsapp.close();
      channels.close();
      webhooks.close();
    },
    toString() {
      return `WflowGrpcClient(address="${address}", apiKey="${maskedKey}")`;
    },
    [INSPECT_CUSTOM]() {
      return this.toString();
    },
  };

  return grpcClient;
}
