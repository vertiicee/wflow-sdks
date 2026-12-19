package com.vertiice.wflow.resources;

import com.fasterxml.jackson.databind.JsonNode;
import com.vertiice.wflow.Wflow;

import java.util.Map;

/** Mensagens agendadas. */
public final class SchedulesResource extends Resource {

    public SchedulesResource(Wflow client) { super(client); }

    public JsonNode list() { return list(null); }

    public JsonNode list(Map<String, ?> params) { return httpGet("/api/v1/schedules", params); }

    public JsonNode create(Object request) { return httpPost("/api/v1/schedules", request); }

    public JsonNode delete(Object id) { return httpDelete("/api/v1/schedules/" + id(id)); }
}
