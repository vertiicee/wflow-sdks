import type { HttpClient } from '../http.js';
import type {
  MessageLog,
  MessageLogsParams,
  RequestOptions,
  SendFriendlyMessageRequest,
  SendFriendlyMessageResponse,
} from '../types.js';

/** Recurso de envio e histórico de mensagens WhatsApp (`/api/v1/messages`). */
export class MessagesResource {
  readonly #http: HttpClient;

  constructor(http: HttpClient) {
    this.#http = http;
  }

  /**
   * Envia uma mensagem imediatamente (texto, mídia, anexos, botões, lista ou template).
   *
   * Passe `options.idempotencyKey` para habilitar reenvio automático seguro em erros transitórios
   * (enviado no cabeçalho `Idempotency-Key`).
   *
   * Escopo da API key: `messages:write`.
   */
  send(
    req: SendFriendlyMessageRequest,
    options?: RequestOptions,
  ): Promise<SendFriendlyMessageResponse> {
    return this.#http.request<SendFriendlyMessageResponse>({
      method: 'POST',
      path: '/api/v1/messages/send',
      body: req,
      options,
    });
  }

  /**
   * Lista o histórico de mensagens enviadas, com filtros opcionais de paginação, campanha ou telefone.
   *
   * Escopo da API key: `messages:read`.
   */
  logs(params?: MessageLogsParams, options?: RequestOptions): Promise<MessageLog[]> {
    return this.#http.request<MessageLog[]>({
      method: 'GET',
      path: '/api/v1/messages/logs',
      query: params,
      options,
    });
  }
}
