<?php

declare(strict_types=1);

namespace Vertiice\Wflow\Resource;

use stdClass;

/**
 * Templates oficiais da WhatsApp Business Account (`/api/v1/templates`).
 */
final class TemplatesResource extends AbstractResource
{
    /**
     * Lista templates oficiais sincronizados (`GET /api/v1/templates`).
     *
     * @param array<string, mixed> $params Filtros opcionais: `integrationId`, `status`, `category`, `language`, `query`.
     * @return list<array<string, mixed>> Lista de `MessageTemplateResponse`.
     */
    public function list(array $params = []): array
    {
        /** @var list<array<string, mixed>> */
        return $this->expectArray(
            $this->client->request('GET', '/api/v1/templates', query: $params)
        );
    }

    /**
     * Detalha um template oficial pelo UUID (`GET /api/v1/templates/{id}`).
     *
     * @return array<string, mixed> `MessageTemplateResponse`.
     */
    public function get(string $id): array
    {
        return $this->expectArray(
            $this->client->request('GET', '/api/v1/templates/' . rawurlencode($id))
        );
    }

    /**
     * Cria um template oficial na Meta (`POST /api/v1/templates`).
     *
     * @param array<string, mixed> $request Campos de `TemplateDraft`.
     * @return array<string, mixed> `MessageTemplateResponse`.
     */
    public function create(array $request, ?string $idempotencyKey = null): array
    {
        return $this->expectArray(
            $this->client->request(
                method: 'POST',
                path: '/api/v1/templates',
                body: $request,
                idempotencyKey: $idempotencyKey,
            )
        );
    }

    /**
     * Edita um template oficial existente (`PUT /api/v1/templates/{id}`).
     *
     * @param array<string, mixed> $request Campos de `TemplateDraft`.
     * @return array<string, mixed> `MessageTemplateResponse`.
     */
    public function update(string $id, array $request): array
    {
        return $this->expectArray(
            $this->client->request(
                method: 'PUT',
                path: '/api/v1/templates/' . rawurlencode($id),
                body: $request,
            )
        );
    }

    /**
     * Exclui um template oficial na Meta e no espelho local (`DELETE /api/v1/templates/{id}`).
     *
     * @return array<string, mixed>|null
     */
    public function delete(string $id): ?array
    {
        return $this->optionalArray(
            $this->client->request('DELETE', '/api/v1/templates/' . rawurlencode($id))
        );
    }

    /**
     * Dispara a sincronização assíncrona de templates com a Meta (`POST /api/v1/templates/sync`).
     *
     * @param array<string, mixed>|string|null $params UUID `integrationId` opcional ou array `['integrationId' => '...']`.
     * @return array<string, mixed> `SyncTemplatesResponse` (`enqueuedCount`, `jobs`).
     */
    public function sync(array|string|null $params = null, ?string $idempotencyKey = null): array
    {
        $query = [];
        $body = new stdClass();

        if (is_string($params) && trim($params) !== '') {
            $integrationId = trim($params);
            $query = ['integrationId' => $integrationId];
            $body = ['integrationId' => $integrationId];
        } elseif (is_array($params) && $params !== []) {
            if (isset($params['integrationId']) && is_string($params['integrationId']) && trim($params['integrationId']) !== '') {
                $query = ['integrationId' => trim($params['integrationId'])];
            }
            $body = $params;
        }

        return $this->expectArray(
            $this->client->request(
                method: 'POST',
                path: '/api/v1/templates/sync',
                body: $body,
                query: $query,
                idempotencyKey: $idempotencyKey,
            )
        );
    }
}
