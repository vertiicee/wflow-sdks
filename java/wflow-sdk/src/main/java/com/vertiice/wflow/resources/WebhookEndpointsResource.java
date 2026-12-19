package com.vertiice.wflow.resources;

import com.fasterxml.jackson.databind.JsonNode;
import com.vertiice.wflow.Wflow;

import java.util.Map;

/** Endpoints que recebem os webhooks do wflow ({@code events:read} / {@code events:write}). */
public final class WebhookEndpointsResource extends Resource {

    public WebhookEndpointsResource(Wflow client) { super(client); }

    public JsonNode list() { return httpGet("/api/v1/webhooks/endpoints", null); }

    /** A resposta traz o segredo de assinatura uma única vez. */
    public JsonNode create(Object request) { return httpPost("/api/v1/webhooks/endpoints", request); }

    public JsonNode update(Object id, Object request) { return httpPatch("/api/v1/webhooks/endpoints/" + id(id), request); }

    public JsonNode delete(Object id) { return httpDelete("/api/v1/webhooks/endpoints/" + id(id)); }

    public JsonNode rotateSecret(Object id) {
        return httpPost("/api/v1/webhooks/endpoints/" + id(id) + "/rotate-secret", null);
    }

    /** Dispara um evento {@code webhook.test} assinado para o endpoint. */
    public JsonNode test(Object id) { return httpPost("/api/v1/webhooks/endpoints/" + id(id) + "/test", null); }

    public JsonNode deliveries(Object id) { return deliveries(id, null); }

    public JsonNode deliveries(Object id, Map<String, ?> params) {
        return httpGet("/api/v1/webhooks/endpoints/" + id(id) + "/deliveries", params);
    }

    public JsonNode redeliver(Object deliveryId) {
        return httpPost("/api/v1/webhooks/deliveries/" + id(deliveryId) + "/redeliver", null);
    }
}
