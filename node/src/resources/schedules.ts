import type { HttpClient } from '../http.js';
import type { QueryParams, RequestOptions, ScheduleRequest, ScheduleResponse } from '../types.js';

/** Recurso de agendamento de mensagens (`/api/v1/schedules`). */
export class SchedulesResource {
  readonly #http: HttpClient;

  constructor(http: HttpClient) {
    this.#http = http;
  }

  /**
   * Lista os agendamentos de mensagens do tenant.
   *
   * Escopo da API key: `messages:read`.
   */
  list(params?: QueryParams, options?: RequestOptions): Promise<ScheduleResponse[]> {
    return this.#http.request<ScheduleResponse[]>({
      method: 'GET',
      path: '/api/v1/schedules',
      query: params,
      options,
    });
  }

  /**
   * Cria um agendamento para envio futuro de uma mensagem.
   *
   * Escopo da API key: `messages:write`.
   */
  create(req: ScheduleRequest, options?: RequestOptions): Promise<ScheduleResponse> {
    return this.#http.request<ScheduleResponse>({
      method: 'POST',
      path: '/api/v1/schedules',
      body: req,
      options,
    });
  }

  /**
   * Cancela um agendamento pendente pelo seu identificador.
   *
   * Escopo da API key: `messages:write`.
   */
  delete(id: number | string, options?: RequestOptions): Promise<void> {
    return this.#http.request<void>({
      method: 'DELETE',
      path: `/api/v1/schedules/${encodeURIComponent(String(id))}`,
      options,
    });
  }
}
