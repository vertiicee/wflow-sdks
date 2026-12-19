<?php

declare(strict_types=1);

namespace Vertiice\Wflow\Tests;

use Vertiice\Wflow\Http\HttpRequest;
use Vertiice\Wflow\Http\HttpResponse;
use Vertiice\Wflow\Http\HttpTransportInterface;

/** Transporte em memória: devolve respostas enfileiradas e guarda as requisições recebidas. */
final class FakeTransport implements HttpTransportInterface
{
    /** @var list<HttpRequest> */
    public array $requests = [];

    /** @param list<HttpResponse> $responses */
    public function __construct(private array $responses)
    {
    }

    public static function json(int $status, mixed $body, array $headers = []): HttpResponse
    {
        return new HttpResponse($status, $headers + ['content-type' => 'application/json'], json_encode($body, JSON_THROW_ON_ERROR));
    }

    public function send(HttpRequest $request): HttpResponse
    {
        $this->requests[] = $request;
        if ($this->responses === []) {
            throw new \LogicException('Nenhuma resposta enfileirada para ' . $request->method . ' ' . $request->url);
        }
        return array_shift($this->responses);
    }

    public function header(int $i, string $name): ?string
    {
        foreach ($this->requests[$i]->headers as $k => $v) {
            if (strcasecmp((string) $k, $name) === 0) {
                return $v;
            }
        }
        return null;
    }
}
