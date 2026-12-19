package com.vertiice.wflow.resources;

import com.fasterxml.jackson.databind.JsonNode;
import com.vertiice.wflow.Wflow;

import java.util.Map;

/** Conversas e histórico por contato ({@code messages:read}). */
public final class ConversationsResource extends Resource {

    public ConversationsResource(Wflow client) { super(client); }

    public JsonNode list() { return list(null); }

    public JsonNode list(Map<String, ?> params) { return httpGet("/api/v1/conversations", params); }

    public JsonNode messages(String phone) { return messages(phone, null); }

    public JsonNode messages(String phone, Map<String, ?> params) {
        return httpGet("/api/v1/conversations/" + id(phone) + "/messages", params);
    }
}
