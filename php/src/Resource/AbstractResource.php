<?php

declare(strict_types=1);

namespace Vertiice\Wflow\Resource;

use InvalidArgumentException;
use SplFileInfo;
use Vertiice\Wflow\Exception\WflowException;
use Vertiice\Wflow\Wflow;

/**
 * Classe base para os grupos de recursos REST do cliente wflow.
 */
abstract class AbstractResource
{
    public function __construct(protected readonly Wflow $client)
    {
    }

    /**
     * @return array<mixed>
     */
    protected function expectArray(mixed $value): array
    {
        if (is_array($value)) {
            return $value;
        }

        if ($value === null) {
            return [];
        }

        throw new WflowException('Resposta inesperada da API do wflow: esperava-se um objeto ou lista JSON.');
    }

    /**
     * @return array<mixed>|null
     */
    protected function optionalArray(mixed $value): ?array
    {
        if ($value === null) {
            return null;
        }

        if (is_array($value)) {
            return $value;
        }

        return null;
    }

    /**
     * Lê bytes a partir de uma string (bytes brutos ou caminho de arquivo existente),
     * de um {@see SplFileInfo} ou de um stream `resource`.
     *
     * @return array{bytes: string, detectedFileName: string|null}
     */
    protected static function readBinaryInput(mixed $input): array
    {
        if (is_resource($input)) {
            $contents = stream_get_contents($input);
            if ($contents === false) {
                throw new WflowException('Não foi possível ler os bytes do stream informado.');
            }

            $meta = stream_get_meta_data($input);
            $uri = isset($meta['uri']) && is_string($meta['uri']) && $meta['uri'] !== 'php://temp' && $meta['uri'] !== 'php://memory'
                ? basename($meta['uri'])
                : null;

            return ['bytes' => $contents, 'detectedFileName' => $uri];
        }

        if ($input instanceof SplFileInfo) {
            $path = $input->getPathname();
            if (!is_file($path) || !is_readable($path)) {
                throw new InvalidArgumentException(sprintf('Arquivo não encontrado ou sem permissão de leitura: %s', $path));
            }

            $contents = file_get_contents($path);
            if ($contents === false) {
                throw new WflowException(sprintf('Falha ao ler o arquivo: %s', $path));
            }

            return ['bytes' => $contents, 'detectedFileName' => $input->getBasename()];
        }

        if (is_string($input)) {
            if ($input !== '' && !str_contains($input, "\0") && strlen($input) <= PHP_MAXPATHLEN && @is_file($input)) {
                if (!is_readable($input)) {
                    throw new InvalidArgumentException(sprintf('Arquivo sem permissão de leitura: %s', $input));
                }

                $contents = file_get_contents($input);
                if ($contents === false) {
                    throw new WflowException(sprintf('Falha ao ler o arquivo: %s', $input));
                }

                return ['bytes' => $contents, 'detectedFileName' => basename($input)];
            }

            return ['bytes' => $input, 'detectedFileName' => null];
        }

        throw new InvalidArgumentException(
            'Entrada inválida: informe os bytes em string, o caminho de um arquivo existente, um SplFileInfo ou um stream resource.'
        );
    }
}
