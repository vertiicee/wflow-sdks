"""Testes do cliente REST (sem rede: respx intercepta o httpx)."""

from __future__ import annotations

import json

import httpx
import pytest
import respx

from wflow import AsyncWflow, Wflow
from wflow.errors import (
    WflowApiError,
    WflowNotFoundError,
    WflowPermissionError,
    WflowValidationError,
)

BASE = "https://api.teste"
KEY = "wf_test_abcdefghijklmnop1234"


@pytest.fixture
def client() -> Wflow:
    # Backoff mínimo para os testes de retry não demorarem.
    import wflow._http as http

    http.compute_backoff_seconds = lambda attempt, retry_after=None: 0.0  # type: ignore[assignment]
    return Wflow(KEY, base_url=BASE, max_retries=2)


@respx.mock
def test_send_serializes_body_and_auth(client: Wflow) -> None:
    route = respx.post(f"{BASE}/api/v1/messages/send").mock(
        return_value=httpx.Response(200, json={"success": True, "messageId": "wamid.1", "status": "SENT"})
    )
    res = client.messages.send({"to": "5511999998888", "text": "Olá"}, idempotency_key="pedido-9482")
    assert res["messageId"] == "wamid.1"
    req = route.calls.last.request
    assert req.headers["Authorization"] == f"Bearer {KEY}"
    assert req.headers["Accept"] == "application/json"
    assert req.headers["Idempotency-Key"] == "pedido-9482"
    assert req.headers["User-Agent"].startswith("wflow-sdk-python/0.1.0")
    assert json.loads(req.content) == {"to": "5511999998888", "text": "Olá"}


def test_repr_masks_key(client: Wflow) -> None:
    assert KEY not in repr(client) and KEY not in str(client)
    assert "1234" in repr(client)


@respx.mock
def test_problem_details_become_typed_errors(client: Wflow) -> None:
    respx.get(f"{BASE}/api/v1/templates/x").mock(
        return_value=httpx.Response(
            404,
            json={"type": "about:blank", "title": "Not Found", "status": 404, "detail": "Template não encontrado.",
                  "code": "template_not_found", "traceId": "abc123"},
            headers={"Content-Type": "application/problem+json"},
        )
    )
    with pytest.raises(WflowNotFoundError) as exc:
        client.templates.get("x")
    err = exc.value
    assert isinstance(err, WflowApiError)
    assert (err.status, err.code, err.trace_id) == (404, "template_not_found", "abc123")


@respx.mock
def test_validation_errors_carry_fields(client: Wflow) -> None:
    respx.post(f"{BASE}/api/v1/messages/send").mock(
        return_value=httpx.Response(
            422,
            json={"title": "Unprocessable", "status": 422, "code": "validation_failed",
                  "errors": [{"field": "to", "message": "número inválido"}]},
        )
    )
    with pytest.raises(WflowValidationError) as exc:
        client.messages.send({"to": "x", "text": "a"})
    assert exc.value.errors[0].field == "to"


@respx.mock
def test_forbidden_mentions_scope(client: Wflow) -> None:
    respx.get(f"{BASE}/api/v1/contacts/export").mock(
        return_value=httpx.Response(403, json={"status": 403, "code": "forbidden", "title": "Forbidden"})
    )
    with pytest.raises(WflowPermissionError) as exc:
        client.contacts.export()
    assert "escopo" in str(exc.value).lower()


@respx.mock
def test_get_retries_on_503(client: Wflow) -> None:
    route = respx.get(f"{BASE}/api/v1/channels/meta/phone-numbers").mock(
        side_effect=[httpx.Response(503), httpx.Response(503), httpx.Response(200, json=[{"id": "n1"}])]
    )
    assert client.channels.phone_numbers() == [{"id": "n1"}]
    assert route.call_count == 3


@respx.mock
def test_post_without_idempotency_key_is_not_retried(client: Wflow) -> None:
    route = respx.post(f"{BASE}/api/v1/messages/send").mock(
        side_effect=[httpx.Response(503, json={"status": 503}), httpx.Response(200, json={})]
    )
    with pytest.raises(WflowApiError):
        client.messages.send({"to": "5511999998888", "text": "Olá"})
    assert route.call_count == 1


@respx.mock
def test_post_with_idempotency_key_is_retried(client: Wflow) -> None:
    route = respx.post(f"{BASE}/api/v1/messages/send").mock(
        side_effect=[httpx.Response(503), httpx.Response(200, json={"success": True})]
    )
    assert client.messages.send({"to": "5511999998888", "text": "Olá"}, idempotency_key="k1")["success"]
    assert route.call_count == 2


@respx.mock
def test_media_upload_three_steps(client: Wflow) -> None:
    data = b"%PDF-1.4 conteudo"
    init = respx.post(f"{BASE}/api/v1/media/uploads").mock(
        return_value=httpx.Response(200, json={
            "id": "m1", "uploadUrl": "https://s3.teste/bucket/obj?X-Amz-Signature=1",
            "uploadHeaders": {"Content-Type": "application/pdf"}, "expiresAt": "2026-12-19T00:00:00Z"})
    )
    put = respx.put("https://s3.teste/bucket/obj").mock(return_value=httpx.Response(200))
    done = respx.post(f"{BASE}/api/v1/media/m1/complete").mock(
        return_value=httpx.Response(200, json={"id": "m1", "publicUrl": "https://s3.teste/bucket/obj"})
    )
    res = client.media.upload(data, file_name="nota.pdf", mime_type="application/pdf")
    assert res["publicUrl"] == "https://s3.teste/bucket/obj"
    assert json.loads(init.calls.last.request.content) == {
        "fileName": "nota.pdf", "mimeType": "application/pdf", "sizeBytes": len(data)}
    put_req = put.calls.last.request
    assert "Authorization" not in put_req.headers
    assert put_req.headers["Content-Length"] == str(len(data))
    assert put_req.headers["Content-Type"] == "application/pdf"
    assert put_req.content == data
    assert done.called


@respx.mock
async def test_async_client_sends() -> None:
    route = respx.post(f"{BASE}/api/v1/messages/send").mock(
        return_value=httpx.Response(200, json={"success": True, "messageId": "wamid.2"})
    )
    async with AsyncWflow(KEY, base_url=BASE) as client:
        res = await client.messages.send({"to": "5511999998888", "text": "Olá"})
    assert res["messageId"] == "wamid.2"
    assert route.calls.last.request.headers["Authorization"] == f"Bearer {KEY}"
