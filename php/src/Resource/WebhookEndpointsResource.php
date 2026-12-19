<?php

declare(strict_types=1);

namespace Vertiice\Wflow\Resource;

/**
 * Administração de endpoints de webhooks outbound e entregas (`/api/v1/webhooks`).
 */
final class WebhookEndpointsResource extends AbstractResource
{
    /**
     * Lista os endpoints de webhook outbound do tenant (`GET /api/v1/webhooks/endpoints`).
     *
     * @return list<array<string, mixed>> Lista de `EndpointView`.
     */
    public function list(): array
    {
        /** @var list<array<string, mixed>> */
        return $this->expectArray(
            $this->client->request('GET', '/api/v1/webhooks/endpoints')
        );
    }

    /**
     * Cadastra um novo endpoint de webhook outbound e devolve o segredo uma única vez (`POST /api/v1/webhooks/endpoints`).
     *
     * @param array<string, mixed> $request Campos de `CreateEndpointRequest` (`url`, `description`, `events`).
     * @return array<string, mixed> `EndpointSecret` (`endpoint`, `secret`).
     */
    public function create(array $request, ?string $idempotencyKey = null): array
    {
        return $this->expectArray(
            $this->client->request(
                method: 'POST',
                path: '/api/v1/webhooks/endpoints',
                body: $request,
                idempotencyKey: $idempotencyKey,
            )
        );
    }

    /**
     * Atualiza parcialmente um endpoint de webhook (`PATCH /api/v1/webhooks/endpoints/{id}`).
     *
     * @param array<string, mixed> $request Campos de `UpdateEndpointRequest` (`url`, `description`, `events`, `active`).
     * @return array<string, mixed> `EndpointView`.
     */
    public function update(string $id, array $request): array
    {
        return $this->expectArray(
            $this->client->request(
                method: 'PATCH',
                path: '/api/v1/webhooks/endpoints/' . rawurlencode($id),
                body: $request,
            )
        );
    }

    /**
     * Remove um endpoint de webhook e seu histórico de entregas (`DELETE /api/v1/webhooks/endpoints/{id}`).
     *
     * @return array<string, mixed>|null
     */
    public function delete(string $id): ?array
    {
        return $this->optionalArray(
            $this->client->request('DELETE', '/api/v1/webhooks/endpoints/' . rawurlencode($id))
        );
    }

    /**
     * Rotaciona imediatamente o segredo HMAC do endpoint (`POST /api/v1/webhooks/endpoints/{id}/rotate-secret`).
     *
     * @return array<string, mixed> `EndpointSecret` (`endpoint`, `secret`).
     */
    public function rotateSecret(string $id, ?string $idempotencyKey = null): array
    {
        return $this->expectArray(
            $this->client->request(
                method: 'POST',
                path: '/api/v1/webhooks/endpoints/' . rawurlencode($id) . '/rotate-secret',
                idempotencyKey: $idempotencyKey,
            )
        );
    }

    /**
     * Envia um evento `webhook.test` para o endpoint (`POST /api/v1/webhooks/endpoints/{id}/test`).
     *
     * @return array<string, mixed> `TestEventResponse` (`eventId`).
     */
    public function test(string $id, ?string $idempotencyKey = null): array
    {
        return $this->expectArray(
            $this->client->request(
                method: 'POST',
                path: '/api/v1/webhooks/endpoints/' . rawurlencode($id) . '/test',
                idempotencyKey: $idempotencyKey,
            )
        );
    }

    /**
     * Lista as últimas 50 entregas de um endpoint (`GET /api/v1/webhooks/endpoints/{id}/deliveries`).
     *
     * @param array<string, mixed>|string|null $params Array `['status' => 'DEAD']` ou string de status opcional.
     * @return list<array<string, mixed>> Lista de `DeliveryView`.
     */
    public function deliveries(string $id, array|string|null $params = []): array
    {
        $query = [];
        if (is_string($params) && trim($params) !== '') {
            $query = ['status' => trim($params)];
        } elseif (is_array($params)) {
            $query = $params;
        }

        /** @var list<array<string, mixed>> */
        return $this->expectArray(
            $this->client->request(
                method: 'GET',
                path: '/api/v1/webhooks/endpoints/' . rawurlencode($id) . '/deliveries',
                query: $query,
            )
        );
    }

    /**
     * Reenvia uma entrega com falha (dead-letter) (`POST /api/v1/webhooks/deliveries/{deliveryId}/redeliver`).
     *
     * @return array<string, mixed> `DeliveryView`.
     */
    public function redeliver(string $deliveryId, ?string $idempotencyKey = null): array
    {
        return $this->expectArray(
            $this->client->request(
                method: 'POST',
                path: '/api/v1/webhooks/deliveries/' . rawurlencode($deliveryId) . '/redeliver',
                idempotencyKey: $idempotencyKey,
            )
        );
    }
}
