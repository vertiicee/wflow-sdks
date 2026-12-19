# wflow — SDK oficial Java

Cliente da API REST e gRPC do [wflow](https://wflow.vertiice.com), a plataforma da Vertiice sobre a WhatsApp
Cloud API oficial.

| Módulo | Conteúdo | Dependências |
|---|---|---|
| `wflow-sdk` | REST (mensagens, mídia, contatos, campanhas, templates, modelos rápidos, canais, webhooks, fluxos), erros tipados, verificação de webhooks | só Jackson |
| `wflow-grpc` | Stubs do `wflow_service.proto` (pacote `wflow.v1`), canal TLS e autenticação por chave | gRPC + Protobuf |

Java **17+**. O cliente é thread-safe: crie um por aplicação.

## Instalação

Pelo [JitPack](https://jitpack.io/#vertiicee/wflow-sdks) (direto do GitHub, até a publicação no Maven Central):

```xml
<repositories>
  <repository>
    <id>jitpack.io</id>
    <url>https://jitpack.io</url>
  </repository>
</repositories>

<dependency>
  <groupId>com.github.vertiicee.wflow-sdks</groupId>
  <artifactId>wflow-sdk</artifactId>
  <version>v0.1.0</version>
</dependency>
<!-- gRPC (opcional) -->
<dependency>
  <groupId>com.github.vertiicee.wflow-sdks</groupId>
  <artifactId>wflow-grpc</artifactId>
  <version>v0.1.0</version>
</dependency>
```

Gradle: `implementation("com.github.vertiicee.wflow-sdks:wflow-sdk:v0.1.0")` com `maven("https://jitpack.io")`.

Depois do Maven Central: `com.vertiice:wflow-sdk:0.1.0` e `com.vertiice:wflow-grpc:0.1.0`.

## Chave de API

Crie em **Painel › Configurações › APIs e MCP**, só com os escopos que a integração usa (ex.: `messages:write`).
A chave aparece uma vez: guarde em variável de ambiente.

```java
Wflow wflow = Wflow.builder()
    .apiKey(System.getenv("WFLOW_API_KEY"))
    // .timeout(Duration.ofSeconds(30)).maxRetries(2).baseUrl("https://wflow.vertiice.com")
    .build();
```

## Enviar texto com botões

```java
JsonNode res = wflow.messages().send(SendMessageRequest.builder()
    .to("5511987654321")
    .text("Olá João, seu pedido #9482 foi postado!")
    .button("btn_rastreio", "Rastrear pacote")
    .button("btn_suporte", "Falar com o suporte")
    .build(), "pedido-9482-postado");   // Idempotency-Key opcional: evita duplicar e permite repetir

String wamid = res.path("messageId").asText();
```

Respostas chegam como `JsonNode`; para suas classes: `wflow.json().treeToValue(node, MinhaClasse.class)`.
Os campos seguem o [OpenAPI](https://wflow.vertiice.com/assets/dev/wflow-openapi.json).

## Enviar um anexo

```java
JsonNode media = wflow.media().upload(Path.of("boleto.pdf"), "application/pdf");

wflow.messages().send(SendMessageRequest.builder()
    .to("5511987654321")
    .text("Segue o boleto de dezembro.")
    .attachment(SendMessageRequest.Attachment.ofMedia(media.path("id").asText()))
    .build());
```

`upload` pede a URL de envio, manda o arquivo direto ao armazenamento (sem a sua chave) e confirma.
Tipos e limites: `wflow.media().policy()`.

## Template aprovado

```java
wflow.messages().send(SendMessageRequest.builder()
    .to("5511987654321")
    .template(SendMessageRequest.Template.of("pedido_postado", "pt_BR", "João", "#9482"))
    .build());
```

Campos sem método próprio (ex.: `listMenu`) entram por `.field("listMenu", mapa)`.

## Contatos

```java
wflow.contacts().create(Map.of("name", "João", "phone", "5511987654321"));
JsonNode pagina = wflow.contacts().list(Map.of("page", 0, "size", 50));
wflow.contacts().importCsv(Path.of("contatos.csv"));
String csv = wflow.contacts().export();      // exige contacts:export
```

## Erros

```java
try {
    wflow.messages().send(Map.of("to", "5511987654321", "text", "Oi"));
} catch (WflowApiException.Forbidden e) {
    // 403: falta o escopo exigido pela rota
} catch (WflowApiException e) {
    log.warn("wflow {} {} {} trace={}", e.status(), e.code(), e.detail(), e.traceId());
} catch (WflowException.Network e) {
    // sem resposta (rede, DNS, TLS, timeout), já repetido conforme maxRetries
}
```

Subclasses: `Unauthorized` (401), `Forbidden` (403), `NotFound` (404), `Conflict` (409), `Validation`
(400/422, com `errors()` por campo), `RateLimited` (429). GET, PUT, DELETE e POST com `Idempotency-Key` são
repetidos em 429/502/503/504 e falhas de rede, com backoff e respeito ao `Retry-After`.

## Webhooks: verificar a assinatura

```java
@PostMapping("/webhooks/wflow")
ResponseEntity<Void> receber(@RequestBody byte[] raw,
                             @RequestHeader(WflowWebhooks.SIGNATURE_HEADER) String assinatura) {
    if (!WflowWebhooks.verifySignature(segredo, assinatura, raw)) {
        return ResponseEntity.badRequest().build();
    }
    JsonNode evento = wflow.json().readTree(raw);   // trate evento.path("event") e responda rápido
    return ResponseEntity.noContent().build();
}
```

Receba o corpo como `byte[]` (bruto): a assinatura vale sobre os bytes exatos.

## gRPC

```java
ManagedChannel channel = WflowGrpc.channel(System.getenv("WFLOW_API_KEY")); // grpc.wflow.vertiice.com:443, TLS

var resp = WflowGrpc.whatsApp(channel).sendMessage(
    com.vertiice.wflow.proto.v1.SendMessageRequest.newBuilder()
        .setTo("5511987654321").setText("Olá pelo gRPC!").build());

channel.shutdown();
```

Serviços: `WhatsAppService`, `ChannelsService`, `WebhooksService` (stubs em `com.vertiice.wflow.proto.v1`).

## Outras rotas

```java
JsonNode eventos = wflow.request("GET", "/api/v1/webhooks/events", null, Map.of("size", 20));
```

## Licença

MIT — veja `LICENSE`.
