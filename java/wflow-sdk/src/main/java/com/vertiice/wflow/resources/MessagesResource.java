package com.vertiice.wflow.resources;

import com.fasterxml.jackson.databind.JsonNode;
import com.vertiice.wflow.Wflow;

import java.util.Map;

/** Envio de mensagens e logs ({@code messages:write} / {@code messages:read}). */
public final class MessagesResource extends Resource {

    public MessagesResource(Wflow client) { super(client); }

    /** Envia texto, botões, lista, anexos ou template. Devolve {@code messageId} (wamid) e {@code status}. */
    public JsonNode send(Object request) { return httpPost("/api/v1/messages/send", request); }

    /** Envia com {@code Idempotency-Key}: repetir com a mesma chave não duplica a mensagem. */
    public JsonNode send(Object request, String idempotencyKey) {
        return httpPost("/api/v1/messages/send", request, idempotencyKey);
    }

    public JsonNode logs() { return logs(null); }

    public JsonNode logs(Map<String, ?> params) { return httpGet("/api/v1/messages/logs", params); }
}
