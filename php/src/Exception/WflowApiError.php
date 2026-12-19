<?php

declare(strict_types=1);

namespace Vertiice\Wflow\Exception;

use Throwable;
use Vertiice\Wflow\Http\HttpResponse;

/**
 * Representa um erro HTTP retornado pela API do wflow no formato RFC 9457 (Problem Details).
 */
class WflowApiError extends WflowException
{
    /**
     * Código semântico do erro retornado no Problem Details (ex.: "insufficient_scope", "invalid_workflow").
     *
     * Nota: a propriedade herda de \Exception::$code (não tipada no core do PHP, à semelhança de \PDOException),
     * permitindo acesso direto via `$erro->code` conforme o contrato do SDK.
     *
     * @var string|null
     */
    public $code = null;

    /**
     * @param int $status Código de status HTTP (ex.: 401, 403, 404, 409, 422, 429, 503).
     * @param string $message Mensagem descritiva em português.
     * @param string|null $problemCode Código semântico do Problem Details (`code`).
     * @param string|null $title Título do erro (`title`).
     * @param string|null $detail Explicação detalhada do erro (`detail`).
     * @param string|null $traceId Identificador de rastreamento da requisição (`traceId`).
     * @param list<array<string, mixed>> $errors Lista de erros de validação de campos (`errors`).
     * @param string $rawBody Corpo HTTP bruto retornado pelo servidor.
     * @param string|null $type URI de classificação do Problem Details (`type`).
     * @param array<string, string> $headers Cabeçalhos HTTP da resposta.
     */
    public function __construct(
        public readonly int $status,
        string $message,
        ?string $problemCode = null,
        public readonly ?string $title = null,
        public readonly ?string $detail = null,
        public readonly ?string $traceId = null,
        public readonly array $errors = [],
        public readonly string $rawBody = '',
        public readonly ?string $type = null,
        public readonly array $headers = [],
        ?Throwable $previous = null,
    ) {
        parent::__construct($message, $status, $previous);
        $this->code = $problemCode;
    }

    /**
     * Constrói a instância de {@see WflowApiError} (ou a subclasse específica do status HTTP)
     * a partir de uma resposta HTTP de erro.
     */
    public static function fromResponse(HttpResponse $response): self
    {
        $decoded = null;
        if ($response->body !== '') {
            $parsed = json_decode($response->body, true);
            if (is_array($parsed)) {
                $decoded = $parsed;
            }
        }

        $status = $response->statusCode > 0
            ? $response->statusCode
            : (isset($decoded['status']) && is_int($decoded['status']) ? $decoded['status'] : 0);

        $properties = (isset($decoded['properties']) && is_array($decoded['properties']))
            ? $decoded['properties']
            : [];

        $type = self::extractString($decoded, 'type');
        $title = self::extractString($decoded, 'title');
        $detail = self::extractString($decoded, 'detail')
            ?? self::extractString($decoded, 'message')
            ?? self::extractString($decoded, 'error');
        $problemCode = self::extractString($decoded, 'code')
            ?? self::extractString($properties, 'code');
        $traceId = self::extractString($decoded, 'traceId')
            ?? self::extractString($properties, 'traceId');

        $rawErrors = $decoded['errors']
            ?? $properties['errors']
            ?? $decoded['stepErrors']
            ?? $properties['stepErrors']
            ?? [];

        $errors = [];
        if (is_array($rawErrors)) {
            foreach ($rawErrors as $item) {
                if (is_array($item)) {
                    $errors[] = $item;
                }
            }
        }

        $message = self::buildMessage($status, $title, $detail, $problemCode, $traceId);

        return match ($status) {
            401 => new WflowAuthenticationError(
                $message,
                $problemCode,
                $title,
                $detail,
                $traceId,
                $errors,
                $response->body,
                $type,
                $response->headers,
            ),
            403 => new WflowForbiddenError(
                $message,
                $problemCode,
                $title,
                $detail,
                $traceId,
                $errors,
                $response->body,
                $type,
                $response->headers,
            ),
            404 => new WflowNotFoundError(
                $message,
                $problemCode,
                $title,
                $detail,
                $traceId,
                $errors,
                $response->body,
                $type,
                $response->headers,
            ),
            409 => new WflowConflictError(
                $message,
                $problemCode,
                $title,
                $detail,
                $traceId,
                $errors,
                $response->body,
                $type,
                $response->headers,
            ),
            422 => new WflowValidationError(
                $message,
                $problemCode,
                $title,
                $detail,
                $traceId,
                $errors,
                $response->body,
                $type,
                $response->headers,
            ),
            429 => new WflowRateLimitError(
                $message,
                $problemCode,
                $title,
                $detail,
                $traceId,
                $errors,
                $response->body,
                $type,
                $response->headers,
                self::parseRetryAfterSeconds($response->header('retry-after')),
            ),
            default => new self(
                $status,
                $message,
                $problemCode,
                $title,
                $detail,
                $traceId,
                $errors,
                $response->body,
                $type,
                $response->headers,
            ),
        };
    }

    /** Código estável do Problem Details (ex.: `template_not_found`), também devolvido por `getCode()`. */
    public function problemCode(): ?string
    {
        return is_string($this->code) && $this->code !== '' ? $this->code : null;
    }

    public function isUnauthorized(): bool
    {
        return $this->status === 401;
    }

    public function isForbidden(): bool
    {
        return $this->status === 403;
    }

    public function isMissingScope(): bool
    {
        return $this->status === 403;
    }

    public function isNotFound(): bool
    {
        return $this->status === 404;
    }

    public function isConflict(): bool
    {
        return $this->status === 409;
    }

    public function isValidation(): bool
    {
        return $this->status === 422;
    }

    public function isRateLimited(): bool
    {
        return $this->status === 429;
    }

    /**
     * @param array<string, mixed>|null $source
     */
    private static function extractString(?array $source, string $key): ?string
    {
        if ($source === null || !isset($source[$key]) || !is_string($source[$key])) {
            return null;
        }

        $trimmed = trim($source[$key]);
        return $trimmed !== '' ? $trimmed : null;
    }

    private static function buildMessage(
        int $status,
        ?string $title,
        ?string $detail,
        ?string $problemCode,
        ?string $traceId,
    ): string {
        $prefix = match ($status) {
            401 => 'Não autenticado (HTTP 401) — verifique sua chave de API do wflow',
            403 => 'Acesso negado (HTTP 403) — escopo faltando na chave de API ou permissão insuficiente',
            404 => 'Recurso não encontrado (HTTP 404)',
            409 => 'Conflito de estado (HTTP 409)',
            422 => 'Erro de validação (HTTP 422)',
            429 => 'Limite de requisições excedido (HTTP 429)',
            default => sprintf('Erro na API do wflow (HTTP %d)', $status),
        };

        $explanation = $detail ?? $title;
        $meta = [];
        if ($problemCode !== null) {
            $meta[] = 'code=' . $problemCode;
        }
        if ($traceId !== null) {
            $meta[] = 'traceId=' . $traceId;
        }

        $message = $explanation !== null ? $prefix . ': ' . $explanation : $prefix . '.';
        if ($meta !== []) {
            $message .= ' [' . implode(', ', $meta) . ']';
        }

        return $message;
    }

    private static function parseRetryAfterSeconds(?string $header): ?int
    {
        if ($header === null || trim($header) === '') {
            return null;
        }

        $trimmed = trim($header);
        if (is_numeric($trimmed)) {
            return max(0, (int) ceil((float) $trimmed));
        }

        $timestamp = strtotime($trimmed);
        if ($timestamp === false) {
            return null;
        }

        return max(0, $timestamp - time());
    }
}
