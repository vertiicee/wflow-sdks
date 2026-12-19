<?php

declare(strict_types=1);

namespace Vertiice\Wflow\Http;

/**
 * Representa uma resposta HTTP bruta devolvida pela camada de transporte do SDK.
 */
final class HttpResponse
{
    /** @var array<string, string> */
    private array $normalizedHeaders = [];

    /**
     * @param int $statusCode Código de status HTTP.
     * @param array<string, string> $headers Cabeçalhos de resposta recebidos.
     * @param string $body Corpo bruto da resposta.
     */
    public function __construct(
        public readonly int $statusCode,
        public readonly array $headers,
        public readonly string $body,
    ) {
        foreach ($headers as $name => $value) {
            $this->normalizedHeaders[strtolower($name)] = $value;
        }
    }

    /**
     * Busca o valor de um cabeçalho HTTP de forma insensível a maiúsculas/minúsculas.
     */
    public function header(string $name): ?string
    {
        return $this->normalizedHeaders[strtolower($name)] ?? null;
    }
}
