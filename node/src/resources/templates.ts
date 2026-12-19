import type { HttpClient } from '../http.js';
import type {
  ListTemplatesParams,
  MessageTemplateResponse,
  RequestOptions,
  SyncTemplatesRequest,
  SyncTemplatesResponse,
  TemplateDraft,
} from '../types.js';

/** Recurso de templates oficiais da Meta (`/api/v1/templates`). */
export class TemplatesResource {
  readonly #http: HttpClient;

  constructor(http: HttpClient) {
    this.#http = http;
  }

  /**
   * Lista templates com filtros opcionais de integração, status, categoria, idioma e busca textual.
   *
   * Escopo da API key: `templates:read` ou `channels:read`.
   */
  list(
    params?: ListTemplatesParams,
    options?: RequestOptions,
  ): Promise<MessageTemplateResponse[]> {
    return this.#http.request<MessageTemplateResponse[]>({
      method: 'GET',
      path: '/api/v1/templates',
      query: params,
      options,
    });
  }

  /**
   * Obtém os detalhes de um template específico pelo seu UUID.
   *
   * Escopo da API key: `templates:read` ou `channels:read`.
   */
  get(id: string, options?: RequestOptions): Promise<MessageTemplateResponse> {
    return this.#http.request<MessageTemplateResponse>({
      method: 'GET',
      path: `/api/v1/templates/${encodeURIComponent(id)}`,
      options,
    });
  }

  /**
   * Cria um novo template oficial na Meta.
   *
   * Escopo da API key: `channels:write`.
   */
  create(req: TemplateDraft, options?: RequestOptions): Promise<MessageTemplateResponse> {
    return this.#http.request<MessageTemplateResponse>({
      method: 'POST',
      path: '/api/v1/templates',
      body: req,
      options,
    });
  }

  /**
   * Atualiza um template existente na Meta.
   *
   * Escopo da API key: `channels:write`.
   */
  update(
    id: string,
    req: TemplateDraft,
    options?: RequestOptions,
  ): Promise<MessageTemplateResponse> {
    return this.#http.request<MessageTemplateResponse>({
      method: 'PUT',
      path: `/api/v1/templates/${encodeURIComponent(id)}`,
      body: req,
      options,
    });
  }

  /**
   * Remove um template pelo seu UUID.
   *
   * Escopo da API key: `channels:write`.
   */
  delete(id: string, options?: RequestOptions): Promise<void> {
    return this.#http.request<void>({
      method: 'DELETE',
      path: `/api/v1/templates/${encodeURIComponent(id)}`,
      options,
    });
  }

  /**
   * Enfileira a sincronização de templates com a Meta Graph API.
   * Se `req.integrationId` for omitido, sincroniza todas as integrações ativas do tenant.
   *
   * Escopo da API key: `channels:write`.
   */
  sync(req?: SyncTemplatesRequest, options?: RequestOptions): Promise<SyncTemplatesResponse> {
    return this.#http.request<SyncTemplatesResponse>({
      method: 'POST',
      path: '/api/v1/templates/sync',
      body: req ?? {},
      query: req?.integrationId ? { integrationId: req.integrationId } : undefined,
      options,
    });
  }
}
