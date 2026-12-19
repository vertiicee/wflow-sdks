<?php

declare(strict_types=1);

namespace Vertiice\Wflow\Exception;

/**
 * Erro HTTP 401 — chave de API ausente, inválida, expirada ou revogada.
 */
final class WflowAuthenticationError extends WflowApiError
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
    ) {
        parent::__construct(401, $message, $problemCode, $title, $detail, $traceId, $errors, $rawBody, $type, $headers);
    }
}
