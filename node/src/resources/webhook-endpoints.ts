import type { HttpClient } from '../http.js';
import type {
  CreateEndpointRequest,
  DeliveryView,
  EndpointSecret,
  EndpointView,
  ListWebhookDeliveriesParams,
  RequestOptions,
  TestEventResponse,
  UpdateEndpointRequest,
} from '../types.js';

/** Recurso de gerenciamento de endpoints de webhooks outbound (`/api/v1/webhooks`). */
export class WebhookEndpointsResource {
  readonly #http: HttpClient;

  constructor(http: HttpClient) {
    this.#http = http;
  }

  /**
   * Lista os endpoints de webhook outbound cadastrados no tenant.
   *
   * Escopo da API key: `events:read`.
   */
  list(options?: RequestOptions): Promise<EndpointView[]> {
    return this.#http.request<EndpointView[]>({
      method: 'GET',
      path: '/api/v1/webhooks/endpoints',
      options,
    });
  }

  /**
   * Cadastra um novo endpoint de webhook outbound e devolve o segredo de assinatura **uma única vez**.
   *
   * Escopo da API key: `events:write`.
   */
  create(req: CreateEndpointRequest, options?: RequestOptions): Promise<EndpointSecret> {
    return this.#http.request<EndpointSecret>({
      method: 'POST',
      path: '/api/v1/webhooks/endpoints',
      body: req,
      options,
    });
  }

  /**
   * Altera parcialmente URL, descrição, eventos ou status ativo de um endpoint.
   *
   * Escopo da API key: `events:write`.
   */
  update(
    id: string,
    req: UpdateEndpointRequest,
    options?: RequestOptions,
  ): Promise<EndpointView> {
    return this.#http.request<EndpointView>({
      method: 'PATCH',
      path: `/api/v1/webhooks/endpoints/${encodeURIComponent(id)}`,
      body: req,
      options,
    });
  }

  /**
   * Remove um endpoint de webhook outbound e seu histórico de entregas.
   *
   * Escopo da API key: `events:write`.
   */
  delete(id: string, options?: RequestOptions): Promise<void> {
    return this.#http.request<void>({
      method: 'DELETE',
      path: `/api/v1/webhooks/endpoints/${encodeURIComponent(id)}`,
      options,
    });
  }

  /**
   * Gera um novo segredo de assinatura para o endpoint (o segredo anterior deixa de valer imediatamente).
   *
   * Escopo da API key: `events:write`.
   */
  rotateSecret(id: string, options?: RequestOptions): Promise<EndpointSecret> {
    return this.#http.request<EndpointSecret>({
      method: 'POST',
      path: `/api/v1/webhooks/endpoints/${encodeURIComponent(id)}/rotate-secret`,
      options,
    });
  }

  /**
   * Enfileira um evento sintético `webhook.test` para validar a recepção e assinatura do endpoint.
   *
   * Escopo da API key: `events:write`.
   */
  test(id: string, options?: RequestOptions): Promise<TestEventResponse> {
    return this.#http.request<TestEventResponse>({
      method: 'POST',
      path: `/api/v1/webhooks/endpoints/${encodeURIComponent(id)}/test`,
      options,
    });
  }

  /**
   * Lista as entregas mais recentes de um endpoint, com filtro opcional por status (ex.: `DEAD`).
   *
   * Escopo da API key: `events:read`.
   */
  deliveries(
    id: string,
    params?: ListWebhookDeliveriesParams,
    options?: RequestOptions,
  ): Promise<DeliveryView[]> {
    return this.#http.request<DeliveryView[]>({
      method: 'GET',
      path: `/api/v1/webhooks/endpoints/${encodeURIComponent(id)}/deliveries`,
      query: params,
      options,
    });
  }

  /**
   * Reenvia manualmente uma entrega com falha (`DEAD` ou `FAILED`).
   *
   * Escopo da API key: `events:write`.
   */
  redeliver(deliveryId: string, options?: RequestOptions): Promise<DeliveryView> {
    return this.#http.request<DeliveryView>({
      method: 'POST',
      path: `/api/v1/webhooks/deliveries/${encodeURIComponent(deliveryId)}/redeliver`,
      options,
    });
  }
}
