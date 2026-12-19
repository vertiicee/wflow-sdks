<?php

declare(strict_types=1);

namespace Vertiice\Wflow\Resource;

use Vertiice\Wflow\Exception\WflowException;

/**
 * Gestão de contatos, tags e importação/exportação CSV (`/api/v1/contacts`).
 */
final class ContactsResource extends AbstractResource
{
    /**
     * Lista contatos paginados com filtro opcional (`GET /api/v1/contacts`).
     *
     * @param array<string, mixed> $params Filtros opcionais: `page`, `size`, `query`.
     * @return array<string, mixed> `PageContactDto`.
     */
    public function list(array $params = []): array
    {
        return $this->expectArray(
            $this->client->request('GET', '/api/v1/contacts', query: $params)
        );
    }

    /**
     * Cria ou atualiza um contato (`POST /api/v1/contacts`).
     *
     * @param array<string, mixed> $request Campos de `ContactDto` (`name`, `phone`, `email`, `tags`, `customAttributesJson`, `optIn`).
     * @return array<string, mixed> `ContactDto`.
     */
    public function create(array $request, ?string $idempotencyKey = null): array
    {
        return $this->expectArray(
            $this->client->request(
                method: 'POST',
                path: '/api/v1/contacts',
                body: $request,
                idempotencyKey: $idempotencyKey,
            )
        );
    }

    /**
     * Exclui um contato pelo identificador (`DELETE /api/v1/contacts/{id}`).
     *
     * @return array<string, mixed>|null
     */
    public function delete(int|string $id): ?array
    {
        return $this->optionalArray(
            $this->client->request('DELETE', '/api/v1/contacts/' . rawurlencode((string) $id))
        );
    }

    /**
     * Lista todas as tags e segmentos cadastrados (`GET /api/v1/contacts/tags`).
     *
     * @return list<string>
     */
    public function tags(): array
    {
        /** @var list<string> */
        return $this->expectArray(
            $this->client->request('GET', '/api/v1/contacts/tags')
        );
    }

    /**
     * Importa contatos via planilha CSV em `multipart/form-data` (`POST /api/v1/contacts/import`).
     *
     * @param mixed $csvBytesOrPath Conteúdo CSV em string, caminho de arquivo local existente, `SplFileInfo` ou stream `resource`.
     * @param string $fileName Nome do arquivo enviado no multipart (padrão: `contacts.csv`).
     * @return array<string, mixed> `ContactImportResult`.
     */
    public function importCsv(
        mixed $csvBytesOrPath,
        string $fileName = 'contacts.csv',
        ?string $idempotencyKey = null,
    ): array {
        ['bytes' => $csvBytes, 'detectedFileName' => $detectedName] = self::readBinaryInput($csvBytesOrPath);

        $effectiveFileName = ($fileName === 'contacts.csv' && $detectedName !== null && $detectedName !== '')
            ? $detectedName
            : $fileName;
        $safeFileName = str_replace(['"', "\r", "\n"], '', $effectiveFileName);
        if ($safeFileName === '') {
            $safeFileName = 'contacts.csv';
        }

        $boundary = '----WflowSdkBoundary' . bin2hex(random_bytes(16));
        $multipartBody = "--{$boundary}\r\n"
            . "Content-Disposition: form-data; name=\"file\"; filename=\"{$safeFileName}\"\r\n"
            . "Content-Type: text/csv\r\n\r\n"
            . $csvBytes . "\r\n"
            . "--{$boundary}--\r\n";

        $response = $this->client->requestRaw(
            method: 'POST',
            path: '/api/v1/contacts/import',
            rawBody: $multipartBody,
            headers: [
                'Content-Type' => 'multipart/form-data; boundary=' . $boundary,
            ],
            idempotencyKey: $idempotencyKey,
        );

        $decoded = json_decode($response->body, true);
        if (!is_array($decoded)) {
            throw new WflowException('Resposta JSON inválida ao importar contatos via CSV.');
        }

        return $decoded;
    }

    /**
     * Exporta todos os contatos do tenant em formato CSV (`GET /api/v1/contacts/export`).
     */
    public function export(): string
    {
        $response = $this->client->requestRaw(
            method: 'GET',
            path: '/api/v1/contacts/export',
            headers: [
                'Accept' => 'text/csv, application/json, */*',
            ],
        );

        return $response->body;
    }
}
