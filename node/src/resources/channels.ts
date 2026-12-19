import type { HttpClient } from '../http.js';
import type {
  ChannelStatusResponse,
  ListPhoneNumbersParams,
  MetaIntegrationResponse,
  PhoneNumberResponse,
  RequestOptions,
} from '../types.js';

/** Recurso de canais e números conectados à Meta Cloud API (`/api/v1/channels/meta`). */
export class ChannelsResource {
  readonly #http: HttpClient;

  constructor(http: HttpClient) {
    this.#http = http;
  }

  /**
   * Retorna o resumo de conectividade dos canais Meta do tenant (se pode enviar agora e integrações que exigem reconexão).
   *
   * Escopo da API key: `channels:read`.
   */
  status(options?: RequestOptions): Promise<ChannelStatusResponse> {
    return this.#http.request<ChannelStatusResponse>({
      method: 'GET',
      path: '/api/v1/channels/meta/status',
      options,
    });
  }

  /**
   * Lista todas as integrações Meta (WABAs) do tenant.
   *
   * Escopo da API key: `channels:read`.
   */
  integrations(options?: RequestOptions): Promise<MetaIntegrationResponse[]> {
    return this.#http.request<MetaIntegrationResponse[]>({
      method: 'GET',
      path: '/api/v1/channels/meta/integrations',
      options,
    });
  }

  /**
   * Lista os números de WhatsApp conectados, com filtro opcional por `integrationId`.
   *
   * Escopo da API key: `channels:read` ou `accounts:read`.
   */
  phoneNumbers(
    params?: ListPhoneNumbersParams,
    options?: RequestOptions,
  ): Promise<PhoneNumberResponse[]> {
    return this.#http.request<PhoneNumberResponse[]>({
      method: 'GET',
      path: '/api/v1/channels/meta/phone-numbers',
      query: params,
      options,
    });
  }
}
