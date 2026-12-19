<?php

declare(strict_types=1);

namespace Vertiice\Wflow\Resource;

/**
 * Agendamento de mensagens futuras (`/api/v1/schedules`).
 */
final class SchedulesResource extends AbstractResource
{
    /**
     * Lista todos os agendamentos de mensagens (`GET /api/v1/schedules`).
     *
     * @param array<string, mixed> $params Parâmetros de consulta opcionais.
     * @return list<array<string, mixed>> Lista de `ScheduleResponse`.
     */
    public function list(array $params = []): array
    {
        /** @var list<array<string, mixed>> */
        return $this->expectArray(
            $this->client->request('GET', '/api/v1/schedules', query: $params)
        );
    }

    /**
     * Cria um novo agendamento de mensagem (`POST /api/v1/schedules`).
     *
     * @param array<string, mixed> $request Campos de `ScheduleRequest` (`message`, `scheduledAt`, `campaignTag`).
     * @return array<string, mixed> `ScheduleResponse`.
     */
    public function create(array $request, ?string $idempotencyKey = null): array
    {
        return $this->expectArray(
            $this->client->request(
                method: 'POST',
                path: '/api/v1/schedules',
                body: $request,
                idempotencyKey: $idempotencyKey,
            )
        );
    }

    /**
     * Cancela um agendamento pendente (`DELETE /api/v1/schedules/{id}`).
     *
     * @return array<string, mixed>|null
     */
    public function delete(int|string $id): ?array
    {
        return $this->optionalArray(
            $this->client->request('DELETE', '/api/v1/schedules/' . rawurlencode((string) $id))
        );
    }
}
