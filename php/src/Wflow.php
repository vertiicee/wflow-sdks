<?php

declare(strict_types=1);

namespace Vertiice\Wflow;

use Closure;
use InvalidArgumentException;
use JsonException;
use Stringable;
use Vertiice\Wflow\Exception\WflowApiError;
use Vertiice\Wflow\Exception\WflowException;
use Vertiice\Wflow\Exception\WflowNetworkError;
use Vertiice\Wflow\Http\CurlHttpTransport;
use Vertiice\Wflow\Http\HttpRequest;
use Vertiice\Wflow\Http\HttpResponse;
use Vertiice\Wflow\Http\HttpTransportInterface;
use Vertiice\Wflow\Resource\CampaignsResource;
use Vertiice\Wflow\Resource\ChannelsResource;
use Vertiice\Wflow\Resource\ContactsResource;
use Vertiice\Wflow\Resource\ConversationsResource;
use Vertiice\Wflow\Resource\MediaResource;
use Vertiice\Wflow\Resource\MessagesResource;
use Vertiice\Wflow\Resource\PresetsResource;
use Vertiice\Wflow\Resource\SchedulesResource;
use Vertiice\Wflow\Resource\TemplatesResource;
use Vertiice\Wflow\Resource\WebhookEndpointsResource;
use Vertiice\Wflow\Resource\WorkflowsResource;

/**
 * Cliente oficial em PHP para a API REST do wflow (WhatsApp Cloud API oficial).
 */
class Wflow implements Stringable
{
    public const VERSION = '0.1.0';
    public const DEFAULT_BASE_URL = 'https://wflow.vertiice.com';

    private const RETRYABLE_STATUS_CODES = [429, 502, 503, 504];
    private const IDEMPOTENT_METHODS = ['GET', 'DELETE', 'PUT', 'HEAD', 'OPTIONS'];
    private const BASE_BACKOFF_MS = 500;

    private string $apiKey;
    private string $baseUrl;
    private float $timeout;
    private int $maxRetries;
    private HttpTransportInterface $transport;
    private Closure $sleeper;

    public readonly MessagesResource $messages;
    public readonly ConversationsResource $conversations;
    public readonly SchedulesResource $schedules;
    public readonly MediaResource $media;
    public readonly ContactsResource $contacts;
    public readonly CampaignsResource $campaigns;
    public readonly TemplatesResource $templates;
    public readonly PresetsResource $presets;
    public readonly ChannelsResource $channels;
    public readonly WebhookEndpointsResource $webhookEndpoints;
    public readonly WorkflowsResource $workflows;

    /**
     * @param string $apiKey Chave de API do wflow (`wf_...`).
     * @param string $baseUrl URL base da API REST do wflow.
     * @param float $timeout Tempo limite por requisição em segundos (padrão: 30s).
     * @param int $maxRetries Número máximo de novas tentativas em erros transitórios (padrão: 2).
     * @param HttpTransportInterface|null $transport Transporte HTTP customizado (opcional, ex.: adaptador PSR-18).
     * @param Closure|null $sleeper Função de espera `fn(int $milliseconds): void` (opcional, útil em testes).
     */
    public function __construct(
        #[\SensitiveParameter]
        string $apiKey,
        string $baseUrl = self::DEFAULT_BASE_URL,
        float $timeout = 30.0,
        int $maxRetries = 2,
        ?HttpTransportInterface $transport = null,
        ?Closure $sleeper = null,
    ) {
        $trimmedKey = trim($apiKey);
        if ($trimmedKey === '') {
            throw new InvalidArgumentException('A chave de API (apiKey) do wflow não pode ser vazia.');
        }

        $trimmedBaseUrl = rtrim(trim($baseUrl), '/');
        if ($trimmedBaseUrl === '' || parse_url($trimmedBaseUrl, PHP_URL_HOST) === null) {
            throw new InvalidArgumentException('A URL base (baseUrl) do wflow é inválida.');
        }

        if ($timeout <= 0.0) {
            throw new InvalidArgumentException('O timeout deve ser maior que zero.');
        }

        if ($maxRetries < 0) {
            throw new InvalidArgumentException('O número máximo de tentativas (maxRetries) não pode ser negativo.');
        }

        $this->apiKey = $trimmedKey;
        $this->baseUrl = $trimmedBaseUrl;
        $this->timeout = $timeout;
        $this->maxRetries = $maxRetries;
        $this->transport = $transport ?? new CurlHttpTransport();
        $this->sleeper = $sleeper ?? static function (int $milliseconds): void {
            if ($milliseconds > 0) {
                usleep($milliseconds * 1000);
            }
        };

        $this->messages = new MessagesResource($this);
        $this->conversations = new ConversationsResource($this);
        $this->schedules = new SchedulesResource($this);
        $this->media = new MediaResource($this);
        $this->contacts = new ContactsResource($this);
        $this->campaigns = new CampaignsResource($this);
        $this->templates = new TemplatesResource($this);
        $this->presets = new PresetsResource($this);
        $this->channels = new ChannelsResource($this);
        $this->webhookEndpoints = new WebhookEndpointsResource($this);
        $this->workflows = new WorkflowsResource($this);
    }

    /**
     * Executa uma chamada autenticada para qualquer rota REST do contrato do wflow,
     * aplicando cabeçalhos padrão, tratamento de Problem Details e política de retries.
     *
     * @param string $method Método HTTP (GET, POST, PUT, PATCH, DELETE).
     * @param string $path Caminho relativo da rota (ex.: `/api/v1/webhooks/events`).
     * @param mixed $body Corpo JSON (array/objeto) ou null quando ausente.
     * @param array<string, mixed> $query Parâmetros de query string (valores null são omitidos).
     * @param array<string, string> $headers Cabeçalhos adicionais opcionais.
     * @param string|null $idempotencyKey Chave de idempotência opcional (habilita retry seguro em POST).
     */
    public function request(
        string $method,
        string $path,
        mixed $body = null,
        array $query = [],
        array $headers = [],
        ?string $idempotencyKey = null,
    ): mixed {
        $rawBody = null;
        $mergedHeaders = $headers;

        if ($body !== null) {
            try {
                $rawBody = json_encode(
                    $body,
                    JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR
                );
            } catch (JsonException $e) {
                throw new InvalidArgumentException('Não foi possível serializar o corpo da requisição em JSON: ' . $e->getMessage(), 0, $e);
            }

            if (!$this->hasHeader($mergedHeaders, 'Content-Type')) {
                $mergedHeaders['Content-Type'] = 'application/json';
            }
        }

        $response = $this->requestRaw($method, $path, $rawBody, $query, $mergedHeaders, $idempotencyKey);

        if ($response->statusCode === 204 || trim($response->body) === '') {
            return null;
        }

        $decoded = json_decode($response->body, true);
        if (json_last_error() === JSON_ERROR_NONE) {
            return $decoded;
        }

        $contentType = strtolower($response->header('content-type') ?? '');
        if (str_contains($contentType, 'json')) {
            throw new WflowException('A API do wflow retornou um corpo JSON inválido.');
        }

        return $response->body;
    }

    /**
     * Executa uma chamada autenticada com corpo bruto (ex.: multipart/form-data ou download de CSV),
     * preservando tratamento de erros RFC 9457 e retries.
     *
     * @internal Usado pelos recursos internos do SDK.
     *
     * @param array<string, mixed> $query
     * @param array<string, string> $headers
     */
    public function requestRaw(
        string $method,
        string $path,
        ?string $rawBody = null,
        array $query = [],
        array $headers = [],
        ?string $idempotencyKey = null,
    ): HttpResponse {
        $upperMethod = strtoupper(trim($method));
        $url = $this->buildApiUrl($path, $query);

        $requestHeaders = [
            'Authorization' => 'Bearer ' . $this->apiKey,
            'Accept' => 'application/json',
            'User-Agent' => self::userAgent(),
        ];

        $effectiveIdempotencyKey = $idempotencyKey !== null && trim($idempotencyKey) !== ''
            ? trim($idempotencyKey)
            : null;

        foreach ($headers as $name => $value) {
            if (strtolower($name) === 'idempotency-key' && trim($value) !== '') {
                $effectiveIdempotencyKey = trim($value);
                continue;
            }
            if (strtolower($name) === 'accept') {
                $requestHeaders['Accept'] = $value;
                continue;
            }
            $requestHeaders[$name] = $value;
        }

        if ($effectiveIdempotencyKey !== null) {
            $requestHeaders['Idempotency-Key'] = $effectiveIdempotencyKey;
        }

        $canRetry = in_array($upperMethod, self::IDEMPOTENT_METHODS, true)
            || ($upperMethod === 'POST' && $effectiveIdempotencyKey !== null);

        $httpRequest = new HttpRequest(
            method: $upperMethod,
            url: $url,
            headers: $requestHeaders,
            body: $rawBody,
            timeoutSeconds: $this->timeout,
        );

        return $this->executeWithRetry($httpRequest, $canRetry);
    }

    /**
     * Envia bytes diretamente para uma URL pré-assinada de armazenamento (S3/RustFS) via PUT,
     * utilizando exatamente os cabeçalhos assinados + Content-Length e SEM cabeçalho Authorization.
     *
     * @internal Usado por {@see MediaResource::upload()}.
     *
     * @param array<string, mixed> $uploadHeaders
     */
    public function uploadToPresignedUrl(string $uploadUrl, string $bytes, array $uploadHeaders): HttpResponse
    {
        if (trim($uploadUrl) === '') {
            throw new WflowException('URL pré-assinada de upload ausente na resposta da API.');
        }

        $headers = [];
        foreach ($uploadHeaders as $name => $value) {
            $lower = strtolower((string) $name);
            if ($lower === 'authorization' || $lower === 'content-length') {
                continue;
            }
            $headers[(string) $name] = (string) $value;
        }
        $headers['Content-Length'] = (string) strlen($bytes);

        $httpRequest = new HttpRequest(
            method: 'PUT',
            url: $uploadUrl,
            headers: $headers,
            body: $bytes,
            timeoutSeconds: $this->timeout,
        );

        return $this->executeWithRetry($httpRequest, true);
    }

    /**
     * Devolve o cabeçalho User-Agent padronizado do SDK.
     */
    public static function userAgent(): string
    {
        return sprintf('wflow-sdk-php/%s (PHP/%s)', self::VERSION, PHP_VERSION);
    }

    /**
     * Mascara uma chave de API no formato `wf_…abcd` para exibição segura em logs e debug.
     */
    public static function maskApiKey(#[\SensitiveParameter] string $apiKey): string
    {
        if (str_starts_with($apiKey, 'wf_')) {
            if (strlen($apiKey) <= 7) {
                return 'wf_…';
            }
            return 'wf_…' . substr($apiKey, -4);
        }

        if (strlen($apiKey) <= 4) {
            return '***';
        }

        return '…' . substr($apiKey, -4);
    }

    public function __toString(): string
    {
        return sprintf('Wflow(baseUrl=%s, apiKey=%s)', $this->baseUrl, self::maskApiKey($this->apiKey));
    }

    /**
     * Impede vazamento da chave de API em chamadas a `var_dump()` ou `print_r()`.
     *
     * @return array<string, mixed>
     */
    public function __debugInfo(): array
    {
        return [
            'baseUrl' => $this->baseUrl,
            'apiKey' => self::maskApiKey($this->apiKey),
            'timeout' => $this->timeout,
            'maxRetries' => $this->maxRetries,
        ];
    }

    private function executeWithRetry(HttpRequest $httpRequest, bool $canRetry): HttpResponse
    {
        $attempt = 0;

        while (true) {
            try {
                $response = $this->transport->send($httpRequest);
            } catch (WflowNetworkError $networkError) {
                if (!$canRetry || $attempt >= $this->maxRetries) {
                    throw $networkError;
                }

                $delayMs = $this->computeRetryDelayMs($attempt, null);
                ($this->sleeper)($delayMs);
                $attempt++;
                continue;
            }

            if (
                in_array($response->statusCode, self::RETRYABLE_STATUS_CODES, true)
                && $canRetry
                && $attempt < $this->maxRetries
            ) {
                $delayMs = $this->computeRetryDelayMs($attempt, $response->header('retry-after'));
                ($this->sleeper)($delayMs);
                $attempt++;
                continue;
            }

            if ($response->statusCode >= 400) {
                throw WflowApiError::fromResponse($response);
            }

            return $response;
        }
    }

    private function computeRetryDelayMs(int $attempt, ?string $retryAfterHeader): int
    {
        if ($retryAfterHeader !== null && trim($retryAfterHeader) !== '') {
            $trimmed = trim($retryAfterHeader);
            if (is_numeric($trimmed)) {
                return max(0, (int) round(((float) $trimmed) * 1000));
            }

            $timestamp = strtotime($trimmed);
            if ($timestamp !== false) {
                return max(0, ($timestamp - time()) * 1000);
            }
        }

        $exponentialMs = (int) (self::BASE_BACKOFF_MS * (2 ** $attempt));
        $jitterMs = random_int(0, intdiv($exponentialMs, 2));

        return $exponentialMs + $jitterMs;
    }

    /**
     * @param array<string, mixed> $query
     */
    private function buildApiUrl(string $path, array $query): string
    {
        $trimmedPath = trim($path);
        if ($trimmedPath === '') {
            throw new InvalidArgumentException('O caminho (path) da requisição não pode ser vazio.');
        }

        if (str_starts_with($trimmedPath, 'http://') || str_starts_with($trimmedPath, 'https://')) {
            if (!str_starts_with($trimmedPath, $this->baseUrl . '/') && $trimmedPath !== $this->baseUrl) {
                throw new InvalidArgumentException(
                    'O caminho informado em request() não pertence à baseUrl configurada no cliente.'
                );
            }
            $url = $trimmedPath;
        } else {
            $url = $this->baseUrl . '/' . ltrim($trimmedPath, '/');
        }

        $filteredQuery = [];
        foreach ($query as $key => $value) {
            if ($value === null) {
                continue;
            }
            if (is_bool($value)) {
                $filteredQuery[$key] = $value ? 'true' : 'false';
            } else {
                $filteredQuery[$key] = $value;
            }
        }

        if ($filteredQuery !== []) {
            $queryString = http_build_query($filteredQuery, '', '&', PHP_QUERY_RFC3986);
            if ($queryString !== '') {
                $url .= (str_contains($url, '?') ? '&' : '?') . $queryString;
            }
        }

        return $url;
    }

    /**
     * @param array<string, string> $headers
     */
    private function hasHeader(array $headers, string $target): bool
    {
        $lowerTarget = strtolower($target);
        foreach ($headers as $name => $_) {
            if (strtolower($name) === $lowerTarget) {
                return true;
            }
        }

        return false;
    }
}
