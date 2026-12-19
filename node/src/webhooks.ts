import { createHmac, timingSafeEqual } from 'node:crypto';
import { WflowSignatureError } from './errors.js';

/** Tolerância padrão contra ataques de replay em segundos (5 minutos). */
export const DEFAULT_WEBHOOK_TOLERANCE_SECONDS = 300;

/** Dados de um evento `message.received`. */
export interface MessageReceivedData {
  wamid: string;
  from: string;
  type: string;
  text?: string | null;
  buttonId?: string | null;
  phoneNumberId: string;
  timestamp: string;
  [key: string]: unknown;
}

/** Dados de um evento `message.status`. */
export interface MessageStatusData {
  wamid: string;
  status: 'sent' | 'delivered' | 'read' | 'failed' | (string & {});
  recipient: string;
  customId?: string | null;
  campaignId?: string | number | null;
  error?: string | null;
  timestamp: string;
  [key: string]: unknown;
}

/** Dados de um evento `channel.connected`. */
export interface ChannelConnectedData {
  integrationId: string;
  phoneNumberId: string;
  displayPhoneNumber?: string;
  verifiedName?: string;
  [key: string]: unknown;
}

/** Dados de um evento `webhook.test`. */
export interface WebhookTestData {
  message: string;
  endpointId?: string;
  [key: string]: unknown;
}

/** Envelope padrão de um evento outbound do wflow. */
export interface WebhookEventEnvelope<TType extends string = string, TData = Record<string, unknown>> {
  id?: string;
  type?: TType;
  event?: TType;
  createdAt?: string;
  tenantId?: string;
  data: TData;
}

export type MessageReceivedEvent = WebhookEventEnvelope<'message.received', MessageReceivedData>;
export type MessageStatusEvent = WebhookEventEnvelope<'message.status', MessageStatusData>;
export type ChannelConnectedEvent = WebhookEventEnvelope<'channel.connected', ChannelConnectedData>;
export type WebhookTestEvent = WebhookEventEnvelope<'webhook.test', WebhookTestData>;
export type GenericWebhookEvent = WebhookEventEnvelope<string, Record<string, unknown>>;

/** União tipada dos eventos enviados pelos webhooks outbound do wflow. */
export type WebhookEvent =
  | MessageReceivedEvent
  | MessageStatusEvent
  | ChannelConnectedEvent
  | WebhookTestEvent
  | GenericWebhookEvent;

interface ParsedSignatureHeader {
  timestamp: number;
  signatures: string[];
}

function parseSignatureHeader(header: string): ParsedSignatureHeader | null {
  let timestamp: number | null = null;
  const signatures: string[] = [];

  for (const rawPart of header.split(',')) {
    const part = rawPart.trim();
    if (!part) continue;
    const eqIndex = part.indexOf('=');
    if (eqIndex <= 0) continue;

    const key = part.slice(0, eqIndex).trim();
    const value = part.slice(eqIndex + 1).trim();
    if (!value) continue;

    if (key === 't') {
      if (!/^\d+$/.test(value)) {
        return null;
      }
      const parsed = Number(value);
      if (!Number.isSafeInteger(parsed)) {
        return null;
      }
      timestamp = parsed;
    } else if (key === 'v1') {
      signatures.push(value);
    }
  }

  if (timestamp === null || signatures.length === 0) {
    return null;
  }

  return { timestamp, signatures };
}

function toBuffer(rawBody: Buffer | Uint8Array | string): Buffer {
  if (Buffer.isBuffer(rawBody)) {
    return rawBody;
  }
  if (rawBody instanceof Uint8Array) {
    return Buffer.from(rawBody.buffer, rawBody.byteOffset, rawBody.byteLength);
  }
  return Buffer.from(rawBody, 'utf8');
}

function resolveNowSeconds(now?: number | Date): number {
  if (now === undefined) {
    return Math.floor(Date.now() / 1000);
  }
  if (now instanceof Date) {
    return Math.floor(now.getTime() / 1000);
  }
  return Math.floor(now);
}

/**
 * Verifica a assinatura `X-Wflow-Signature` de um webhook outbound usando HMAC-SHA256
 * e comparação em tempo constante (`crypto.timingSafeEqual`).
 *
 * Passe sempre o corpo **bruto** (`Buffer` ou bytes exatos recebidos na requisição HTTP,
 * ex.: `express.raw({ type: 'application/json' })`), nunca o objeto JSON já reserializado.
 *
 * @param secret Segredo do endpoint (`whsec_…`).
 * @param signatureHeader Valor do cabeçalho `X-Wflow-Signature`.
 * @param rawBody Corpo bruto recebido na requisição HTTP.
 * @param toleranceSeconds Tolerância máxima em segundos entre `t` e `now` (padrão: `300`).
 * @param now Relógio atual em epoch seconds ou `Date` (padrão: relógio do sistema).
 */
export function verifySignature(
  secret: string,
  signatureHeader: string | undefined | null,
  rawBody: Buffer | Uint8Array | string,
  toleranceSeconds: number = DEFAULT_WEBHOOK_TOLERANCE_SECONDS,
  now?: number | Date,
): boolean {
  if (!secret || !signatureHeader) {
    return false;
  }

  if (!Number.isFinite(toleranceSeconds) || toleranceSeconds < 0) {
    return false;
  }

  const parsed = parseSignatureHeader(signatureHeader);
  if (!parsed) {
    return false;
  }

  const nowSeconds = resolveNowSeconds(now);
  if (Math.abs(nowSeconds - parsed.timestamp) > toleranceSeconds) {
    return false;
  }

  const bodyBuffer = toBuffer(rawBody);
  const expectedHex = createHmac('sha256', secret)
    .update(`${parsed.timestamp}.`)
    .update(bodyBuffer)
    .digest('hex');

  const expectedBuffer = Buffer.from(expectedHex, 'utf8');

  for (const candidate of parsed.signatures) {
    const candidateBuffer = Buffer.from(candidate, 'utf8');
    if (
      candidateBuffer.length === expectedBuffer.length &&
      timingSafeEqual(expectedBuffer, candidateBuffer)
    ) {
      return true;
    }
  }

  return false;
}

/**
 * Valida a assinatura `X-Wflow-Signature` e devolve o evento JSON parseado.
 * Lança {@link WflowSignatureError} caso o cabeçalho esteja ausente, expirado,
 * a assinatura não confira ou o corpo não seja um JSON válido.
 */
export function constructEvent<T extends WebhookEvent = WebhookEvent>(
  secret: string,
  signatureHeader: string | undefined | null,
  rawBody: Buffer | Uint8Array | string,
  toleranceSeconds: number = DEFAULT_WEBHOOK_TOLERANCE_SECONDS,
  now?: number | Date,
): T {
  if (!signatureHeader) {
    throw new WflowSignatureError('Cabeçalho X-Wflow-Signature ausente na requisição do webhook.');
  }

  const parsedHeader = parseSignatureHeader(signatureHeader);
  if (!parsedHeader) {
    throw new WflowSignatureError(
      'Cabeçalho X-Wflow-Signature inválido: formato esperado `t=<timestamp>,v1=<assinatura>`.',
    );
  }

  const nowSeconds = resolveNowSeconds(now);
  if (Math.abs(nowSeconds - parsedHeader.timestamp) > toleranceSeconds) {
    throw new WflowSignatureError(
      `Assinatura do webhook expirada: timestamp fora da janela de tolerância de ${toleranceSeconds} segundos.`,
    );
  }

  if (!verifySignature(secret, signatureHeader, rawBody, toleranceSeconds, nowSeconds)) {
    throw new WflowSignatureError('Assinatura X-Wflow-Signature inválida para o corpo recebido.');
  }

  const bodyString = toBuffer(rawBody).toString('utf8');
  try {
    return JSON.parse(bodyString) as T;
  } catch (error) {
    throw new WflowSignatureError('O corpo do webhook não contém um JSON válido.', {
      cause: error,
    });
  }
}

/** Utilitários de validação e leitura de webhooks outbound do wflow. */
export const Webhooks = {
  verifySignature,
  constructEvent,
  DEFAULT_TOLERANCE_SECONDS: DEFAULT_WEBHOOK_TOLERANCE_SECONDS,
} as const;
