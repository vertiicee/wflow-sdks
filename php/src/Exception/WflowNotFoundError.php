<?php

declare(strict_types=1);

namespace Vertiice\Wflow\Exception;

/**
 * Erro HTTP 404 — recurso não encontrado ou pertencente a outro tenant.
 */
final class WflowNotFoundError extends WflowApiError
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
        parent::__construct(404, $message, $problemCode, $title, $detail, $traceId, $errors, $rawBody, $type, $headers);
    }
}
