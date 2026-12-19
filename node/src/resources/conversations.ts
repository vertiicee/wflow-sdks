import type { HttpClient } from '../http.js';
import type {
  ConversationMessagesParams,
  ConversationPage,
  ListConversationsParams,
  MessagePage,
  RequestOptions,
} from '../types.js';

/** Recurso de caixa de entrada e histórico por conversa (`/api/v1/conversations`). */
export class ConversationsResource {
  readonly #http: HttpClient;

  constructor(http: HttpClient) {
    this.#http = http;
  }

  /**
   * Lista conversas agrupadas por contato, ordenadas pela mensagem mais recente.
   *
   * Escopo da API key: `messages:read`.
   */
  list(params?: ListConversationsParams, options?: RequestOptions): Promise<ConversationPage> {
    return this.#http.request<ConversationPage>({
      method: 'GET',
      path: '/api/v1/conversations',
      query: params,
      options,
    });
  }

  /**
   * Lista as mensagens de uma conversa específica identificada pelo telefone do contato.
   *
   * Escopo da API key: `messages:read`.
   */
  messages(
    phone: string,
    params?: ConversationMessagesParams,
    options?: RequestOptions,
  ): Promise<MessagePage> {
    return this.#http.request<MessagePage>({
      method: 'GET',
      path: `/api/v1/conversations/${encodeURIComponent(phone)}/messages`,
      query: params,
      options,
    });
  }
}
