<?php

declare(strict_types=1);

namespace Vertiice\Wflow\Exception;

use Throwable;

/**
 * Erro de transporte ou conectividade de rede (DNS, TLS, conexão recusada ou timeout).
 */
class WflowNetworkError extends WflowException
{
    public function __construct(string $message, int $curlErrno = 0, ?Throwable $previous = null)
    {
        parent::__construct($message, $curlErrno, $previous);
    }
}
