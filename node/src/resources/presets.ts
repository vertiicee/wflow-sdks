import type { HttpClient } from '../http.js';
import type {
  ListPresetsParams,
  MessagePresetPageResponse,
  MessagePresetRequest,
  MessagePresetResponse,
  RequestOptions,
} from '../types.js';

/** Recurso de presets reutilizáveis de mensagem (`/api/v1/message-presets`). */
export class PresetsResource {
  readonly #http: HttpClient;

  constructor(http: HttpClient) {
    this.#http = http;
  }

  /**
   * Lista presets de mensagem paginados com filtros opcionais (`q`, `kind`, `tag`, `page`, `size`).
   *
   * Escopo da API key: `messages:read`.
   */
  list(
    params?: ListPresetsParams,
    options?: RequestOptions,
  ): Promise<MessagePresetPageResponse> {
    return this.#http.request<MessagePresetPageResponse>({
      method: 'GET',
      path: '/api/v1/message-presets',
      query: params,
      options,
    });
  }

  /**
   * Obtém um preset de mensagem pelo seu UUID.
   *
   * Escopo da API key: `messages:read`.
   */
  get(id: string, options?: RequestOptions): Promise<MessagePresetResponse> {
    return this.#http.request<MessagePresetResponse>({
      method: 'GET',
      path: `/api/v1/message-presets/${encodeURIComponent(id)}`,
      options,
    });
  }

  /**
   * Cria um novo preset de mensagem.
   *
   * Escopo da API key: `messages:write`.
   */
  create(req: MessagePresetRequest, options?: RequestOptions): Promise<MessagePresetResponse> {
    return this.#http.request<MessagePresetResponse>({
      method: 'POST',
      path: '/api/v1/message-presets',
      body: req,
      options,
    });
  }

  /**
   * Atualiza um preset de mensagem existente.
   *
   * Escopo da API key: `messages:write`.
   */
  update(
    id: string,
    req: MessagePresetRequest,
    options?: RequestOptions,
  ): Promise<MessagePresetResponse> {
    return this.#http.request<MessagePresetResponse>({
      method: 'PUT',
      path: `/api/v1/message-presets/${encodeURIComponent(id)}`,
      body: req,
      options,
    });
  }

  /**
   * Remove um preset de mensagem pelo seu UUID.
   *
   * Escopo da API key: `messages:write`.
   */
  delete(id: string, options?: RequestOptions): Promise<void> {
    return this.#http.request<void>({
      method: 'DELETE',
      path: `/api/v1/message-presets/${encodeURIComponent(id)}`,
      options,
    });
  }

  /**
   * Duplica um preset de mensagem existente.
   *
   * Escopo da API key: `messages:write`.
   */
  duplicate(id: string, options?: RequestOptions): Promise<MessagePresetResponse> {
    return this.#http.request<MessagePresetResponse>({
      method: 'POST',
      path: `/api/v1/message-presets/${encodeURIComponent(id)}/duplicate`,
      options,
    });
  }
}
