package com.vertiice.wflow.resources;

import com.fasterxml.jackson.databind.JsonNode;
import com.vertiice.wflow.Wflow;

import java.util.Map;

/** Modelos rápidos internos ({@code /api/v1/message-presets}). */
public final class PresetsResource extends Resource {

    public PresetsResource(Wflow client) { super(client); }

    public JsonNode list() { return list(null); }

    public JsonNode list(Map<String, ?> params) { return httpGet("/api/v1/message-presets", params); }

    public JsonNode get(Object id) { return httpGet("/api/v1/message-presets/" + id(id), null); }

    public JsonNode create(Object request) { return httpPost("/api/v1/message-presets", request); }

    public JsonNode update(Object id, Object request) { return httpPut("/api/v1/message-presets/" + id(id), request); }

    public JsonNode delete(Object id) { return httpDelete("/api/v1/message-presets/" + id(id)); }

    public JsonNode duplicate(Object id) { return httpPost("/api/v1/message-presets/" + id(id) + "/duplicate", null); }
}
