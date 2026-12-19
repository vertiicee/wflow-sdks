<?php

declare(strict_types=1);

namespace Vertiice\Wflow\Resource;

/**
 * Campanhas de envio em massa (`/api/v1/campaigns`).
 */
final class CampaignsResource extends AbstractResource
{
    /**
     * Lista todas as campanhas do tenant (`GET /api/v1/campaigns`).
     *
     * @param array<string, mixed> $params Parâmetros de consulta opcionais.
     * @return list<array<string, mixed>> Lista de `CampaignResponse`.
     */
    public function list(array $params = []): array
    {
        /** @var list<array<string, mixed>> */
        return $this->expectArray(
            $this->client->request('GET', '/api/v1/campaigns', query: $params)
        );
    }

    /**
     * Obtém os detalhes de uma campanha específica (`GET /api/v1/campaigns/{id}`).
     *
     * @return array<string, mixed> `CampaignResponse`.
     */
    public function get(int|string $id): array
    {
        return $this->expectArray(
            $this->client->request('GET', '/api/v1/campaigns/' . rawurlencode((string) $id))
        );
    }

    /**
     * Cria e inicia (ou agenda) uma campanha em massa (`POST /api/v1/campaigns`).
     *
     * @param array<string, mixed> $request Campos de `CampaignRequest`.
     * @return array<string, mixed> `CampaignResponse`.
     */
    public function create(array $request, ?string $idempotencyKey = null): array
    {
        return $this->expectArray(
            $this->client->request(
                method: 'POST',
                path: '/api/v1/campaigns',
                body: $request,
                idempotencyKey: $idempotencyKey,
            )
        );
    }

    /**
     * Pausa uma campanha em execução (`POST /api/v1/campaigns/{id}/pause`).
     *
     * @return array<string, mixed>|null
     */
    public function pause(int|string $id, ?string $idempotencyKey = null): ?array
    {
        return $this->optionalArray(
            $this->client->request(
                method: 'POST',
                path: '/api/v1/campaigns/' . rawurlencode((string) $id) . '/pause',
                idempotencyKey: $idempotencyKey,
            )
        );
    }

    /**
     * Retoma uma campanha pausada (`POST /api/v1/campaigns/{id}/resume`).
     *
     * @return array<string, mixed>|null
     */
    public function resume(int|string $id, ?string $idempotencyKey = null): ?array
    {
        return $this->optionalArray(
            $this->client->request(
                method: 'POST',
                path: '/api/v1/campaigns/' . rawurlencode((string) $id) . '/resume',
                idempotencyKey: $idempotencyKey,
            )
        );
    }

    /**
     * Cancela definitivamente uma campanha (`POST /api/v1/campaigns/{id}/cancel`).
     *
     * @return array<string, mixed>|null
     */
    public function cancel(int|string $id, ?string $idempotencyKey = null): ?array
    {
        return $this->optionalArray(
            $this->client->request(
                method: 'POST',
                path: '/api/v1/campaigns/' . rawurlencode((string) $id) . '/cancel',
                idempotencyKey: $idempotencyKey,
            )
        );
    }
}
