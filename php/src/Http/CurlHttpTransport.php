<?php

declare(strict_types=1);

namespace Vertiice\Wflow\Http;

use Vertiice\Wflow\Exception\WflowNetworkError;

/**
 * Transporte HTTP padrão baseado exclusivamente em ext-curl,
 * compatível com hospedagens compartilhadas sem dependências externas.
 */
final class CurlHttpTransport implements HttpTransportInterface
{
    public function send(HttpRequest $request): HttpResponse
    {
        $ch = curl_init($request->url);
        if ($ch === false) {
            throw new WflowNetworkError('Não foi possível inicializar a sessão cURL.');
        }

        $responseHeaders = [];
        $formattedHeaders = ['Expect:'];
        $hasContentType = false;

        foreach ($request->headers as $name => $value) {
            if (strtolower($name) === 'content-type') {
                $hasContentType = true;
            }
            $formattedHeaders[] = $name . ': ' . $value;
        }

        if ($request->body !== null && !$hasContentType) {
            // Evita que o libcurl injete Content-Type: application/x-www-form-urlencoded por conta própria.
            $formattedHeaders[] = 'Content-Type:';
        }

        $timeoutMs = max(1, (int) round($request->timeoutSeconds * 1000));
        $connectTimeoutMs = min($timeoutMs, 10000);

        $method = strtoupper($request->method);

        $options = [
            CURLOPT_CUSTOMREQUEST => $method,
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_FOLLOWLOCATION => false,
            CURLOPT_HTTPHEADER => $formattedHeaders,
            CURLOPT_TIMEOUT_MS => $timeoutMs,
            CURLOPT_CONNECTTIMEOUT_MS => $connectTimeoutMs,
            CURLOPT_NOSIGNAL => true,
            CURLOPT_HEADERFUNCTION => static function ($curl, string $headerLine) use (&$responseHeaders): int {
                $length = strlen($headerLine);
                $trimmed = trim($headerLine);

                if ($trimmed === '') {
                    return $length;
                }

                if (str_starts_with($trimmed, 'HTTP/')) {
                    // Reinicia os cabeçalhos a cada bloco de status (ex.: 100 Continue seguido da resposta final).
                    $responseHeaders = [];
                    return $length;
                }

                $separatorPos = strpos($trimmed, ':');
                if ($separatorPos !== false) {
                    $name = trim(substr($trimmed, 0, $separatorPos));
                    $value = trim(substr($trimmed, $separatorPos + 1));
                    if ($name !== '') {
                        $responseHeaders[$name] = $value;
                    }
                }

                return $length;
            },
        ];

        if ($method === 'HEAD') {
            $options[CURLOPT_NOBODY] = true;
        } elseif ($request->body !== null) {
            $options[CURLOPT_POSTFIELDS] = $request->body;
        }

        curl_setopt_array($ch, $options);

        $rawBody = curl_exec($ch);
        $errno = curl_errno($ch);
        $error = curl_error($ch);
        $statusCode = (int) curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
        curl_close($ch);

        if ($rawBody === false || $errno !== 0) {
            throw new WflowNetworkError(
                sprintf('Falha de rede ao comunicar com %s (cURL #%d): %s', $this->sanitizeUrl($request->url), $errno, $error),
                $errno
            );
        }

        return new HttpResponse($statusCode, $responseHeaders, (string) $rawBody);
    }

    /**
     * Remove credenciais ou query strings sensíveis antes de compor mensagens de erro de rede.
     */
    private function sanitizeUrl(string $url): string
    {
        $parts = parse_url($url);
        if ($parts === false || !isset($parts['host'])) {
            return 'destino remoto';
        }

        $scheme = $parts['scheme'] ?? 'https';
        $host = $parts['host'];
        $port = isset($parts['port']) ? ':' . $parts['port'] : '';
        $path = $parts['path'] ?? '';

        return sprintf('%s://%s%s%s', $scheme, $host, $port, $path);
    }
}
