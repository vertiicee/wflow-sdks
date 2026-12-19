package com.vertiice.wflow.resources;

import com.fasterxml.jackson.databind.JsonNode;
import com.vertiice.wflow.Wflow;

import java.util.Map;

/** Base dos grupos de rotas: delega ao cliente, que aplica autenticação, erros e retries. */
abstract class Resource {

    protected final Wflow client;

    Resource(Wflow client) {
        this.client = client;
    }

    protected JsonNode httpGet(String path, Map<String, ?> query) {
        return client.request("GET", path, null, query);
    }

    protected JsonNode httpPost(String path, Object body) {
        return client.request("POST", path, body, null);
    }

    protected JsonNode httpPost(String path, Object body, String idempotencyKey) {
        return client.request("POST", path, body, null, idempotencyKey);
    }

    protected JsonNode httpPut(String path, Object body) {
        return client.request("PUT", path, body, null);
    }

    protected JsonNode httpPatch(String path, Object body) {
        return client.request("PATCH", path, body, null);
    }

    protected JsonNode httpDelete(String path) {
        return client.request("DELETE", path, null, null);
    }

    protected static String id(Object value) {
        return Wflow.segment(value);
    }
}
