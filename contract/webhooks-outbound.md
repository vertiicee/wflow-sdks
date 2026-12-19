# Webhooks outbound — eventos do wflow para o seu sistema

Fase 2, workstream E8. O wflow avisa o sistema do cliente (CRM, ERP, backend próprio) quando algo acontece no
WhatsApp dele: mensagem recebida, mudança de status de uma mensagem enviada, número conectado. Cada tenant cadastra
os próprios endpoints; um tenant nunca recebe tráfego de outro.

Isto substitui o antigo repasse global `WFLOW_META_INBOUND_FORWARD_URL`. Aquele repasse mandava a mensagem de **todos**
os tenants para uma única URL, sem assinatura e sem dizer de qual tenant era. A variável foi removida: em `prod` o
boot falha se ela ainda estiver definida.

## 1. Cadastro

| Operação | REST | gRPC (`WebhooksService`) | Escopo da API key |
|---|---|---|---|
| Listar | `GET /api/v1/webhooks/endpoints` | `ListWebhookEndpoints` | `events:read` |
| Cadastrar (devolve o segredo **uma vez**) | `POST /api/v1/webhooks/endpoints` | `CreateWebhookEndpoint` | `events:write` |
| Alterar URL/descrição/eventos, pausar/ativar | `PATCH /api/v1/webhooks/endpoints/{id}` | `UpdateWebhookEndpoint` | `events:write` |
| Remover (e o histórico de entregas) | `DELETE /api/v1/webhooks/endpoints/{id}` | `DeleteWebhookEndpoint` | `events:write` |
| Novo segredo (o anterior para na hora) | `POST /api/v1/webhooks/endpoints/{id}/rotate-secret` | `RotateWebhookSecret` | `events:write` |
| Evento de teste (`webhook.test`) | `POST /api/v1/webhooks/endpoints/{id}/test` | `SendWebhookTest` | `events:write` |
| Últimas 50 entregas | `GET /api/v1/webhooks/endpoints/{id}/deliveries?status=DEAD` | `ListWebhookDeliveries` | `events:read` |
| Reenviar entrega com falha | `POST /api/v1/webhooks/deliveries/{id}/redeliver` | `RedeliverWebhook` | `events:write` |

No painel: **Webhooks & Logs → Webhooks para o seu sistema**. OWNER e ADMIN administram; DEVELOPER só consulta
(o endpoint recebe todas as conversas do tenant). `events:write` só é concedido por OWNER/ADMIN.

```http
POST /api/v1/webhooks/endpoints
Authorization: Bearer wf_live_…
Content-Type: application/json

{"url": "https://crm.exemplo.com.br/webhooks/wflow",
 "description": "CRM",
 "events": ["message.received", "message.status"]}
```

```json
{"endpoint": {"id": "0193…", "url": "https://crm.exemplo.com.br/webhooks/wflow", "events": ["message.received",
 "message.status"], "active": true, "createdAt": "2026-12-02T10:00:00Z"},
 "secret": "whsec_…"}
```

Regras da URL: `https` (`http` só em desenvolvimento), sem usuário/senha nem `#fragmento`, até 2048 caracteres, e
**nunca** um destino de rede interna (loopback, RFC 1918, link-local/metadados de nuvem, `*.internal`, `*.local`).
A validação acontece no cadastro e de novo a cada entrega, sobre o IP resolvido (mesma defesa anti-SSRF e anti-DNS
rebinding do nó `CALL_HTTP` do orquestrador). Até 10 endpoints por tenant.

## 2. Entrega

`POST` na URL cadastrada, corpo JSON, com estes cabeçalhos:

| Cabeçalho | Conteúdo |
|---|---|
| `X-Wflow-Signature` | `t=<epoch em segundos>,v1=<hex de HMAC-SHA256(segredo, "<t>.<corpo bruto>")>` |
| `X-Wflow-Event` | tipo do evento (`message.received`, `message.status`, `channel.connected`, `webhook.test`) |
| `X-Wflow-Delivery` | id único da entrega (o mesmo em todas as tentativas dela) |
| `Idempotency-Key` | `wamid` em `message.received`; `<wamid>:<status>` em `message.status`; id do evento nos demais |
| `User-Agent` | `wflow-webhooks/1` |

- **Sucesso** = qualquer `2xx` dentro do prazo (conexão 3 s, resposta 5 s, total ~9 s; os mesmos do `CALL_HTTP`). O
  corpo da resposta é ignorado (nunca lido): responda rápido e processe depois.
- **Falha** (outro status, timeout, erro de rede) = nova tentativa com backoff exponencial com jitter (a partir de
  5 s, dobrando até 1 h entre tentativas),
  até 8 tentativas. Esgotadas, a entrega fica `DEAD` e aparece no painel/API para reenvio manual.
- **Endpoint fora do ar é pausado**: 10 entregas seguidas em `DEAD` desativam o endpoint (log
  `webhooks.outbound.endpoint_paused`). Corrija o receptor, reative no painel e reenvie as entregas `DEAD`.
- **Redirect não é seguido**: `3xx` conta como falha.
- **At-least-once**: a mesma entrega pode chegar mais de uma vez (ex.: resposta perdida). Deduplique por
  `X-Wflow-Delivery` ou `Idempotency-Key`. A mesma mensagem reenviada pela Meta **não** gera entrega nova.
- A ordem entre eventos não é garantida (um `message.status` `read` pode chegar antes do `delivered`); use o
  `timestamp` do evento.

### Corpo

Envelope comum:

```json
{
  "id": "6f1c…",                 // id do evento (estável: o mesmo fato gera o mesmo id)
  "type": "message.received",
  "createdAt": "2026-12-02T10:00:00.123Z",
  "tenantId": "0193…",           // tenant dono — confira se é o seu
  "data": { … }
}
```

`message.received` — mensagem que um contato mandou para um número seu:

```json
"data": {
  "wamid": "wamid.HBgM…",
  "from": "5511987654321",       // E.164 sem +
  "type": "text",                // text, interactive, button, image…
  "text": "Quero falar com vendas",
  "buttonId": null,              // id do botão/lista clicado, quando houver
  "phoneNumberId": "334455667788", // id do SEU número na Meta que recebeu
  "timestamp": "1764669600"      // epoch (s) informado pela Meta
}
```

`message.status` — mudança de status de uma mensagem que você enviou:

```json
"data": {
  "wamid": "wamid.HBgM…",
  "status": "read",              // sent, delivered, read, failed
  "recipient": "5511987654321",
  "customId": "pedido-123",      // o customId que você mandou no envio, se houver
  "campaignId": null,
  "error": null,                 // motivo, quando status = failed
  "timestamp": "1764669605"
}
```

`channel.connected` — um número terminou de conectar (Embedded Signup ou modo manual):

```json
"data": {"integrationId": "0193…", "phoneNumberId": "334455667788",
         "displayPhoneNumber": "+55 11 98765-4321", "verifiedName": "Loja Exemplo"}
```

`webhook.test` — enviado só quando você pede o teste: `"data": {"message": "…", "endpointId": "…"}`.

## 3. Verificação da assinatura

Sempre sobre o corpo **bruto**, antes de parsear o JSON (reserializar muda bytes e quebra o HMAC). Compare em tempo
constante e recuse `t` com mais de 5 minutos de diferença do seu relógio (proteção contra replay). Guarde o segredo
em variável de ambiente/cofre, nunca no código.

### Java

```java
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.HexFormat;

public final class WflowSignature {

    private static final long TOLERANCE_SECONDS = 300;

    /** header = valor de X-Wflow-Signature; rawBody = corpo exatamente como chegou. */
    public static boolean isValid(String secret, String header, byte[] rawBody) throws Exception {
        if (header == null) return false;
        Long t = null;
        String v1 = null;
        for (String part : header.split(",")) {
            String p = part.trim();
            if (p.startsWith("t=")) t = Long.parseLong(p.substring(2));
            else if (p.startsWith("v1=")) v1 = p.substring(3);
        }
        if (t == null || v1 == null) return false;
        if (Math.abs(System.currentTimeMillis() / 1000 - t) > TOLERANCE_SECONDS) return false;

        Mac mac = Mac.getInstance("HmacSHA256");
        mac.init(new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
        mac.update((t + ".").getBytes(StandardCharsets.UTF_8));
        String expected = HexFormat.of().formatHex(mac.doFinal(rawBody));
        return MessageDigest.isEqual(expected.getBytes(StandardCharsets.US_ASCII),
                v1.getBytes(StandardCharsets.US_ASCII));
    }
}
```

No Spring MVC, receba o corpo como `@RequestBody byte[] body` (ou `String`) e parseie só depois de validar.

### TypeScript (Node.js)

```ts
import { createHmac, timingSafeEqual } from 'node:crypto';

const TOLERANCE_SECONDS = 300;

/** rawBody: Buffer do corpo exatamente como chegou (ex.: express.raw({ type: 'application/json' })). */
export function isValidWflowSignature(secret: string, header: string | undefined, rawBody: Buffer): boolean {
  if (!header) return false;
  const parts = Object.fromEntries(header.split(',').map(p => p.trim().split('=', 2) as [string, string]));
  const t = Number(parts['t']);
  const v1 = parts['v1'];
  if (!Number.isInteger(t) || !v1) return false;
  if (Math.abs(Math.floor(Date.now() / 1000) - t) > TOLERANCE_SECONDS) return false;

  const expected = createHmac('sha256', secret).update(`${t}.`).update(rawBody).digest('hex');
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(v1, 'utf8');
  return a.length === b.length && timingSafeEqual(a, b);
}
```

Responda `2xx` rápido (enfileire o processamento do seu lado) e `401` se a assinatura não conferir — o wflow tenta de
novo, então um segredo desatualizado aparece como entregas falhando no painel.

### Rotação do segredo

`rotate-secret` troca o segredo imediatamente. Para não perder eventos: gere o novo, atualize o sistema receptor e, se
algo falhou no intervalo, reenvie as entregas `DEAD` pelo painel ou por `redeliver`.

## 4. Integração vertiice-crm

O CRM usava o repasse global (`WFLOW_META_INBOUND_FORWARD_URL` apontando para `…?token=…`) e enviava mensagens por
`POST /api/v1/messages/send` sem credencial. As duas pontas mudam assim:

**Receber mensagens (wflow → CRM)**

1. No painel do tenant do CRM (ou via API com `events:write`), cadastre o endpoint do CRM com o evento
   `message.received` (e `message.status`, se o CRM acompanha entrega/leitura). Guarde o segredo devolvido na
   variável de ambiente do CRM (ex.: `WHATSAPP_FLOW_WEBHOOK_SECRET`).
2. No CRM, valide `X-Wflow-Signature` com o segredo (exemplo Java acima) **antes** de processar, em vez do
   `?token=` na URL — token em query string vaza em logs de proxy e de acesso.
3. Os campos que o CRM lia na raiz do corpo antigo (`from`, `text`, `buttonId`, `wamid`, `phoneNumberId`, `type`,
   `timestamp`) agora estão em `data`. Confira `tenantId` e deduplique por `Idempotency-Key` (= `wamid`).
4. Em desenvolvimento local, o wflow aceita `http://host.docker.internal:<porta>/…` porque o perfil `dev` liga
   `wflow.webhooks.outbound.allow-private-network`. Em produção o CRM precisa de URL `https` pública.

**Enviar mensagens (CRM → wflow)**

- Crie uma API key no tenant com o escopo `messages:write` e configure-a no CRM (ex.: `WHATSAPP_FLOW_API_KEY`).
- Envie com `Authorization: Bearer <API key>`; o contrato `{to, text}` de `POST /api/v1/messages/send` continua o
  mesmo. Sem o header a resposta é `401` (desde a Fase 1).

```http
POST /api/v1/messages/send
Authorization: Bearer wf_live_…
Content-Type: application/json

{"to": "5511987654321", "text": "Olá! Recebemos seu pedido."}
```

## 5. Operação

- Tabelas: `outbound_webhook_endpoints` (segredo cifrado AES-256-GCM) e `outbound_webhook_deliveries` (corpo enviado,
  tentativas, último status, `DEAD`), ambas com RLS por tenant (V145).
- Job: `webhooks.outbound.deliver` (ver [runbook de dead-letter](../runbooks/dead-letter-e-replay.md)).
- Logs: `webhooks.outbound.published|delivered|failed` com ids de evento/entrega, sem corpo nem segredo.
- Retenção: entregas `DELIVERED`/`DEAD` são apagadas após 30 dias (`WFLOW_RETENTION_OUTBOUND_WEBHOOK_DELIVERIES`).
- Configuração: `wflow.webhooks.outbound.max-endpoints-per-tenant` (10), `max-attempts` (8) e
  `allow-private-network` (só perfis `dev`/`test`; em qualquer outro o boot recusa `true`).
