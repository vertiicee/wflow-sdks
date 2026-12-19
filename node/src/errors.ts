/** Erro de validação de campo retornado em respostas RFC 9457 Problem Details. */
export interface WflowFieldError {
  field: string;
  message: string;
}

/** Dados estruturados usados na construção de {@link WflowApiError}. */
export interface WflowApiErrorParams {
  status: number;
  message?: string;
  type?: string;
  title?: string;
  detail?: string;
  code?: string;
  traceId?: string;
  errors?: WflowFieldError[];
  rawBody: string;
  retryAfterMs?: number;
}

/** Classe base para todos os erros lançados pelo SDK do wflow. */
export class WflowError extends Error {
  constructor(message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = new.target.name;
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

/**
 * Erro HTTP retornado pela API do wflow (RFC 9457 Problem Details).
 */
export class WflowApiError extends WflowError {
  /** Código de status HTTP (ex.: 400, 401, 403, 404, 409, 422, 429, 500). */
  readonly status: number;
  /** URI do tipo de problema (RFC 9457 `type`). */
  readonly type?: string;
  /** Título resumido do problema (RFC 9457 `title`). */
  readonly title?: string;
  /** Detalhe legível do erro (RFC 9457 `detail`). */
  readonly detail?: string;
  /** Código de erro estável do wflow (`code`). */
  readonly code?: string;
  /** Identificador de rastreamento para suporte (`traceId`). */
  readonly traceId?: string;
  /** Lista de erros de validação por campo (`errors[]`). */
  readonly errors: readonly WflowFieldError[];
  /** Corpo bruto exatamente como retornado pelo servidor. */
  readonly rawBody: string;
  /** Tempo sugerido em milissegundos pelo cabeçalho `Retry-After`, quando presente. */
  readonly retryAfterMs?: number;

  constructor(params: WflowApiErrorParams) {
    const defaultMessage = buildDefaultApiMessage(params);
    super(params.message ?? defaultMessage);
    this.status = params.status;
    this.type = params.type;
    this.title = params.title;
    this.detail = params.detail;
    this.code = params.code;
    this.traceId = params.traceId;
    this.errors = params.errors ?? [];
    this.rawBody = params.rawBody;
    this.retryAfterMs = params.retryAfterMs;
  }
}

/** Erro 401 — API key ausente, inválida ou revogada. */
export class WflowAuthenticationError extends WflowApiError {
  constructor(params: WflowApiErrorParams) {
    super({
      ...params,
      message:
        params.message ??
        `Falha de autenticação (401): verifique se a API key é válida e está ativa.${formatDetailSuffix(params)}`,
    });
  }
}

/** Erro 403 — API key válida, mas sem o escopo necessário para a operação. */
export class WflowForbiddenError extends WflowApiError {
  constructor(params: WflowApiErrorParams) {
    super({
      ...params,
      message:
        params.message ??
        `Acesso negado (403): escopo faltando ou permissão insuficiente para esta operação.${formatDetailSuffix(params)}`,
    });
  }
}

/** Erro 404 — Recurso não encontrado. */
export class WflowNotFoundError extends WflowApiError {
  constructor(params: WflowApiErrorParams) {
    super({
      ...params,
      message:
        params.message ??
        `Recurso não encontrado (404).${formatDetailSuffix(params)}`,
    });
  }
}

/** Erro 409 — Conflito de estado ou recurso já existente. */
export class WflowConflictError extends WflowApiError {
  constructor(params: WflowApiErrorParams) {
    super({
      ...params,
      message:
        params.message ??
        `Conflito ao processar a requisição (409).${formatDetailSuffix(params)}`,
    });
  }
}

/** Erro 422 — Falha de validação dos dados enviados. */
export class WflowValidationError extends WflowApiError {
  constructor(params: WflowApiErrorParams) {
    super({
      ...params,
      message:
        params.message ??
        `Erro de validação nos dados enviados (422).${formatDetailSuffix(params)}`,
    });
  }
}

/** Erro 429 — Limite de requisições atingido. */
export class WflowRateLimitError extends WflowApiError {
  constructor(params: WflowApiErrorParams) {
    super({
      ...params,
      message:
        params.message ??
        `Limite de requisições excedido (429): aguarde antes de tentar novamente.${formatDetailSuffix(params)}`,
    });
  }
}

/** Erro de rede, conexão recusada ou timeout antes de receber resposta HTTP. */
export class WflowNetworkError extends WflowError {
  /** Indica se a falha foi causada por estouro de timeout. */
  readonly isTimeout: boolean;

  constructor(message: string, options?: ErrorOptions & { isTimeout?: boolean }) {
    super(message, options);
    this.isTimeout = options?.isTimeout ?? false;
  }
}

/** Erro lançado quando a assinatura HMAC de um webhook outbound é inválida ou expirada. */
export class WflowSignatureError extends WflowError {}

function formatDetailSuffix(params: WflowApiErrorParams): string {
  const parts: string[] = [];
  if (params.detail) parts.push(params.detail);
  else if (params.title) parts.push(params.title);
  if (params.code) parts.push(`[code=${params.code}]`);
  if (params.traceId) parts.push(`[traceId=${params.traceId}]`);
  return parts.length > 0 ? ` ${parts.join(' ')}` : '';
}

function buildDefaultApiMessage(params: WflowApiErrorParams): string {
  const base = `Erro na API do wflow (HTTP ${params.status}).`;
  return `${base}${formatDetailSuffix(params)}`;
}

/**
 * Interpreta o cabeçalho HTTP `Retry-After` (segundos inteiros ou data HTTP) em milissegundos.
 */
export function parseRetryAfterMs(headerValue: string | null | undefined, nowMs = Date.now()): number | undefined {
  if (!headerValue) return undefined;
  const trimmed = headerValue.trim();
  if (!trimmed) return undefined;

  if (/^\d+$/.test(trimmed)) {
    return Number(trimmed) * 1000;
  }

  const parsedDate = Date.parse(trimmed);
  if (!Number.isNaN(parsedDate)) {
    return Math.max(0, parsedDate - nowMs);
  }

  return undefined;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function asOptionalString(value: unknown): string | undefined {
  return typeof value === 'string' && value.length > 0 ? value : undefined;
}

function parseFieldErrors(value: unknown): WflowFieldError[] {
  if (!Array.isArray(value)) return [];
  const result: WflowFieldError[] = [];
  for (const item of value) {
    if (isRecord(item)) {
      const field = typeof item['field'] === 'string' ? item['field'] : '';
      const message = typeof item['message'] === 'string' ? item['message'] : '';
      if (field || message) {
        result.push({ field, message });
      }
    }
  }
  return result;
}

/**
 * Converte uma resposta HTTP de erro em `WflowApiError` (ou subclasse específica por status),
 * extraindo campos RFC 9457 Problem Details quando disponíveis.
 */
export function createApiError(
  status: number,
  rawBody: string,
  retryAfterHeader?: string | null,
): WflowApiError {
  let type: string | undefined;
  let title: string | undefined;
  let detail: string | undefined;
  let code: string | undefined;
  let traceId: string | undefined;
  let errors: WflowFieldError[] = [];

  if (rawBody.trim().length > 0) {
    try {
      const parsed: unknown = JSON.parse(rawBody);
      if (isRecord(parsed)) {
        const extra = isRecord(parsed['properties']) ? parsed['properties'] : undefined;
        type = asOptionalString(parsed['type']);
        title = asOptionalString(parsed['title']);
        detail = asOptionalString(parsed['detail']);
        code = asOptionalString(parsed['code']) ?? asOptionalString(extra?.['code']);
        traceId = asOptionalString(parsed['traceId']) ?? asOptionalString(extra?.['traceId']);
        errors = parseFieldErrors(parsed['errors'] ?? extra?.['errors']);
      }
    } catch {
      // Corpo não é JSON válido; preserva em rawBody.
    }
  }

  const retryAfterMs = parseRetryAfterMs(retryAfterHeader);
  const params: WflowApiErrorParams = {
    status,
    type,
    title,
    detail,
    code,
    traceId,
    errors,
    rawBody,
    retryAfterMs,
  };

  switch (status) {
    case 401:
      return new WflowAuthenticationError(params);
    case 403:
      return new WflowForbiddenError(params);
    case 404:
      return new WflowNotFoundError(params);
    case 409:
      return new WflowConflictError(params);
    case 422:
      return new WflowValidationError(params);
    case 429:
      return new WflowRateLimitError(params);
    default:
      return new WflowApiError(params);
  }
}
