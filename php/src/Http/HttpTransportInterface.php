<?php

declare(strict_types=1);

namespace Vertiice\Wflow\Http;

use Vertiice\Wflow\Exception\WflowNetworkError;

/**
 * Contrato de transporte HTTP do SDK.
 *
 * Por padrão o SDK usa {@see CurlHttpTransport} (apenas ext-curl),
 * mas você pode implementar esta interface para adaptar um cliente PSR-18.
 */
interface HttpTransportInterface
{
    /**
     * Executa uma requisição HTTP e devolve a resposta bruta.
     *
     * @throws WflowNetworkError Em caso de falha de conexão, DNS, TLS ou timeout.
     */
    public function send(HttpRequest $request): HttpResponse;
}
