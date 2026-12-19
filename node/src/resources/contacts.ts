import { readFile } from 'node:fs/promises';
import { basename } from 'node:path';
import { WflowError } from '../errors.js';
import type { HttpClient } from '../http.js';
import type {
  ContactDto,
  ContactImportResult,
  CsvInput,
  ListContactsParams,
  PageContactDto,
  RequestOptions,
} from '../types.js';

/** Recurso de gerenciamento de contatos (`/api/v1/contacts`). */
export class ContactsResource {
  readonly #http: HttpClient;

  constructor(http: HttpClient) {
    this.#http = http;
  }

  /**
   * Lista contatos paginados com busca opcional por nome, telefone, e-mail ou tag.
   *
   * Escopo da API key: `contacts:read`.
   */
  list(params?: ListContactsParams, options?: RequestOptions): Promise<PageContactDto> {
    return this.#http.request<PageContactDto>({
      method: 'GET',
      path: '/api/v1/contacts',
      query: params,
      options,
    });
  }

  /**
   * Cria ou atualiza um contato.
   *
   * Escopo da API key: `contacts:write`.
   */
  create(req: ContactDto, options?: RequestOptions): Promise<ContactDto> {
    return this.#http.request<ContactDto>({
      method: 'POST',
      path: '/api/v1/contacts',
      body: req,
      options,
    });
  }

  /**
   * Remove um contato pelo seu identificador numérico.
   *
   * Escopo da API key: `contacts:write`.
   */
  delete(id: number | string, options?: RequestOptions): Promise<void> {
    return this.#http.request<void>({
      method: 'DELETE',
      path: `/api/v1/contacts/${encodeURIComponent(String(id))}`,
      options,
    });
  }

  /**
   * Retorna todas as tags únicas cadastradas nos contatos do tenant.
   *
   * Escopo da API key: `contacts:read`.
   */
  tags(options?: RequestOptions): Promise<string[]> {
    return this.#http.request<string[]>({
      method: 'GET',
      path: '/api/v1/contacts/tags',
      options,
    });
  }

  /**
   * Importa contatos em lote a partir de um arquivo CSV (bytes em memória ou caminho no disco).
   *
   * Escopo da API key: `contacts:write`.
   */
  async importCsv(
    csv: CsvInput,
    fileNameOrOptions?: string | RequestOptions,
    maybeOptions?: RequestOptions,
  ): Promise<ContactImportResult> {
    let fileName: string;
    let options: RequestOptions | undefined;

    if (typeof fileNameOrOptions === 'string') {
      fileName = fileNameOrOptions;
      options = maybeOptions;
    } else {
      fileName = typeof csv === 'string' ? basename(csv) : 'contacts.csv';
      options = fileNameOrOptions;
    }

    const bytes = await resolveCsvBytes(csv);
    const formData = new FormData();
    formData.append('file', new Blob([bytes], { type: 'text/csv; charset=utf-8' }), fileName);

    return this.#http.request<ContactImportResult>({
      method: 'POST',
      path: '/api/v1/contacts/import',
      body: formData,
      options,
    });
  }

  /**
   * Exporta todos os contatos do tenant em formato CSV (retorna `Buffer` UTF-8).
   *
   * Escopo da API key: `contacts:export`.
   */
  export(options?: RequestOptions): Promise<Buffer> {
    return this.#http.request<Buffer>({
      method: 'GET',
      path: '/api/v1/contacts/export',
      responseType: 'buffer',
      options,
    });
  }
}

async function resolveCsvBytes(csv: CsvInput): Promise<Uint8Array> {
  if (typeof csv === 'string') {
    return readFile(csv);
  }
  if (Buffer.isBuffer(csv)) {
    return csv;
  }
  if (csv instanceof Uint8Array) {
    return csv;
  }
  if (csv instanceof ArrayBuffer) {
    return new Uint8Array(csv);
  }
  throw new WflowError(
    'Formato CSV não suportado em contacts.importCsv. Envie caminho de arquivo, Buffer, Uint8Array ou ArrayBuffer.',
  );
}
