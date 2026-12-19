# SDK Python do wflow (`wflow-sdk`)

SDK oficial em Python para a API REST e gRPC do **wflow** (plataforma WhatsApp Business Cloud API oficial da Vertiice).

- **Python >= 3.9**, totalmente tipado (`py.typed` + `TypedDict` fiéis ao contrato OpenAPI 3).
- **Dependência obrigatória mínima**: apenas `httpx` (sem Pydantic obrigatório).
- **Clientes síncrono (`Wflow`) e assíncrono (`AsyncWflow`)** com gerenciamento de conexão (`with` / `async with`).
- **Retries seguros**: backoff exponencial com jitter (base 500 ms), respeito ao cabeçalho `Retry-After` em `429/502/503/504` e falhas de rede — apenas em métodos idempotentes (`GET`, `PUT`, `DELETE`) ou `POST` com `idempotency_key`.
- **Upload de mídia em 3 etapas** (`client.media.upload`) pronto para uso.
- **Verificação de assinatura de webhooks** em tempo constante (`hmac.compare_digest`).
- **Cliente gRPC opcional** (`wflow-sdk[grpc]`) com TLS e autenticação automática por metadata.

---

## Instalação

### Via link direto / artefato de distribuição (site wflow)

Baixe ou instale diretamente o arquivo `.whl` disponibilizado pela Vertiice:

```bash
pip install https://wflow.vertiice.com/assets/sdk/wflow_sdk-0.1.0-py3-none-any.whl
```

Com o cliente gRPC (instala `grpcio` e `protobuf`):

```bash
pip install "wflow-sdk[grpc] @ https://wflow.vertiice.com/assets/sdk/wflow_sdk-0.1.0-py3-none-any.whl"
```

Ou a partir de um wheel baixado localmente:

```bash
pip install ./wflow_sdk-0.1.0-py3-none-any.whl
```

### Via PyPI (após publicação no registro)

Somente cliente REST e webhooks:

```bash
pip install wflow-sdk
```

Com suporte opcional a gRPC (`grpcio` e `protobuf`):

```bash
pip install "wflow-sdk[grpc]"
```

---

## Início rápido

Crie uma API key no painel do wflow em **Desenvolvedores › Chaves de API** (formato `wf_…`) e configure-a em uma variável de ambiente (`WFLOW_API_KEY`).

```python
import os
from wflow import Wflow

with Wflow(
    api_key=os.environ["WFLOW_API_KEY"],
    base_url="https://wflow.vertiice.com",  # padrão
    timeout=30.0,                           # padrão (segundos)
    max_retries=2,                          # padrão
) as client:
    status = client.channels.status()
    print(status["overall"], status["canSend"])
```

### Cliente assíncrono (`AsyncWflow`)

```python
import asyncio
import os
from wflow import AsyncWflow


async def main() -> None:
    async with AsyncWflow(os.environ["WFLOW_API_KEY"]) as client:
        resp = await client.messages.send(
            {"to": "5511999998888", "text": "Olá a partir do AsyncWflow!"}
        )
        print(resp["messageId"])


asyncio.run(main())
```

> **Segurança:** a API key nunca é registrada em logs e é automaticamente mascarada em `repr(client)` / `str(client)` (ex.: `Wflow(api_key='wf_…abcd', ...)`).

---

## Exemplos de uso

### 1. Envio de mensagem de texto

```python
from wflow import Wflow

with Wflow("wf_live_sua_chave") as client:
    resposta = client.messages.send(
        {
            "to": "5511999998888",
            "text": "Olá! Recebemos o seu pedido #1234.",
            "customId": "pedido-1234",
        },
        # Opcional: ativa retry seguro em caso de falha transitória (429/502/503/504)
        idempotency_key="pedido-1234-confirmacao",
    )
    print(resposta["messageId"], resposta["status"])
```

---

### 2. Envio com anexo (upload em 3 passos + envio)

O método `client.media.upload` executa automaticamente todo o fluxo:
1. `POST /api/v1/media/uploads` para obter a URL pré-assinada e os cabeçalhos;
2. `PUT` direto no armazenamento S3 com os `uploadHeaders` exatos e `Content-Length` real (**sem** enviar o cabeçalho `Authorization`);
3. `POST /api/v1/media/{id}/complete` devolvendo o objeto de mídia com `id` e `publicUrl`.

```python
from pathlib import Path
from wflow import Wflow

with Wflow("wf_live_sua_chave") as client:
    # Aceita caminho (str/Path), bytes ou objeto file-like (BinaryIO)
    midia = client.media.upload(
        Path("boleto-1234.pdf"),
        file_name="boleto-1234.pdf",
        mime_type="application/pdf",
    )

    resposta = client.messages.send(
        {
            "to": "5511999998888",
            "attachments": [
                {
                    "mediaId": midia["id"],
                    "url": midia["publicUrl"],
                    "kind": "DOCUMENT",
                    "fileName": midia["fileName"],
                    "caption": "Segue o boleto do seu pedido #1234.",
                }
            ],
        }
    )
    print(resposta["messageId"])
```

---

### 3. Templates oficiais da Meta

```python
from wflow import Wflow

with Wflow("wf_live_sua_chave") as client:
    # Listar templates aprovados
    aprovados = client.templates.list(status="APPROVED", language="pt_BR")
    for tpl in aprovados:
        print(tpl["name"], tpl["category"])

    # Enviar mensagem usando um template aprovado
    resposta = client.messages.send(
        {
            "to": "5511999998888",
            "template": {
                "name": "confirmacao_pedido",
                "language": "pt_BR",
                "bodyParameters": ["Maria", "#1234", "R$ 189,90"],
            },
        }
    )
    print(resposta["messageId"])

    # Sincronizar templates com a Meta
    sync = client.templates.sync()
    print("Jobs enfileirados:", sync["enqueuedCount"])
```

---

### 4. Gestão de contatos

```python
from wflow import Wflow

with Wflow("wf_live_sua_chave") as client:
    # Criar ou atualizar contato
    contato = client.contacts.create(
        {
            "name": "Maria Silva",
            "phone": "5511999998888",
            "email": "maria@exemplo.com.br",
            "tags": ["vip", "clientes-sp"],
            "optIn": True,
        }
    )

    # Listar contatos paginados com busca
    pagina = client.contacts.list(page=0, size=20, query="Maria")
    print("Total encontrados:", pagina["totalElements"])

    # Listar todas as tags
    tags = client.contacts.tags()

    # Importar CSV (aceita bytes ou caminho de arquivo)
    csv_bytes = b"name,phone,email,tags\nJoao,5511988887777,joao@exemplo.com,lead\n"
    resultado = client.contacts.import_csv(csv_bytes)
    print("Importados:", resultado["importedCount"])

    # Exportar contatos em CSV
    csv_exportado = client.contacts.export()
```

---

### 5. Webhooks outbound — verificação de assinatura

> **Importante:** valide sempre sobre o **corpo bruto** (`bytes`) recebido na requisição HTTP, **antes** de parsear o JSON. Reserializar o JSON altera os bytes e invalida o HMAC-SHA256.

#### Exemplo com Flask

```python
import os
from flask import Flask, abort, jsonify, request
from wflow import WflowSignatureError, webhooks

app = Flask(__name__)
WEBHOOK_SECRET = os.environ["WFLOW_WEBHOOK_SECRET"]


@app.post("/webhooks/wflow")
def receber_webhook():
    raw_body = request.get_data(cache=False)  # bytes exatamente como chegaram
    signature = request.headers.get("X-Wflow-Signature")

    try:
        evento = webhooks.construct_event(WEBHOOK_SECRET, signature, raw_body)
    except WflowSignatureError:
        abort(401)

    if evento.get("type") == "message.received":
        dados = evento["data"]
        print("Mensagem de", dados["from"], ":", dados.get("text"))

    # Responda 2xx rapidamente e processe tarefas pesadas em fila
    return jsonify({"ok": True}), 200
```

#### Exemplo com FastAPI

```python
import os
from fastapi import FastAPI, Header, HTTPException, Request
from wflow import WflowSignatureError, webhooks

app = FastAPI()
WEBHOOK_SECRET = os.environ["WFLOW_WEBHOOK_SECRET"]


@app.post("/webhooks/wflow")
async def receber_webhook(
    request: Request,
    x_wflow_signature: str | None = Header(default=None, alias="X-Wflow-Signature"),
):
    raw_body = await request.body()  # bytes exatamente como chegaram

    try:
        evento = webhooks.construct_event(WEBHOOK_SECRET, x_wflow_signature, raw_body)
    except WflowSignatureError as exc:
        raise HTTPException(status_code=401, detail=str(exc)) from exc

    if evento.get("type") == "message.status":
        dados = evento["data"]
        print("Status atualizado:", dados["wamid"], "->", dados["status"])

    return {"ok": True}
```

#### Verificação booleana direta

```python
from wflow.webhooks import verify_signature

valido = verify_signature(
    secret="whsec_...",
    signature_header=header_assinatura,
    raw_body=corpo_bruto_bytes,
    tolerance_seconds=300,
)
```

---

### 6. Cliente gRPC opcional

Instale o extra `wflow-sdk[grpc]` para usar os serviços `WhatsAppService`, `ChannelsService` e `WebhooksService` sobre TLS com injeção automática da metadata `authorization: Bearer <api_key>`:

```python
import os
from wflow.grpc import (
    WflowGrpcClient,
    WhatsAppServiceStub,
    create_grpc_channel,
    wflow_service_pb2,
)

# Opção 1: cliente de conveniência com os 3 serviços prontos
with WflowGrpcClient(os.environ["WFLOW_API_KEY"]) as grpc_client:
    health = grpc_client.whatsapp.CheckHealth(wflow_service_pb2.HealthCheckRequest())
    print("Status:", health.status, "Meta API:", health.meta_api_connected)

    resp = grpc_client.whatsapp.SendMessage(
        wflow_service_pb2.SendMessageRequest(
            to="5511999998888",
            text="Olá via gRPC!",
        )
    )
    print("Message ID:", resp.message_id)

# Opção 2: canal TLS + auth direto para uso com qualquer stub
with create_grpc_channel(
    os.environ["WFLOW_API_KEY"],
    address="grpc.wflow.vertiice.com:443",
) as channel:
    stub = WhatsAppServiceStub(channel)
    reply = stub.CheckHealth(wflow_service_pb2.HealthCheckRequest())
    print(reply.version)
```

---

## Tratamento de erros (RFC 9457 Problem Details)

Todas as respostas HTTP de erro da API são convertidas em `WflowApiError` (ou na subclasse correspondente ao status):

| Status HTTP | Exceção |
|---|---|
| `401` | `WflowAuthenticationError` |
| `403` | `WflowPermissionError` (indica ausência de escopo na API key) |
| `404` | `WflowNotFoundError` |
| `409` | `WflowConflictError` |
| `422` | `WflowValidationError` (preenche `err.errors` com lista de `FieldError`) |
| `429` | `WflowRateLimitError` (preenche `err.retry_after` quando presente) |
| Demais `4xx`/`5xx` | `WflowApiError` |

```python
from wflow import (
    Wflow,
    WflowApiError,
    WflowPermissionError,
    WflowValidationError,
)

with Wflow("wf_live_sua_chave") as client:
    try:
        client.messages.send({"to": "invalido", "text": ""})
    except WflowPermissionError as exc:
        print("Escopo ausente na API key:", exc, "traceId:", exc.trace_id)
    except WflowValidationError as exc:
        for campo in exc.errors:
            print(f"Campo {campo.field}: {campo.message}")
    except WflowApiError as exc:
        print(exc.status, exc.code, exc.detail, exc.trace_id)
```

---

## Rotas avançadas (`client.request`)

Qualquer operação do contrato OpenAPI sem wrapper dedicado (como Embedded Signup, conexão manual de canal Meta, endpoints do orquestrador ou eventos recentes de webhook) pode ser chamada via `client.request`, aproveitando automaticamente autenticação, parse de erros e retries:

```python
eventos = client.request("GET", "/api/v1/webhooks/events")
sessao = client.request("POST", "/api/v1/channels/meta/signup-sessions")
```

---

## Recursos disponíveis no cliente

- `client.messages`: `send`, `logs`
- `client.conversations`: `list`, `messages`
- `client.schedules`: `list`, `create`, `delete`
- `client.media`: `policy`, `list`, `delete`, `upload`
- `client.contacts`: `list`, `create`, `delete`, `tags`, `import_csv`, `export`
- `client.campaigns`: `list`, `get`, `create`, `pause`, `resume`, `cancel`
- `client.templates`: `list`, `get`, `create`, `update`, `delete`, `sync`
- `client.presets`: `list`, `get`, `create`, `update`, `delete`, `duplicate`
- `client.channels`: `status`, `integrations`, `phone_numbers`
- `client.webhook_endpoints`: `list`, `create`, `update`, `delete`, `rotate_secret`, `test`, `deliveries`, `redeliver`
- `client.workflows`: `list`, `create`, `validate`, `test`, `toggle`, `delete`, `executions`, `catalog`, `recipes`
- `client.request(method, path, body=..., query=...)`

---

## Licença

MIT — consulte o arquivo `LICENSE` na raiz do repositório.
