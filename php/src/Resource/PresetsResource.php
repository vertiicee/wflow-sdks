<?php

declare(strict_types=1);

namespace Vertiice\Wflow\Resource;

/**
 * Modelos rápidos internos de mensagem (`/api/v1/message-presets`).
 */
final class PresetsResource extends AbstractResource
{
    /**
     * Lista modelos rápidos paginados (`GET /api/v1/message-presets`).
     *
     * @param array<string, mixed> $params Filtros opcionais: `q`, `kind`, `tag`, `page`, `size`.
     * @return array<string, mixed> `MessagePresetPageResponse`.
     */
    public function list(array $params = []): array
    {
        return $this->expectArray(
            $this->client->request('GET', '/api/v1/message-presets', query: $params)
        );
    }

    /**
     * Detalha um modelo rápido pelo UUID (`GET /api/v1/message-presets/{id}`).
     *
     * @return array<string, mixed> `MessagePresetResponse`.
     */
    public function get(string $id): array
    {
        return $this->expectArray(
            $this->client->request('GET', '/api/v1/message-presets/' . rawurlencode($id))
        );
    }

    /**
     * Cria um modelo rápido (`POST /api/v1/message-presets`).
     *
     * @param array<string, mixed> $request Campos de `MessagePresetRequest` (`name`, `description`, `kind`, `payload`, `tags`).
     * @return array<string, mixed> `MessagePresetResponse`.
     */
    public function create(array $request, ?string $idempotencyKey = null): array
    {
        return $this->expectArray(
            $this->client->request(
                method: 'POST',
                path: '/api/v1/message-presets',
                body: $request,
                idempotencyKey: $idempotencyKey,
            )
        );
    }

    /**
     * Atualiza um modelo rápido (`PUT /api/v1/message-presets/{id}`).
     *
     * @param array<string, mixed> $request Campos de `MessagePresetRequest`.
     * @return array<string, mixed> `MessagePresetResponse`.
     */
    public function update(string $id, array $request): array
    {
        return $this->expectArray(
            $this->client->request(
                method: 'PUT',
                path: '/api/v1/message-presets/' . rawurlencode($id),
                body: $request,
            )
        );
    }

    /**
     * Remove um modelo rápido (`DELETE /api/v1/message-presets/{id}`).
     *
     * @return array<string, mixed>|null
     */
    public function delete(string $id): ?array
    {
        return $this->optionalArray(
            $this->client->request('DELETE', '/api/v1/message-presets/' . rawurlencode($id))
        );
    }

    /**
     * Duplica um modelo rápido existente (`POST /api/v1/message-presets/{id}/duplicate`).
     *
     * @return array<string, mixed> `MessagePresetResponse`.
     */
    public function duplicate(string $id, ?string $idempotencyKey = null): array
    {
        return $this->expectArray(
            $this->client->request(
                method: 'POST',
                path: '/api/v1/message-presets/' . rawurlencode($id) . '/duplicate',
                idempotencyKey: $idempotencyKey,
            )
        );
    }
}
