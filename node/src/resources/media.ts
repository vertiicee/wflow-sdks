import { readFile } from 'node:fs/promises';
import { WflowError } from '../errors.js';
import type { HttpClient } from '../http.js';
import type {
  CreateMediaUploadRequest,
  CreateMediaUploadResponse,
  ListMediaParams,
  MediaAssetResponse,
  MediaInput,
  MediaPolicyItem,
  PageMediaAssetResponse,
  RequestOptions,
} from '../types.js';

/** Recurso de biblioteca e upload de mídia (`/api/v1/media`). */
export class MediaResource {
  readonly #http: HttpClient;

  constructor(http: HttpClient) {
    this.#http = http;
  }

  /**
   * Consulta a política de mídia (tipos MIME permitidos e tamanhos máximos por categoria).
   *
   * Escopo da API key: `messages:read` ou `messages:write`.
   */
  policy(options?: RequestOptions): Promise<MediaPolicyItem[]> {
    return this.#http.request<MediaPolicyItem[]>({
      method: 'GET',
      path: '/api/v1/media/policy',
      options,
    });
  }

  /**
   * Lista as mídias armazenadas do tenant com filtro opcional por tipo e paginação.
   *
   * Escopo da API key: `messages:read` ou `messages:write`.
   */
  list(params?: ListMediaParams, options?: RequestOptions): Promise<PageMediaAssetResponse> {
    return this.#http.request<PageMediaAssetResponse>({
      method: 'GET',
      path: '/api/v1/media',
      query: params,
      options,
    });
  }

  /**
   * Remove uma mídia pelo seu UUID.
   *
   * Escopo da API key: `messages:write`.
   */
  delete(id: string, options?: RequestOptions): Promise<void> {
    return this.#http.request<void>({
      method: 'DELETE',
      path: `/api/v1/media/${encodeURIComponent(id)}`,
      options,
    });
  }

  /**
   * Executa o fluxo completo de upload de mídia em 3 etapas:
   * 1. `POST /api/v1/media/uploads` para obter a URL pré-assinada e os cabeçalhos de envio;
   * 2. `PUT <uploadUrl>` direto para o armazenamento S3 com os `uploadHeaders` exatos e `Content-Length` real, sem cabeçalho `Authorization`;
   * 3. `POST /api/v1/media/{id}/complete` para finalizar e retornar o ativo com `publicUrl`.
   *
   * Escopo da API key: `messages:write`.
   */
  async upload(
    file: MediaInput,
    fileName: string,
    mimeType: string,
    options?: RequestOptions,
  ): Promise<MediaAssetResponse> {
    const bytes = await resolveMediaBytes(file);

    const createPayload: CreateMediaUploadRequest = {
      fileName,
      mimeType,
      sizeBytes: bytes.byteLength,
    };

    const session = await this.#http.request<CreateMediaUploadResponse>({
      method: 'POST',
      path: '/api/v1/media/uploads',
      body: createPayload,
      options,
    });

    if (!session?.id || !session.uploadUrl) {
      throw new WflowError(
        'A resposta de criação de upload de mídia não retornou `id` e `uploadUrl`.',
      );
    }

    await this.#http.uploadToPresignedUrl(
      session.uploadUrl,
      bytes,
      session.uploadHeaders,
      options,
    );

    return this.#http.request<MediaAssetResponse>({
      method: 'POST',
      path: `/api/v1/media/${encodeURIComponent(session.id)}/complete`,
      options,
    });
  }
}

async function resolveMediaBytes(file: MediaInput): Promise<Uint8Array> {
  if (typeof file === 'string') {
    return readFile(file);
  }
  if (Buffer.isBuffer(file)) {
    return file;
  }
  if (file instanceof Uint8Array) {
    return file;
  }
  if (file instanceof ArrayBuffer) {
    return new Uint8Array(file);
  }
  if (typeof Blob !== 'undefined' && file instanceof Blob) {
    return new Uint8Array(await file.arrayBuffer());
  }
  throw new WflowError(
    'Formato de arquivo não suportado em media.upload. Envie caminho de arquivo, Buffer, Uint8Array, ArrayBuffer ou Blob.',
  );
}
