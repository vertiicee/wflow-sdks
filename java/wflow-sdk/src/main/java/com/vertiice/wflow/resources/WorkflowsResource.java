package com.vertiice.wflow.resources;

import com.fasterxml.jackson.databind.JsonNode;
import com.vertiice.wflow.Wflow;

import java.util.Map;

/** Fluxos do orquestrador ({@code orchestrator:read} / {@code orchestrator:write}). */
public final class WorkflowsResource extends Resource {

    public WorkflowsResource(Wflow client) { super(client); }

    public JsonNode list() { return httpGet("/api/v1/orchestrator/workflows", null); }

    /** Cria ou atualiza (com {@code id} no corpo). */
    public JsonNode create(Object request) { return httpPost("/api/v1/orchestrator/workflows", request); }

    /** Valida sem salvar; erros apontam o passo. */
    public JsonNode validate(Object request) { return httpPost("/api/v1/orchestrator/workflows/validate", request); }

    /** Execução simulada, sem efeitos externos; devolve o rastro passo a passo. */
    public JsonNode test(Object request) { return httpPost("/api/v1/orchestrator/workflows/test", request); }

    public JsonNode toggle(Object id) { return httpPost("/api/v1/orchestrator/workflows/" + id(id) + "/toggle", null); }

    public JsonNode delete(Object id) { return httpDelete("/api/v1/orchestrator/workflows/" + id(id)); }

    public JsonNode executions() { return executions(null); }

    public JsonNode executions(Map<String, ?> params) { return httpGet("/api/v1/orchestrator/executions", params); }

    /** Gatilhos e blocos disponíveis, com o esquema dos campos. */
    public JsonNode catalog() { return httpGet("/api/v1/orchestrator/catalog", null); }

    /** Modelos prontos de fluxo. */
    public JsonNode recipes() { return httpGet("/api/v1/orchestrator/recipes", null); }
}
