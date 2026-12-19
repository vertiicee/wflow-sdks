# wflow — SDK oficial PHP

Cliente da API REST do [wflow](https://wflow.vertiice.com), a plataforma da Vertiice sobre a WhatsApp Cloud API
oficial: envio de mensagens, mídia, contatos, campanhas, templates, modelos rápidos, webhooks e fluxos.

- PHP **8.1+**, só `ext-curl` e `ext-json` (roda em hospedagem compartilhada, sem Guzzle).
- Erros da API viram exceções tipadas com `status`, `problemCode()`, `detail` e `traceId`.
- Repete sozinho as chamadas seguras que falham por instabilidade (429, 502, 503, 504, rede).
- Verifica a assinatura dos webhooks que o wflow envia ao seu sistema.

## Instalação

Pelo GitHub (até a publicação no Packagist):

```bash
composer config repositories.wflow vcs https://github.com/vertiicee/wflow-sdks
composer require vertiice/wflow-sdk:^0.1
```

Sem Composer: baixe `https://wflow.vertiice.com/assets/sdk/wflow-sdk-php-0.1.0.zip`, descompacte e registre o
autoload PSR-4 `Vertiice\Wflow\` → `src/`.

Depois do Packagist: `composer require vertiice/wflow-sdk`.

## Chave de API

Crie em **Painel › Configurações › APIs e MCP**, só com os escopos que a integração usa (ex.: `messages:write`
para enviar). A chave aparece uma vez: guarde em variável de ambiente, nunca no código.

```php
use Vertiice\Wflow\Wflow;

$wflow = new Wflow(getenv('WFLOW_API_KEY'));
// new Wflow($key, baseUrl: 'https://wflow.vertiice.com', timeout: 30.0, maxRetries: 2)
```

## Enviar texto (com botões)

```php
$res = $wflow->messages->send([
    'to' => '5511987654321',
    'text' => 'Olá João, seu pedido #9482 foi postado!',
    'buttons' => [
        ['id' => 'btn_rastreio', 'title' => 'Rastrear pacote'],
        ['id' => 'btn_suporte', 'title' => 'Falar com o suporte'],
    ],
], idempotencyKey: 'pedido-9482-postado'); // opcional: evita envio duplicado e permite repetir com segurança

echo $res['messageId'];
```

Omitindo `phoneNumberId`, o envio sai pelo número padrão da conta.

## Enviar um anexo

`media->upload()` faz o fluxo completo: pede a URL de envio, manda o arquivo direto ao armazenamento e confirma.

```php
$media = $wflow->media->upload('/caminho/boleto.pdf', 'boleto.pdf', 'application/pdf');

$wflow->messages->send([
    'to' => '5511987654321',
    'text' => 'Segue o boleto de dezembro.',
    'attachments' => [['mediaId' => $media['id']]],
]);
```

Tipos e limites aceitos: `$wflow->media->policy()`.

## Template aprovado

```php
$wflow->messages->send([
    'to' => '5511987654321',
    'template' => ['name' => 'pedido_postado', 'language' => 'pt_BR', 'bodyParameters' => ['João', '#9482']],
]);
```

Confira os campos exatos de `template` no esquema `SendFriendlyMessageRequest` do OpenAPI
(`https://wflow.vertiice.com/assets/dev/wflow-openapi.json`).

## Contatos

```php
$page = $wflow->contacts->list(['page' => 0, 'size' => 50]);
$wflow->contacts->create(['phone' => '5511987654321', 'name' => 'João']);
$csv = $wflow->contacts->export();             // exige o escopo contacts:export
```

## Erros

```php
use Vertiice\Wflow\Exception\WflowApiError;
use Vertiice\Wflow\Exception\WflowForbiddenError;

try {
    $wflow->messages->send(['to' => '5511987654321', 'text' => 'Oi']);
} catch (WflowForbiddenError $e) {
    // 403: a chave não tem o escopo exigido pela rota
} catch (WflowApiError $e) {
    error_log(sprintf('%d %s %s trace=%s', $e->status, $e->problemCode(), $e->detail, $e->traceId));
}
```

Subclasses: `WflowAuthenticationError` (401), `WflowForbiddenError` (403), `WflowNotFoundError` (404),
`WflowConflictError` (409), `WflowValidationError` (422, com `errors` por campo), `WflowRateLimitError` (429).
Falhas de rede lançam `WflowNetworkError`.

## Webhooks: verificar a assinatura

O wflow assina cada entrega com `X-Wflow-Signature: t=<epoch>,v1=<hex>`. Verifique sobre o **corpo bruto**:

```php
use Vertiice\Wflow\Webhooks;

$raw = file_get_contents('php://input');
$sig = $_SERVER['HTTP_X_WFLOW_SIGNATURE'] ?? null;

if (!Webhooks::verifySignature(getenv('WFLOW_WEBHOOK_SECRET'), $sig, $raw)) {
    http_response_code(400);
    exit;
}
$event = json_decode($raw, true);
// trate $event['event'] e responda 2xx rápido
http_response_code(204);
```

No Laravel use `$request->getContent()` (nunca o JSON já decodificado) e `$request->header('X-Wflow-Signature')`.
`Webhooks::constructEvent()` verifica e devolve o evento decodificado, lançando `WflowSignatureError` se inválido.

## Outras rotas

Qualquer rota do contrato pode ser chamada com autenticação, erros e retries aplicados:

```php
$eventos = $wflow->request('GET', '/api/v1/webhooks/events', null, ['size' => 20]);
```

## gRPC

Este SDK usa só o REST. O cliente gRPC em PHP exige a extensão `grpc` compilada, que quase nenhuma hospedagem
oferece. Para gRPC, use os SDKs Node.js, Python ou Java, ou gere stubs a partir do
[`.proto`](https://wflow.vertiice.com/assets/dev/proto/wflow_service.proto).

## Licença

MIT — veja `LICENSE`.
