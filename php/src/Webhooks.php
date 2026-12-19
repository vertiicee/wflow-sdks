<?php

declare(strict_types=1);

namespace Vertiice\Wflow;

use JsonException;
use Vertiice\Wflow\Exception\WflowSignatureError;

/**
 * Utilitário para verificação de assinatura HMAC-SHA256 e construção segura
 * de eventos de webhooks outbound enviados pelo wflow.
 */
final class Webhooks
{
    public const DEFAULT_TOLERANCE_SECONDS = 300;
    public const SIGNATURE_HEADER = 'X-Wflow-Signature';

    private function __construct()
    {
    }

    /**
     * Verifica em tempo constante se o cabeçalho `X-Wflow-Signature` corresponde ao corpo bruto recebido.
     *
     * Formato esperado do cabeçalho: `t=<epoch_segundos>,v1=<hex_hmac_sha256>`.
     * O HMAC-SHA256 é calculado sobre `<t>.<rawBody>` usando o segredo do endpoint (`whsec_...`).
     *
     * @param string $secret Segredo do endpoint de webhook (`whsec_...`).
     * @param string|null $signatureHeader Valor recebido no cabeçalho `X-Wflow-Signature`.
     * @param string $rawBody Corpo HTTP exatamente como recebido (ex.: `file_get_contents('php://input')`).
     * @param int $toleranceSeconds Janela máxima de diferença de relógio em segundos (padrão: 300s / 5 min).
     * @param int|null $now Instante epoch em segundos para comparação (padrão: `time()`).
     */
    public static function verifySignature(
        #[\SensitiveParameter]
        string $secret,
        ?string $signatureHeader,
        string $rawBody,
        int $toleranceSeconds = self::DEFAULT_TOLERANCE_SECONDS,
        ?int $now = null,
    ): bool {
        if ($secret === '' || $signatureHeader === null || trim($signatureHeader) === '') {
            return false;
        }

        $timestamp = null;
        $signatures = [];

        foreach (explode(',', $signatureHeader) as $part) {
            $trimmed = trim($part);
            if ($trimmed === '' || !str_contains($trimmed, '=')) {
                continue;
            }

            [$key, $value] = explode('=', $trimmed, 2);
            $key = trim($key);
            $value = trim($value);

            if ($key === 't' && $timestamp === null) {
                if ($value === '' || !ctype_digit($value)) {
                    return false;
                }
                $timestamp = (int) $value;
            } elseif ($key === 'v1' && $value !== '') {
                $signatures[] = $value;
            }
        }

        if ($timestamp === null || $signatures === []) {
            return false;
        }

        $currentTime = $now ?? time();
        if ($toleranceSeconds < 0 || abs($currentTime - $timestamp) > $toleranceSeconds) {
            return false;
        }

        $signedPayload = $timestamp . '.' . $rawBody;
        $expected = hash_hmac('sha256', $signedPayload, $secret);

        $matched = 0;
        foreach ($signatures as $candidate) {
            $matched |= hash_equals($expected, $candidate) ? 1 : 0;
        }

        return $matched === 1;
    }

    /**
     * Valida a assinatura `X-Wflow-Signature` e devolve o envelope JSON do evento decodificado como array associativo.
     *
     * @return array<string, mixed>
     * @throws WflowSignatureError Se a assinatura for inválida/expirada ou o corpo não for um objeto JSON válido.
     */
    public static function constructEvent(
        #[\SensitiveParameter]
        string $secret,
        ?string $signatureHeader,
        string $rawBody,
        int $toleranceSeconds = self::DEFAULT_TOLERANCE_SECONDS,
        ?int $now = null,
    ): array {
        if (!self::verifySignature($secret, $signatureHeader, $rawBody, $toleranceSeconds, $now)) {
            throw new WflowSignatureError('Assinatura do webhook wflow inválida ou fora da janela de tolerância.');
        }

        try {
            $decoded = json_decode($rawBody, true, 512, JSON_THROW_ON_ERROR);
        } catch (JsonException $e) {
            throw new WflowSignatureError('Corpo do webhook wflow não contém um JSON válido.', $e);
        }

        if (!is_array($decoded)) {
            throw new WflowSignatureError('Corpo do webhook wflow deve ser um objeto JSON.');
        }

        return $decoded;
    }
}
