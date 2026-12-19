<?php

declare(strict_types=1);

namespace Vertiice\Wflow\Http;

/**
 * Representa uma requisição HTTP enviada pela camada de transporte do SDK.
 */
final class HttpRequest
{
    /**
     * @param string $method Método HTTP (GET, POST, PUT, PATCH, DELETE).
     * @param string $url URL absoluta de destino (incluindo query string, se houver).
     * @param array<string, string> $headers Cabeçalhos HTTP a enviar.
     * @param string|null $body Corpo bruto da requisição, ou null quando ausente.
     * @param float $timeoutSeconds Tempo máximo de espera da requisição em segundos.
     */
    public function __construct(
        public readonly string $method,
        public readonly string $url,
        public readonly array $headers = [],
        public readonly ?string $body = null,
        public readonly float $timeoutSeconds = 30.0,
    ) {
    }
}
