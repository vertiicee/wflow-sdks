import type { HttpClient } from '../http.js';
import type {
  QueryParams,
  RequestOptions,
  Workflow,
  WorkflowCatalogResponse,
  WorkflowExecution,
  WorkflowRecipeResponse,
  WorkflowRequest,
  WorkflowTestRequest,
  WorkflowTestResponse,
  WorkflowValidationResponse,
} from '../types.js';

/** Recurso de fluxos e orquestração (`/api/v1/orchestrator`). */
export class WorkflowsResource {
  readonly #http: HttpClient;

  constructor(http: HttpClient) {
    this.#http = http;
  }

  /**
   * Lista todos os fluxos de automação do tenant.
   *
   * Escopo da API key: `orchestrator:read`.
   */
  list(options?: RequestOptions): Promise<Workflow[]> {
    return this.#http.request<Workflow[]>({
      method: 'GET',
      path: '/api/v1/orchestrator/workflows',
      options,
    });
  }

  /**
   * Cria ou salva um fluxo de automação.
   *
   * Escopo da API key: `orchestrator:write`.
   */
  create(req: WorkflowRequest, options?: RequestOptions): Promise<Workflow> {
    return this.#http.request<Workflow>({
      method: 'POST',
      path: '/api/v1/orchestrator/workflows',
      body: req,
      options,
    });
  }

  /**
   * Valida a definição de um fluxo sem persistir.
   *
   * Escopo da API key: `orchestrator:read` ou `orchestrator:write`.
   */
  validate(
    req: WorkflowRequest,
    options?: RequestOptions,
  ): Promise<WorkflowValidationResponse> {
    return this.#http.request<WorkflowValidationResponse>({
      method: 'POST',
      path: '/api/v1/orchestrator/workflows/validate',
      body: req,
      options,
    });
  }

  /**
   * Executa um teste a seco (simulação) de um fluxo com um payload de entrada.
   *
   * Escopo da API key: `orchestrator:write`.
   */
  test(req: WorkflowTestRequest, options?: RequestOptions): Promise<WorkflowTestResponse> {
    return this.#http.request<WorkflowTestResponse>({
      method: 'POST',
      path: '/api/v1/orchestrator/workflows/test',
      body: req,
      options,
    });
  }

  /**
   * Alterna o estado ativo/inativo de um fluxo.
   *
   * Escopo da API key: `orchestrator:write`.
   */
  toggle(id: number | string, options?: RequestOptions): Promise<Workflow> {
    return this.#http.request<Workflow>({
      method: 'POST',
      path: `/api/v1/orchestrator/workflows/${encodeURIComponent(String(id))}/toggle`,
      options,
    });
  }

  /**
   * Remove um fluxo de automação pelo seu identificador numérico.
   *
   * Escopo da API key: `orchestrator:write`.
   */
  delete(id: number | string, options?: RequestOptions): Promise<void> {
    return this.#http.request<void>({
      method: 'DELETE',
      path: `/api/v1/orchestrator/workflows/${encodeURIComponent(String(id))}`,
      options,
    });
  }

  /**
   * Lista o histórico de execuções de fluxos do tenant.
   *
   * Escopo da API key: `orchestrator:read`.
   */
  executions(params?: QueryParams, options?: RequestOptions): Promise<WorkflowExecution[]> {
    return this.#http.request<WorkflowExecution[]>({
      method: 'GET',
      path: '/api/v1/orchestrator/executions',
      query: params,
      options,
    });
  }

  /**
   * Retorna o catálogo de gatilhos, blocos e limites do orquestrador.
   *
   * Escopo da API key: `orchestrator:read`.
   */
  catalog(options?: RequestOptions): Promise<WorkflowCatalogResponse> {
    return this.#http.request<WorkflowCatalogResponse>({
      method: 'GET',
      path: '/api/v1/orchestrator/catalog',
      options,
    });
  }

  /**
   * Retorna modelos prontos (receitas) de fluxos para o construtor visual.
   *
   * Escopo da API key: `orchestrator:read`.
   */
  recipes(options?: RequestOptions): Promise<WorkflowRecipeResponse[]> {
    return this.#http.request<WorkflowRecipeResponse[]>({
      method: 'GET',
      path: '/api/v1/orchestrator/recipes',
      options,
    });
  }
}
