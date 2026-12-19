<?php

declare(strict_types=1);

namespace Vertiice\Wflow\Resource;

use InvalidArgumentException;
use Vertiice\Wflow\Exception\WflowException;

/**
 * Biblioteca de mídia e fluxo completo de upload em 3 etapas (`/api/v1/media`).
 */
final class MediaResource extends AbstractResource
{
    /**
     * Retorna tipos MIME e tamanhos máximos aceitos pela WhatsApp Cloud API (`GET /api/v1/media/policy`).
     *
     * @return list<array<string, mixed>> Lista de `MediaPolicyItem`.
     */
    public function policy(): array
    {
        /** @var list<array<string, mixed>> */
        return $this->expectArray(
            $this->client->request('GET', '/api/v1/media/policy')
        );
    }

    /**
     * Lista mídias prontas (READY) do tenant (`GET /api/v1/media`).
     *
     * @param array<string, mixed> $params Filtros opcionais: `kind`, `page`, `size`.
     * @return array<string, mixed> `PageMediaAssetResponse`.
     */
    public function list(array $params = []): array
    {
        return $this->expectArray(
            $this->client->request('GET', '/api/v1/media', query: $params)
        );
    }

    /**
     * Remove uma mídia da biblioteca do tenant e do S3 (`DELETE /api/v1/media/{id}`).
     *
     * @return array<string, mixed>|null
     */
    public function delete(string $id): ?array
    {
        return $this->optionalArray(
            $this->client->request('DELETE', '/api/v1/media/' . rawurlencode($id))
        );
    }

    /**
     * Executa o fluxo completo de upload de mídia em 3 etapas:
     * 1. `POST /api/v1/media/uploads` para obter a URL PUT pré-assinada e os `uploadHeaders`;
     * 2. `PUT uploadUrl` direto ao S3/RustFS com os bytes, exatamente os `uploadHeaders` + `Content-Length`, sem `Authorization`;
     * 3. `POST /api/v1/media/{id}/complete` devolvendo o `MediaAssetResponse` final com `publicUrl`.
     *
     * @param mixed $fileOrBytes Bytes em string, caminho para arquivo local existente, `SplFileInfo` ou stream `resource`.
     * @param string $fileName Nome original do arquivo (ex.: `catalogo.pdf`).
     * @param string $mimeType Tipo MIME do arquivo (ex.: `application/pdf`, `image/png`).
     * @return array<string, mixed> `MediaAssetResponse` (`id`, `fileName`, `mimeType`, `sizeBytes`, `kind`, `publicUrl`, `createdAt`).
     */
    public function upload(mixed $fileOrBytes, string $fileName, string $mimeType): array
    {
        if (trim($fileName) === '') {
            throw new InvalidArgumentException('O nome do arquivo (fileName) é obrigatório para o upload de mídia.');
        }

        if (trim($mimeType) === '') {
            throw new InvalidArgumentException('O tipo MIME (mimeType) é obrigatório para o upload de mídia.');
        }

        ['bytes' => $bytes] = self::readBinaryInput($fileOrBytes);

        $uploadInit = $this->expectArray(
            $this->client->request('POST', '/api/v1/media/uploads', [
                'fileName' => $fileName,
                'mimeType' => $mimeType,
                'sizeBytes' => strlen($bytes),
            ])
        );

        $mediaId = isset($uploadInit['id']) && is_string($uploadInit['id']) ? $uploadInit['id'] : null;
        $uploadUrl = isset($uploadInit['uploadUrl']) && is_string($uploadInit['uploadUrl']) ? $uploadInit['uploadUrl'] : null;
        $uploadHeaders = isset($uploadInit['uploadHeaders']) && is_array($uploadInit['uploadHeaders'])
            ? $uploadInit['uploadHeaders']
            : [];

        if ($mediaId === null || $mediaId === '' || $uploadUrl === null || $uploadUrl === '') {
            throw new WflowException('Resposta inválida ao iniciar upload de mídia: id ou uploadUrl ausente.');
        }

        $this->client->uploadToPresignedUrl($uploadUrl, $bytes, $uploadHeaders);

        return $this->expectArray(
            $this->client->request('POST', '/api/v1/media/' . rawurlencode($mediaId) . '/complete')
        );
    }
}
