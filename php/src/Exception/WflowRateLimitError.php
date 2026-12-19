<?php

declare(strict_types=1);

namespace Vertiice\Wflow\Exception;

/**
 * Erro HTTP 429 — limite de taxa de requisições excedido (rate limit).
 */
final class WflowRateLimitError extends WflowApiError
{
    /**
     * @param list<array<string, mixed>> $errors
     * @param array<string, string> $headers
     */
    public function __construct(
        string $message,
        ?string $problemCode = null,
        ?string $title = null,
        ?string $detail = null,
        ?string $traceId = null,
        array $errors = [],
        string $rawBody = '',
        ?string $type = null,
        array $headers = [],
        public readonly ?int $retryAfterSeconds = null,
    ) {
        parent::__construct(429, $message, $problemCode, $title, $detail, $traceId, $errors, $rawBody, $type, $headers);
    }
}
