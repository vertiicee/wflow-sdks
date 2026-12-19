<?php

declare(strict_types=1);

namespace Vertiice\Wflow\Resource;

/**
 * Consulta de conversas e histórico de mensagens por telefone (`/api/v1/conversations`).
 */
final class ConversationsResource extends AbstractResource
{
    /**
     * Lista conversas ordenadas da mais recente para a mais antiga (`GET /api/v1/conversations`).
     *
     * @param array<string, mixed> $params Filtros opcionais: `before`, `q`, `businessPhoneId`, `limit`.
     * @return array<string, mixed> `ConversationPage` (`items`, `nextCursor`).
     */
    public function list(array $params = []): array
    {
        return $this->expectArray(
            $this->client->request('GET', '/api/v1/conversations', query: $params)
        );
    }

    /**
     * Obtém as mensagens de uma conversa específica (`GET /api/v1/conversations/{phone}/messages`).
     *
     * @param string $phone Telefone E.164 apenas dígitos (`\d{8,20}`).
     * @param array<string, mixed> $params Filtros opcionais: `before`, `businessPhoneId`, `limit`.
     * @return array<string, mixed> `MessagePage` (`items`, `nextCursor`).
     */
    public function messages(string $phone, array $params = []): array
    {
        return $this->expectArray(
            $this->client->request(
                method: 'GET',
                path: '/api/v1/conversations/' . rawurlencode($phone) . '/messages',
                query: $params,
            )
        );
    }
}
