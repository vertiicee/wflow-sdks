import type { HttpClient } from '../http.js';
import type { CampaignRequest, CampaignResponse, QueryParams, RequestOptions } from '../types.js';

/** Recurso de campanhas em massa (`/api/v1/campaigns`). */
export class CampaignsResource {
  readonly #http: HttpClient;

  constructor(http: HttpClient) {
    this.#http = http;
  }

  /**
   * Lista todas as campanhas do tenant com progresso e contadores.
   *
   * Escopo da API key: `campaigns:read`.
   */
  list(params?: QueryParams, options?: RequestOptions): Promise<CampaignResponse[]> {
    return this.#http.request<CampaignResponse[]>({
      method: 'GET',
      path: '/api/v1/campaigns',
      query: params,
      options,
    });
  }

  /**
   * Obtém os detalhes de uma campanha específica.
   *
   * Escopo da API key: `campaigns:read`.
   */
  get(id: number | string, options?: RequestOptions): Promise<CampaignResponse> {
    return this.#http.request<CampaignResponse>({
      method: 'GET',
      path: `/api/v1/campaigns/${encodeURIComponent(String(id))}`,
      options,
    });
  }

  /**
   * Cria e inicia (ou agenda) uma campanha em massa.
   *
   * Escopo da API key: `campaigns:write`.
   */
  create(req: CampaignRequest, options?: RequestOptions): Promise<CampaignResponse> {
    return this.#http.request<CampaignResponse>({
      method: 'POST',
      path: '/api/v1/campaigns',
      body: req,
      options,
    });
  }

  /**
   * Pausa o disparo de uma campanha em execução.
   *
   * Escopo da API key: `campaigns:write`.
   */
  pause(id: number | string, options?: RequestOptions): Promise<void> {
    return this.#http.request<void>({
      method: 'POST',
      path: `/api/v1/campaigns/${encodeURIComponent(String(id))}/pause`,
      options,
    });
  }

  /**
   * Retoma o envio de uma campanha pausada.
   *
   * Escopo da API key: `campaigns:write`.
   */
  resume(id: number | string, options?: RequestOptions): Promise<void> {
    return this.#http.request<void>({
      method: 'POST',
      path: `/api/v1/campaigns/${encodeURIComponent(String(id))}/resume`,
      options,
    });
  }

  /**
   * Cancela definitivamente uma campanha.
   *
   * Escopo da API key: `campaigns:write`.
   */
  cancel(id: number | string, options?: RequestOptions): Promise<void> {
    return this.#http.request<void>({
      method: 'POST',
      path: `/api/v1/campaigns/${encodeURIComponent(String(id))}/cancel`,
      options,
    });
  }
}
