package com.vertiice.wflow.resources;

import com.fasterxml.jackson.databind.JsonNode;
import com.vertiice.wflow.Wflow;

import java.util.Map;

/** Templates oficiais da Meta (criar, editar, apagar e sincronizar). */
public final class TemplatesResource extends Resource {

    public TemplatesResource(Wflow client) { super(client); }

    public JsonNode list() { return list(null); }

    public JsonNode list(Map<String, ?> params) { return httpGet("/api/v1/templates", params); }

    public JsonNode get(Object id) { return httpGet("/api/v1/templates/" + id(id), null); }

    /** Cria e envia para aprovação da Meta. */
    public JsonNode create(Object request) { return httpPost("/api/v1/templates", request); }

    public JsonNode update(Object id, Object request) { return httpPut("/api/v1/templates/" + id(id), request); }

    /** O nome apagado não pode ser reutilizado na Meta por 30 dias. */
    public JsonNode delete(Object id) { return httpDelete("/api/v1/templates/" + id(id)); }

    /** Atualiza status e conteúdo a partir da Meta. */
    public JsonNode sync() { return httpPost("/api/v1/templates/sync", null); }
}
