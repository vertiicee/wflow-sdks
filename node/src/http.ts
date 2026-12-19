import {
  WflowError,
  WflowNetworkError,
  createApiError,
  parseRetryAfterMs,
} from './errors.js';
import type { HttpMethod, QueryParams, RequestOptions, WflowOptions } from './types.js';
import {
  DEFAULT_BASE_URL,
  DEFAULT_MAX_RETRIES,
  DEFAULT_RETRY_BASE_DELAY_MS,
  DEFAULT_TIMEOUT_MS,
  buildUserAgent,
} from './version.js';

const RETRYABLE_STATUS_CODES = new Set([429, 502, 503, 504]);
const IDEMPOTENT_METHODS = new Set<HttpMethod>(['GET', 'DELETE', 'PUT']);

/** Mascara uma API key para exibição segura em logs e `toString()` (ex.: `wf_…abcd`). */
export function maskApiKey(apiKey: string): string {
  const trimmed = apiKey.trim();
  if (trimmed.length <= 4) {
    return '***';
  }
  const suffix = trimmed.slice(-4);
  if (trimmed.startsWith('wf_')) {
    return `wf_…${suffix}`;
  }
  return `…${suffix}`;
}

export interface InternalRequestArgs {
  method: HttpMethod;
  path: string;
  body?: unknown;
  query?: QueryParams;
  options?: RequestOptions;
  responseType?: 'json' | 'buffer';
}

/**
 * Cliente HTTP interno baseado em `fetch` nativo do Node.js (>= 18).
 * Gerencia autenticação, cabeçalhos padrão, timeouts, retries com backoff + jitter
 * e conversão de erros RFC 9457 Problem Details.
 */
export class HttpClient {
  readonly #apiKey: string;
  readonly baseUrl: string;
  readonly timeout: number;
  readonly maxRetries: number;
  readonly retryBaseDelayMs: number;
  readonly #fetchFn: typeof globalThis.fetch;
  readonly #userAgent: string;

  constructor(options: WflowOptions) {
    if (!options.apiKey || options.apiKey.trim().length === 0) {
      throw new WflowError('A API key do wflow é obrigatória.');
    }

    const fetchFn = options.fetch ?? globalThis.fetch;
    if (typeof fetchFn !== 'function') {
      throw new WflowError(
        'API fetch nativa não encontrada. Utilize Node.js 18 ou superior ou informe uma função fetch customizada.',
      );
    }

    const baseUrl = (options.baseUrl ?? DEFAULT_BASE_URL).trim().replace(/\/+$/, '');
    if (!baseUrl) {
      throw new WflowError('A URL base (baseUrl) não pode estar vazia.');
    }

    const timeout = options.timeout ?? DEFAULT_TIMEOUT_MS;
    if (!Number.isFinite(timeout) || timeout <= 0) {
      throw new WflowError('O timeout deve ser um número positivo em milissegundos.');
    }

    const maxRetries = options.maxRetries ?? DEFAULT_MAX_RETRIES;
    if (!Number.isInteger(maxRetries) || maxRetries < 0) {
      throw new WflowError('maxRetries deve ser um número inteiro maior ou igual a zero.');
    }

    const retryBaseDelayMs = options.retryBaseDelayMs ?? DEFAULT_RETRY_BASE_DELAY_MS;
    if (!Number.isFinite(retryBaseDelayMs) || retryBaseDelayMs < 0) {
      throw new WflowError('retryBaseDelayMs deve ser um número maior ou igual a zero.');
    }

    this.#apiKey = options.apiKey;
    this.baseUrl = baseUrl;
    this.timeout = timeout;
    this.maxRetries = maxRetries;
    this.retryBaseDelayMs = retryBaseDelayMs;
    this.#fetchFn = fetchFn;
    this.#userAgent = buildUserAgent();
  }

  get maskedApiKey(): string {
    return maskApiKey(this.#apiKey);
  }

  async request<T>(args: InternalRequestArgs): Promise<T> {
    const method = args.method.toUpperCase() as HttpMethod;
    const url = this.#buildUrl(args.path, args.query);
    const idempotencyKey = args.options?.idempotencyKey;
    const canRetry =
      IDEMPOTENT_METHODS.has(method) || (method === 'POST' && Boolean(idempotencyKey));

    const headers = new Headers();
    headers.set('Authorization', `Bearer ${this.#apiKey}`);
    headers.set(
      'Accept',
      args.responseType === 'buffer' ? 'text/csv, application/octet-stream, */*' : 'application/json',
    );
    headers.set('User-Agent', this.#userAgent);

    if (idempotencyKey) {
      headers.set('Idempotency-Key', idempotencyKey);
    }

    if (args.options?.headers) {
      for (const [key, value] of Object.entries(args.options.headers)) {
        headers.set(key, value);
      }
    }

    let requestBody: BodyInit | undefined;
    if (args.body !== undefined) {
      if (args.body instanceof FormData) {
        requestBody = args.body;
        // Não definir Content-Type manualmente para FormData (fetch gera o boundary).
        headers.delete('Content-Type');
      } else if (args.body instanceof Uint8Array || typeof args.body === 'string') {
        requestBody = args.body;
      } else {
        requestBody = JSON.stringify(args.body);
        if (!headers.has('Content-Type')) {
          headers.set('Content-Type', 'application/json');
        }
      }
    }

    const timeoutMs = args.options?.timeout ?? this.timeout;
    const response = await this.#fetchWithRetry(
      url,
      {
        method,
        headers,
        body: requestBody,
      },
      {
        canRetry,
        timeoutMs,
        callerSignal: args.options?.signal,
      },
    );

    if (args.responseType === 'buffer') {
      const arrayBuffer = await response.arrayBuffer();
      return Buffer.from(arrayBuffer) as T;
    }

    if (response.status === 204) {
      return undefined as T;
    }

    const rawText = await response.text();
    if (rawText.trim().length === 0) {
      return undefined as T;
    }

    try {
      return JSON.parse(rawText) as T;
    } catch (error) {
      throw new WflowError(
        `Resposta JSON inválida recebida da API do wflow (HTTP ${response.status}).`,
        { cause: error },
      );
    }
  }

  /**
   * Executa o `PUT` direto para a URL pré-assinada de armazenamento (S3/R2/MinIO).
   * Envia exatamente os `uploadHeaders` recebidos e `Content-Length` real, sem `Authorization`.
   */
  async uploadToPresignedUrl(
    uploadUrl: string,
    bytes: Uint8Array,
    uploadHeaders: Record<string, string> | undefined,
    options?: RequestOptions,
  ): Promise<void> {
    const headers = new Headers();
    if (uploadHeaders) {
      for (const [key, value] of Object.entries(uploadHeaders)) {
        if (key.toLowerCase() === 'authorization') {
          continue;
        }
        headers.set(key, value);
      }
    }
    headers.set('Content-Length', String(bytes.byteLength));
    // Garante explicitamente ausência do cabeçalho Authorization.
    headers.delete('Authorization');

    const timeoutMs = options?.timeout ?? this.timeout;
    await this.#fetchWithRetry(
      uploadUrl,
      {
        method: 'PUT',
        headers,
        body: bytes,
      },
      {
        canRetry: true,
        timeoutMs,
        callerSignal: options?.signal,
      },
    );
  }

  #buildUrl(path: string, query?: QueryParams): string {
    const normalizedPath = path.startsWith('/') ? path : `/${path}`;
    const url = new URL(`${this.baseUrl}${normalizedPath}`);

    if (query) {
      for (const [key, value] of Object.entries(query)) {
        if (value !== undefined && value !== null) {
          url.searchParams.set(key, String(value));
        }
      }
    }

    return url.toString();
  }

  async #fetchWithRetry(
    url: string,
    init: RequestInit,
    config: {
      canRetry: boolean;
      timeoutMs: number;
      callerSignal?: AbortSignal;
    },
  ): Promise<Response> {
    const maxAttempts = config.canRetry ? this.maxRetries + 1 : 1;

    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      const controller = new AbortController();
      let timedOut = false;

      const onCallerAbort = (): void => {
        controller.abort(config.callerSignal?.reason);
      };

      if (config.callerSignal) {
        if (config.callerSignal.aborted) {
          throw new WflowNetworkError('Requisição cancelada pelo chamador (AbortSignal).', {
            cause: config.callerSignal.reason,
          });
        }
        config.callerSignal.addEventListener('abort', onCallerAbort, { once: true });
      }

      const timer = setTimeout(() => {
        timedOut = true;
        controller.abort();
      }, config.timeoutMs);

      try {
        const response = await this.#fetchFn(url, {
          ...init,
          signal: controller.signal,
        });

        clearTimeout(timer);
        config.callerSignal?.removeEventListener('abort', onCallerAbort);

        if (response.ok) {
          return response;
        }

        const retryAfterHeader = response.headers.get('retry-after');
        const rawBody = await response.text();
        const isLastAttempt = attempt >= maxAttempts - 1;

        if (!isLastAttempt && config.canRetry && RETRYABLE_STATUS_CODES.has(response.status)) {
          const delayMs = this.#computeRetryDelayMs(attempt, retryAfterHeader);
          await sleep(delayMs, config.callerSignal);
          continue;
        }

        throw createApiError(response.status, rawBody, retryAfterHeader);
      } catch (error) {
        clearTimeout(timer);
        config.callerSignal?.removeEventListener('abort', onCallerAbort);

        // Erros já convertidos do SDK (ex.: WflowApiError) não são re-empacotados.
        if (error instanceof WflowError) {
          throw error;
        }

        if (config.callerSignal?.aborted && !timedOut) {
          throw new WflowNetworkError('Requisição cancelada pelo chamador (AbortSignal).', {
            cause: error,
          });
        }

        const isLastAttempt = attempt >= maxAttempts - 1;
        if (!isLastAttempt && config.canRetry) {
          const delayMs = this.#computeRetryDelayMs(attempt, null);
          await sleep(delayMs, config.callerSignal);
          continue;
        }

        if (timedOut) {
          throw new WflowNetworkError(
            `Tempo limite da requisição excedido após ${config.timeoutMs} ms.`,
            { cause: error, isTimeout: true },
          );
        }

        throw new WflowNetworkError(
          `Falha de rede ao comunicar com a API do wflow: ${error instanceof Error ? error.message : String(error)}`,
          { cause: error },
        );
      }
    }

    throw new WflowNetworkError('Não foi possível concluir a requisição após as tentativas configuradas.');
  }

  #computeRetryDelayMs(attempt: number, retryAfterHeader: string | null): number {
    const retryAfterMs = parseRetryAfterMs(retryAfterHeader);
    if (retryAfterMs !== undefined) {
      return retryAfterMs;
    }

    const exponential = this.retryBaseDelayMs * Math.pow(2, attempt);
    const jitter = Math.random() * this.retryBaseDelayMs;
    return Math.round(exponential + jitter);
  }
}

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  if (ms <= 0) return Promise.resolve();
  return new Promise<void>((resolve, reject) => {
    const onAbort = (): void => {
      clearTimeout(timer);
      reject(
        new WflowNetworkError('Requisição cancelada durante a espera para nova tentativa.', {
          cause: signal?.reason,
        }),
      );
    };

    if (signal?.aborted) {
      onAbort();
      return;
    }

    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);

    signal?.addEventListener('abort', onAbort, { once: true });
  });
}
