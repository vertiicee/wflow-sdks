<?php

declare(strict_types=1);

namespace Vertiice\Wflow\Exception;

use Throwable;

/**
 * Lançada quando a assinatura X-Wflow-Signature de um webhook outbound é inválida,
 * está ausente, expirou fora da janela de tolerância ou o corpo JSON é malformado.
 */
class WflowSignatureError extends WflowException
{
    public function __construct(string $message = 'Assinatura do webhook wflow inválida ou expirada.', ?Throwable $previous = null)
    {
        parent::__construct($message, 0, $previous);
    }
}
