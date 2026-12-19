package com.vertiice.wflow.resources;

import com.fasterxml.jackson.databind.JsonNode;
import com.vertiice.wflow.Wflow;

import java.util.Map;

/** Campanhas ({@code campaigns:read} / {@code campaigns:write}). */
public final class CampaignsResource extends Resource {

    public CampaignsResource(Wflow client) { super(client); }

    public JsonNode list() { return list(null); }

    public JsonNode list(Map<String, ?> params) { return httpGet("/api/v1/campaigns", params); }

    public JsonNode get(Object id) { return httpGet("/api/v1/campaigns/" + id(id), null); }

    public JsonNode create(Object request) { return httpPost("/api/v1/campaigns", request); }

    public JsonNode pause(Object id) { return httpPost("/api/v1/campaigns/" + id(id) + "/pause", null); }

    public JsonNode resume(Object id) { return httpPost("/api/v1/campaigns/" + id(id) + "/resume", null); }

    public JsonNode cancel(Object id) { return httpPost("/api/v1/campaigns/" + id(id) + "/cancel", null); }
}
