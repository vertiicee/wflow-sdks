/** Versão atual do SDK `@vertiice/wflow`. */
export const SDK_VERSION = '0.1.0';

/** URL base de produção da API do wflow. */
export const DEFAULT_BASE_URL = 'https://wflow.vertiice.com';

/** Timeout padrão das requisições HTTP em milissegundos (30 segundos). */
export const DEFAULT_TIMEOUT_MS = 30_000;

/** Quantidade padrão de novas tentativas em falhas transitórias. */
export const DEFAULT_MAX_RETRIES = 2;

/** Atraso base do backoff exponencial em milissegundos. */
export const DEFAULT_RETRY_BASE_DELAY_MS = 500;

/** Monta o cabeçalho `User-Agent` padrão do SDK Node.js. */
export function buildUserAgent(): string {
  const nodeVersion =
    typeof process !== 'undefined' && process.versions?.node ? process.versions.node : 'unknown';
  return `wflow-sdk-node/${SDK_VERSION} (node/${nodeVersion})`;
}
