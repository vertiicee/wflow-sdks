import { describe, expect, it } from 'vitest';
import { Webhooks, WflowSignatureError } from '../src/index.js';

const SECRET = 'whsec_teste_wflow';
const TIMESTAMP = 1767225600;
const RAW_BODY_STR = '{"event":"webhook.test","data":{"message":"olá"}}';
const RAW_BODY = Buffer.from(RAW_BODY_STR, 'utf8');
const VALID_HEADER =
  't=1767225600,v1=5f13994481577183c1110367df86f3c0aa65f9ab4a29620be56fd422a1902e28';

describe('Webhooks — verificação de assinatura HMAC-SHA256', () => {
  it('valida o vetor oficial quando now == t (Buffer e string UTF-8)', () => {
    expect(Webhooks.verifySignature(SECRET, VALID_HEADER, RAW_BODY, 300, TIMESTAMP)).toBe(true);
    expect(Webhooks.verifySignature(SECRET, VALID_HEADER, RAW_BODY_STR, 300, TIMESTAMP)).toBe(true);
    expect(
      Webhooks.verifySignature(SECRET, VALID_HEADER, RAW_BODY, 300, TIMESTAMP + 300),
    ).toBe(true);
  });

  it('rejeita corpo com 1 byte diferente', () => {
    const tampered = Buffer.from(RAW_BODY);
    tampered[tampered.length - 1] = tampered[tampered.length - 1]! ^ 0x01;
    expect(Webhooks.verifySignature(SECRET, VALID_HEADER, tampered, 300, TIMESTAMP)).toBe(false);

    const alteredText = Buffer.from('{"event":"webhook.test","data":{"message":"ola"}}', 'utf8');
    expect(Webhooks.verifySignature(SECRET, VALID_HEADER, alteredText, 300, TIMESTAMP)).toBe(false);
  });

  it('rejeita assinatura fora da tolerância (now = t + 301)', () => {
    expect(
      Webhooks.verifySignature(SECRET, VALID_HEADER, RAW_BODY, 300, TIMESTAMP + 301),
    ).toBe(false);
    expect(
      Webhooks.verifySignature(SECRET, VALID_HEADER, RAW_BODY, 300, TIMESTAMP - 301),
    ).toBe(false);
  });

  it('rejeita cabeçalho sem v1, sem t ou ausente', () => {
    expect(Webhooks.verifySignature(SECRET, 't=1767225600', RAW_BODY, 300, TIMESTAMP)).toBe(false);
    expect(
      Webhooks.verifySignature(
        SECRET,
        'v1=5f13994481577183c1110367df86f3c0aa65f9ab4a29620be56fd422a1902e28',
        RAW_BODY,
        300,
        TIMESTAMP,
      ),
    ).toBe(false);
    expect(Webhooks.verifySignature(SECRET, undefined, RAW_BODY, 300, TIMESTAMP)).toBe(false);
    expect(Webhooks.verifySignature(SECRET, '', RAW_BODY, 300, TIMESTAMP)).toBe(false);
  });

  it('constructEvent devolve evento parseado quando válido e lança WflowSignatureError quando inválido', () => {
    const event = Webhooks.constructEvent(SECRET, VALID_HEADER, RAW_BODY, 300, TIMESTAMP);
    expect(event).toEqual({
      event: 'webhook.test',
      data: { message: 'olá' },
    });

    expect(() =>
      Webhooks.constructEvent(SECRET, VALID_HEADER, RAW_BODY, 300, TIMESTAMP + 301),
    ).toThrow(WflowSignatureError);

    expect(() =>
      Webhooks.constructEvent(SECRET, 't=1767225600', RAW_BODY, 300, TIMESTAMP),
    ).toThrow(WflowSignatureError);

    expect(() =>
      Webhooks.constructEvent('whsec_outro', VALID_HEADER, RAW_BODY, 300, TIMESTAMP),
    ).toThrow(WflowSignatureError);
  });
});
