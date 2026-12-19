package com.vertiice.wflow.resources;

import com.fasterxml.jackson.databind.JsonNode;
import com.vertiice.wflow.Wflow;

import java.util.Map;

/** Canais WhatsApp conectados ({@code channels:read}). */
public final class ChannelsResource extends Resource {

    public ChannelsResource(Wflow client) { super(client); }

    public JsonNode status() { return httpGet("/api/v1/channels/meta/status", null); }

    public JsonNode integrations() { return httpGet("/api/v1/channels/meta/integrations", null); }

    /** Números conectados; use o {@code id} como {@code phoneNumberId} no envio. */
    public JsonNode phoneNumbers() { return httpGet("/api/v1/channels/meta/phone-numbers", null); }
}
