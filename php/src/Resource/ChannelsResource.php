<?php

declare(strict_types=1);

namespace Vertiice\Wflow\Resource;

/**
 * Estado dos canais Meta, integrações e números conectados (`/api/v1/channels/meta`).
 */
final class ChannelsResource extends AbstractResource
{
    /**
     * Obtém o resumo do estado dos canais do tenant (`GET /api/v1/channels/meta/status`).
     *
     * @return array<string, mixed> `ChannelStatusResponse`.
     */
    public function status(): array
    {
        return $this->expectArray(
            $this->client->request('GET', '/api/v1/channels/meta/status')
        );
    }

    /**
     * Lista as integrações Meta do tenant sem segredos (`GET /api/v1/channels/meta/integrations`).
     *
     * @return list<array<string, mixed>> Lista de `MetaIntegrationResponse`.
     */
    public function integrations(): array
    {
        /** @var list<array<string, mixed>> */
        return $this->expectArray(
            $this->client->request('GET', '/api/v1/channels/meta/integrations')
        );
    }

    /**
     * Lista os números de WhatsApp conectados do tenant (`GET /api/v1/channels/meta/phone-numbers`).
     *
     * @param array<string, mixed>|string|null $params Array `['integrationId' => '...']` ou UUID `integrationId` opcional.
     * @return list<array<string, mixed>> Lista de `PhoneNumberResponse`.
     */
    public function phoneNumbers(array|string|null $params = []): array
    {
        $query = [];
        if (is_string($params) && trim($params) !== '') {
            $query = ['integrationId' => trim($params)];
        } elseif (is_array($params)) {
            $query = $params;
        }

        /** @var list<array<string, mixed>> */
        return $this->expectArray(
            $this->client->request('GET', '/api/v1/channels/meta/phone-numbers', query: $query)
        );
    }
}
