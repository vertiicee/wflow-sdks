<?php

declare(strict_types=1);

namespace Vertiice\Wflow\Resource;

/**
 * Envio simplificado de mensagens e consulta de logs (`/api/v1/messages`).
 */
final class MessagesResource extends AbstractResource
{
    /**
     * Envia uma mensagem de texto, mídia, anexo, botões, lista ou template (`POST /api/v1/messages/send`).
     *
     * Aceita `$idempotencyKey` opcional como argumento ou na chave `idempotencyKey` de `$request`
     * (enviada exclusivamente no cabeçalho `Idempotency-Key`, habilitando retry seguro).
     *
     * @param array<string, mixed> $request Campos de `SendFriendlyMessageRequest`.
     * @param string|null $idempotencyKey Chave de idempotência opcional.
     * @return array<string, mixed> `SendFriendlyMessageResponse`
     */
    public function send(array $request, ?string $idempotencyKey = null): array
    {
        $payload = $request;
        $effectiveKey = $idempotencyKey;

        if (array_key_exists('idempotencyKey', $payload)) {
            if ($effectiveKey === null && is_string($payload['idempotencyKey'])) {
                $effectiveKey = $payload['idempotencyKey'];
            }
            unset($payload['idempotencyKey']);
        }

        return $this->expectArray(
            $this->client->request(
                method: 'POST',
                path: '/api/v1/messages/send',
                body: $payload,
                idempotencyKey: $effectiveKey,
            )
        );
    }

    /**
     * Lista o histórico de mensagens enviadas e recebidas (`GET /api/v1/messages/logs`).
     *
     * @param array<string, mixed> $params Filtros opcionais: `page`, `size`, `campaignId`, `phone`.
     * @return list<array<string, mixed>> Lista de `MessageLog`.
     */
    public function logs(array $params = []): array
    {
        /** @var list<array<string, mixed>> */
        return $this->expectArray(
            $this->client->request('GET', '/api/v1/messages/logs', query: $params)
        );
    }
}
