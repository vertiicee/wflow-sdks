import type { components, operations, paths } from './generated/openapi.js';

export type { components, operations, paths };

/** Métodos HTTP aceitos pelo cliente genérico `client.request(...)`. */
export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

/** Valor aceito em parâmetros de consulta (query string). */
export type QueryValue = string | number | boolean | undefined | null;

/** Mapa de parâmetros de consulta (query string). */
export type QueryParams = Record<string, QueryValue>;

/** Opções de inicialização do cliente {@link Wflow}. */
export interface WflowOptions {
  /** API key do tenant no formato `wf_…`. */
  apiKey: string;
  /** URL base da API do wflow (padrão: `https://wflow.vertiice.com`). */
  baseUrl?: string;
  /** Timeout por tentativa em milissegundos (padrão: `30000`). */
  timeout?: number;
  /** Número máximo de novas tentativas em falhas transitórias (padrão: `2`). */
  maxRetries?: number;
  /** Atraso base em milissegundos para backoff exponencial (padrão: `500`). */
  retryBaseDelayMs?: number;
  /** Implementação customizada de `fetch` (opcional; padrão: `globalThis.fetch`). */
  fetch?: typeof globalThis.fetch;
}

/** Opções por requisição HTTP. */
export interface RequestOptions {
  /**
   * Chave de idempotência enviada no cabeçalho `Idempotency-Key`.
   * Em requisições `POST`, habilita novas tentativas automáticas em erros transitórios.
   */
  idempotencyKey?: string;
  /** Timeout específico para esta chamada em milissegundos. */
  timeout?: number;
  /** `AbortSignal` para cancelar a requisição manualmente. */
  signal?: AbortSignal;
  /** Cabeçalhos adicionais opcionais. */
  headers?: Record<string, string>;
}

/** Entrada aceita por `media.upload` (bytes em memória, Blob ou caminho de arquivo local). */
export type MediaInput = Uint8Array | Buffer | ArrayBuffer | Blob | string;

/** Entrada aceita por `contacts.importCsv` (bytes CSV em memória ou caminho de arquivo local). */
export type CsvInput = Uint8Array | Buffer | ArrayBuffer | string;

// ---------------------------------------------------------------------------
// Tipos derivados diretamente do contrato OpenAPI (`src/generated/openapi.ts`)
// ---------------------------------------------------------------------------

export type ProblemDetail = components['schemas']['ProblemDetail'];

// Mensagens & Conversas
export type SendFriendlyMessageRequest = components['schemas']['SendFriendlyMessageRequest'];
export type SendFriendlyMessageResponse = components['schemas']['SendFriendlyMessageResponse'];
export type SendItem = components['schemas']['SendItem'];
export type FriendlyMedia = components['schemas']['FriendlyMedia'];
export type FriendlyAttachment = components['schemas']['FriendlyAttachment'];
export type FriendlyButton = components['schemas']['FriendlyButton'];
export type FriendlyListMenu = components['schemas']['FriendlyListMenu'];
export type FriendlyTemplate = components['schemas']['FriendlyTemplate'];
export type ButtonParam = components['schemas']['ButtonParam'];
export type Section = components['schemas']['Section'];
export type Row = components['schemas']['Row'];
export type MessageLog = components['schemas']['MessageLog'];
export type MessageLogsParams = NonNullable<operations['getLogs']['parameters']['query']>;

export type ConversationPage = components['schemas']['ConversationPage'];
export type ConversationSummary = components['schemas']['ConversationSummary'];
export type ConversationView = components['schemas']['ConversationView'];
export type ConversationMessage = components['schemas']['ConversationMessage'];
export type MessagePage = components['schemas']['MessagePage'];
export type ListConversationsParams = NonNullable<operations['list_6']['parameters']['query']>;
export type ConversationMessagesParams = NonNullable<operations['messages']['parameters']['query']>;

// Agendamentos
export type ScheduleRequest = components['schemas']['ScheduleRequest'];
export type ScheduleResponse = components['schemas']['ScheduleResponse'];

// Mídia
export type MediaPolicyItem = components['schemas']['MediaPolicyItem'];
export type CreateMediaUploadRequest = components['schemas']['CreateMediaUploadRequest'];
export type CreateMediaUploadResponse = components['schemas']['CreateMediaUploadResponse'];
export type MediaAssetResponse = components['schemas']['MediaAssetResponse'];
export type PageMediaAssetResponse = components['schemas']['PageMediaAssetResponse'];
export type ListMediaParams = NonNullable<operations['list_5']['parameters']['query']>;

// Contatos
export type ContactDto = components['schemas']['ContactDto'];
export type PageContactDto = components['schemas']['PageContactDto'];
export type ContactImportResult = components['schemas']['ContactImportResult'];
export type ListContactsParams = NonNullable<operations['list_2']['parameters']['query']>;

// Campanhas
export type CampaignRequest = components['schemas']['CampaignRequest'];
export type CampaignResponse = components['schemas']['CampaignResponse'];

// Templates
export type TemplateDraft = components['schemas']['TemplateDraft'];
export type HeaderDraft = components['schemas']['HeaderDraft'];
export type BodyDraft = components['schemas']['BodyDraft'];
export type FooterDraft = components['schemas']['FooterDraft'];
export type ButtonDraft = components['schemas']['ButtonDraft'];
export type MessageTemplateResponse = components['schemas']['MessageTemplateResponse'];
export type SyncTemplatesRequest = components['schemas']['SyncTemplatesRequest'];
export type SyncTemplatesResponse = components['schemas']['SyncTemplatesResponse'];
export type EnqueuedSyncJob = components['schemas']['EnqueuedSyncJob'];
export type ListTemplatesParams = NonNullable<operations['getTemplates']['parameters']['query']>;

// Presets de mensagem
export type MessagePresetRequest = components['schemas']['MessagePresetRequest'];
export type MessagePresetResponse = components['schemas']['MessagePresetResponse'];
export type MessagePresetPayload = components['schemas']['MessagePresetPayload'];
export type MessagePresetPageResponse = components['schemas']['MessagePresetPageResponse'];
export type ListPresetsParams = NonNullable<operations['list_1']['parameters']['query']>;

// Canais Meta
export type ChannelStatusResponse = components['schemas']['ChannelStatusResponse'];
export type MetaIntegrationResponse = components['schemas']['MetaIntegrationResponse'];
export type PhoneNumberResponse = components['schemas']['PhoneNumberResponse'];
export type ManualMetaChannelRequest = components['schemas']['ManualMetaChannelRequest'];
export type ManualMetaChannelResponse = components['schemas']['ManualMetaChannelResponse'];
export type EmbeddedSignupSessionResponse = components['schemas']['EmbeddedSignupSessionResponse'];
export type CompleteEmbeddedSignupRequest = components['schemas']['CompleteEmbeddedSignupRequest'];
export type CompleteEmbeddedSignupResponse = components['schemas']['CompleteEmbeddedSignupResponse'];
export type SignupSessionEventRequest = components['schemas']['SignupSessionEventRequest'];
export type SignupSessionEventResponse = components['schemas']['SignupSessionEventResponse'];
export type ListPhoneNumbersParams = NonNullable<operations['listPhoneNumbers']['parameters']['query']>;

// Webhooks outbound
export type CreateEndpointRequest = components['schemas']['CreateEndpointRequest'];
export type UpdateEndpointRequest = components['schemas']['UpdateEndpointRequest'];
export type EndpointView = components['schemas']['EndpointView'];
export type EndpointSecret = components['schemas']['EndpointSecret'];
export type DeliveryView = components['schemas']['DeliveryView'];
export type TestEventResponse = components['schemas']['TestEventResponse'];
export type WebhookEventView = components['schemas']['WebhookEventView'];
export type ListWebhookDeliveriesParams = NonNullable<operations['deliveries']['parameters']['query']>;

// Fluxos / Orquestrador
export type Workflow = components['schemas']['Workflow'];
export type WorkflowRequest = components['schemas']['WorkflowRequest'];
export type WorkflowValidationResponse = components['schemas']['WorkflowValidationResponse'];
export type WorkflowTestRequest = components['schemas']['WorkflowTestRequest'];
export type WorkflowTestResponse = components['schemas']['WorkflowTestResponse'];
export type WorkflowStepError = components['schemas']['WorkflowStepError'];
export type WorkflowTraceEntry = components['schemas']['WorkflowTraceEntry'];
export type WorkflowExecution = components['schemas']['WorkflowExecution'];
export type WorkflowCatalogResponse = components['schemas']['WorkflowCatalogResponse'];
export type WorkflowRecipeResponse = components['schemas']['WorkflowRecipeResponse'];
export type HookEndpointRequest = components['schemas']['HookEndpointRequest'];
export type HookEndpointResponse = components['schemas']['HookEndpointResponse'];
