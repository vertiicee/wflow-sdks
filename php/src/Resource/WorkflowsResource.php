<?php

declare(strict_types=1);

namespace Vertiice\Wflow\Resource;

/**
 * Orquestrador de fluxos de automação (`/api/v1/orchestrator`).
 */
final class WorkflowsResource extends AbstractResource
{
    /**
     * Lista os fluxos de automação do tenant (`GET /api/v1/orchestrator/workflows`).
     *
     * @param array<string, mixed> $params Parâmetros de consulta opcionais.
     * @return list<array<string, mixed>> Lista de `Workflow`.
     */
    public function list(array $params = []): array
    {
        /** @var list<array<string, mixed>> */
        return $this->expectArray(
            $this->client->request('GET', '/api/v1/orchestrator/workflows', query: $params)
        );
    }

    /**
     * Cria (sem `id`) ou atualiza (com `id`) um fluxo (`POST /api/v1/orchestrator/workflows`).
     *
     * @param array<string, mixed> $request Campos de `WorkflowRequest`.
     * @return array<string, mixed> `Workflow`.
     */
    public function create(array $request, ?string $idempotencyKey = null): array
    {
        return $this->expectArray(
            $this->client->request(
                method: 'POST',
                path: '/api/v1/orchestrator/workflows',
                body: $request,
                idempotencyKey: $idempotencyKey,
            )
        );
    }

    /**
     * Valida a estrutura de um fluxo sem persistir (`POST /api/v1/orchestrator/workflows/validate`).
     *
     * @param array<string, mixed> $request Campos de `WorkflowRequest`.
     * @return array<string, mixed> `WorkflowValidationResponse` (`valid`, `errors`).
     */
    public function validate(array $request): array
    {
        return $this->expectArray(
            $this->client->request(
                method: 'POST',
                path: '/api/v1/orchestrator/workflows/validate',
                body: $request,
            )
        );
    }

    /**
     * Simula a execução a seco de um fluxo sem efeitos externos (`POST /api/v1/orchestrator/workflows/test`).
     *
     * @param array<string, mixed> $request Campos de `WorkflowTestRequest` (`workflow`, `payload`).
     * @return array<string, mixed> `WorkflowTestResponse` (`trace`, `errors`).
     */
    public function test(array $request): array
    {
        return $this->expectArray(
            $this->client->request(
                method: 'POST',
                path: '/api/v1/orchestrator/workflows/test',
                body: $request,
            )
        );
    }

    /**
     * Alterna o estado ativo/inativo de um fluxo (`POST /api/v1/orchestrator/workflows/{id}/toggle`).
     *
     * @return array<string, mixed> `Workflow`.
     */
    public function toggle(int|string $id, ?string $idempotencyKey = null): array
    {
        return $this->expectArray(
            $this->client->request(
                method: 'POST',
                path: '/api/v1/orchestrator/workflows/' . rawurlencode((string) $id) . '/toggle',
                idempotencyKey: $idempotencyKey,
            )
        );
    }

    /**
     * Exclui um fluxo e suas execuções (`DELETE /api/v1/orchestrator/workflows/{id}`).
     *
     * @return array<string, mixed>|null
     */
    public function delete(int|string $id): ?array
    {
        return $this->optionalArray(
            $this->client->request('DELETE', '/api/v1/orchestrator/workflows/' . rawurlencode((string) $id))
        );
    }

    /**
     * Lista o histórico de execuções recentes dos fluxos (`GET /api/v1/orchestrator/executions`).
     *
     * @param array<string, mixed> $params Parâmetros de consulta opcionais.
     * @return list<array<string, mixed>> Lista de `WorkflowExecution`.
     */
    public function executions(array $params = []): array
    {
        /** @var list<array<string, mixed>> */
        return $this->expectArray(
            $this->client->request('GET', '/api/v1/orchestrator/executions', query: $params)
        );
    }

    /**
     * Obtém o catálogo de gatilhos, blocos e limites do orquestrador (`GET /api/v1/orchestrator/catalog`).
     *
     * @return array<string, mixed> `WorkflowCatalogResponse`.
     */
    public function catalog(): array
    {
        return $this->expectArray(
            $this->client->request('GET', '/api/v1/orchestrator/catalog')
        );
    }

    /**
     * Obtém os modelos prontos (recipes) de fluxos v2 (`GET /api/v1/orchestrator/recipes`).
     *
     * @return list<array<string, mixed>> Lista de `WorkflowRecipeResponse`.
     */
    public function recipes(): array
    {
        /** @var list<array<string, mixed>> */
        return $this->expectArray(
            $this->client->request('GET', '/api/v1/orchestrator/recipes')
        );
    }
}
