import { HttpClient } from './http.js';
import { CampaignsResource } from './resources/campaigns.js';
import { ChannelsResource } from './resources/channels.js';
import { ContactsResource } from './resources/contacts.js';
import { ConversationsResource } from './resources/conversations.js';
import { MediaResource } from './resources/media.js';
import { MessagesResource } from './resources/messages.js';
import { PresetsResource } from './resources/presets.js';
import { SchedulesResource } from './resources/schedules.js';
import { TemplatesResource } from './resources/templates.js';
import { WebhookEndpointsResource } from './resources/webhook-endpoints.js';
import { WorkflowsResource } from './resources/workflows.js';
import type { HttpMethod, QueryParams, RequestOptions, WflowOptions } from './types.js';

const INSPECT_CUSTOM = Symbol.for('nodejs.util.inspect.custom');

/**
 * Cliente principal do SDK oficial do wflow para Node.js e TypeScript.
 *
 * Pode ser instanciado passando um objeto de opções ou `(apiKey, options?)`:
 * ```ts
 * const client = new Wflow({ apiKey: process.env.WFLOW_API_KEY! });
 * // ou:
 * const client = new Wflow(process.env.WFLOW_API_KEY!, { timeout: 15_000 });
 * ```
 */
export class Wflow {
  readonly #http: HttpClient;

  /** Envio e histórico de mensagens WhatsApp. */
  readonly messages: MessagesResource;
  /** Conversas agrupadas por contato e histórico por telefone. */
  readonly conversations: ConversationsResource;
  /** Agendamentos de envio futuro. */
  readonly schedules: SchedulesResource;
  /** Biblioteca e upload completo de mídia em 3 etapas. */
  readonly media: MediaResource;
  /** Contatos, tags, importação e exportação CSV. */
  readonly contacts: ContactsResource;
  /** Campanhas em massa (criação, pausa, retomada e cancelamento). */
  readonly campaigns: CampaignsResource;
  /** Templates oficiais da Meta e sincronização. */
  readonly templates: TemplatesResource;
  /** Presets reutilizáveis de mensagem (`/api/v1/message-presets`). */
  readonly presets: PresetsResource;
  /** Status, integrações e números conectados à Meta Cloud API. */
  readonly channels: ChannelsResource;
  /** Cadastro, rotação de segredo, teste e entregas de webhooks outbound. */
  readonly webhookEndpoints: WebhookEndpointsResource;
  /** Fluxos, validação, teste a seco, execuções, catálogo e receitas do orquestrador. */
  readonly workflows: WorkflowsResource;

  constructor(options: WflowOptions);
  constructor(apiKey: string, options?: Omit<WflowOptions, 'apiKey'>);
  constructor(
    apiKeyOrOptions: string | WflowOptions,
    maybeOptions?: Omit<WflowOptions, 'apiKey'>,
  ) {
    const resolvedOptions: WflowOptions =
      typeof apiKeyOrOptions === 'string'
        ? { ...maybeOptions, apiKey: apiKeyOrOptions }
        : apiKeyOrOptions;

    this.#http = new HttpClient(resolvedOptions);

    this.messages = new MessagesResource(this.#http);
    this.conversations = new ConversationsResource(this.#http);
    this.schedules = new SchedulesResource(this.#http);
    this.media = new MediaResource(this.#http);
    this.contacts = new ContactsResource(this.#http);
    this.campaigns = new CampaignsResource(this.#http);
    this.templates = new TemplatesResource(this.#http);
    this.presets = new PresetsResource(this.#http);
    this.channels = new ChannelsResource(this.#http);
    this.webhookEndpoints = new WebhookEndpointsResource(this.#http);
    this.workflows = new WorkflowsResource(this.#http);
  }

  /** URL base configurada neste cliente. */
  get baseUrl(): string {
    return this.#http.baseUrl;
  }

  /**
   * Executa uma chamada HTTP genérica para qualquer rota pública do contrato
   * (como `signup-sessions`, `channels/meta/manual`, `orchestrator/endpoints` ou `webhooks/events`),
   * aplicando autenticação, tratamento de erros RFC 9457, timeout e retries automáticos.
   */
  request<T = unknown>(
    method: HttpMethod,
    path: string,
    body?: unknown,
    query?: QueryParams,
    options?: RequestOptions,
  ): Promise<T> {
    return this.#http.request<T>({
      method,
      path,
      body,
      query,
      options,
    });
  }

  /** Representação textual segura com a API key mascarada (`wf_…abcd`). */
  toString(): string {
    return `Wflow(baseUrl="${this.#http.baseUrl}", apiKey="${this.#http.maskedApiKey}")`;
  }

  /** Representação segura para `util.inspect` / `console.log` sem expor a API key. */
  [INSPECT_CUSTOM](): string {
    return this.toString();
  }
}
