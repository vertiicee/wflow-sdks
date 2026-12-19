package com.vertiice.wflow.resources;

import com.fasterxml.jackson.databind.JsonNode;
import com.vertiice.wflow.Wflow;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Map;

/** Contatos, etiquetas, importação e exportação CSV. */
public final class ContactsResource extends Resource {

    public ContactsResource(Wflow client) { super(client); }

    public JsonNode list() { return list(null); }

    /** Parâmetros usuais: {@code page}, {@code size}, {@code search}, {@code tag}. */
    public JsonNode list(Map<String, ?> params) { return httpGet("/api/v1/contacts", params); }

    /** Cria ou atualiza (esquema {@code ContactDto}: {@code name} e {@code phone} obrigatórios). */
    public JsonNode create(Object contact) { return httpPost("/api/v1/contacts", contact); }

    public JsonNode delete(Object id) { return httpDelete("/api/v1/contacts/" + id(id)); }

    public JsonNode tags() { return httpGet("/api/v1/contacts/tags", null); }

    public JsonNode importCsv(Path csv) {
        try {
            return importCsv(Files.readAllBytes(csv), csv.getFileName().toString());
        } catch (IOException e) {
            throw new UncheckedIOException("Não foi possível ler " + csv, e);
        }
    }

    public JsonNode importCsv(byte[] csv, String fileName) {
        return client.requestMultipart("/api/v1/contacts/import", "file", fileName, "text/csv", csv);
    }

    /** CSV completo da base; exige o escopo {@code contacts:export}. */
    public String export() { return client.requestText("GET", "/api/v1/contacts/export", null); }
}
