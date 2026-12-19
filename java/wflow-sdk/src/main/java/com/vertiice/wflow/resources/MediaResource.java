package com.vertiice.wflow.resources;

import com.fasterxml.jackson.databind.JsonNode;
import com.vertiice.wflow.Wflow;
import com.vertiice.wflow.WflowException;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.LinkedHashMap;
import java.util.Map;

/** Biblioteca de mídia: upload para o armazenamento do wflow e uso como anexo. */
public final class MediaResource extends Resource {

    public MediaResource(Wflow client) { super(client); }

    /** Tipos e tamanhos aceitos por categoria (imagem, vídeo, áudio, documento, figurinha). */
    public JsonNode policy() { return httpGet("/api/v1/media/policy", null); }

    public JsonNode list() { return list(null); }

    public JsonNode list(Map<String, ?> params) { return httpGet("/api/v1/media", params); }

    public JsonNode delete(Object id) { return httpDelete("/api/v1/media/" + id(id)); }

    /** Envia um arquivo do disco (o tipo MIME é detectado pelo sistema; informe-o se vier vazio). */
    public JsonNode upload(Path file, String mimeType) {
        try {
            String mime = mimeType != null ? mimeType : Files.probeContentType(file);
            if (mime == null) throw new IllegalArgumentException("Não foi possível detectar o tipo de " + file
                    + ": informe mimeType.");
            return upload(Files.readAllBytes(file), file.getFileName().toString(), mime);
        } catch (IOException e) {
            throw new UncheckedIOException("Não foi possível ler " + file, e);
        }
    }

    /**
     * Fluxo completo: (1) pede a URL de envio, (2) faz PUT dos bytes direto no armazenamento, sem a chave do wflow e
     * com exatamente os cabeçalhos devolvidos, (3) confirma. Devolve a mídia com {@code id} e {@code publicUrl}.
     */
    public JsonNode upload(byte[] bytes, String fileName, String mimeType) {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("fileName", fileName);
        body.put("mimeType", mimeType);
        body.put("sizeBytes", bytes.length);
        JsonNode init = httpPost("/api/v1/media/uploads", body);
        String id = init.path("id").asText(null);
        String uploadUrl = init.path("uploadUrl").asText(null);
        if (id == null || uploadUrl == null) {
            throw new WflowException("Resposta inesperada ao iniciar o upload: faltam id/uploadUrl.");
        }
        Map<String, String> headers = new LinkedHashMap<>();
        init.path("uploadHeaders").fields().forEachRemaining(e -> headers.put(e.getKey(), e.getValue().asText()));
        client.putPresigned(uploadUrl, bytes, headers);
        return httpPost("/api/v1/media/" + id(id) + "/complete", null);
    }
}
