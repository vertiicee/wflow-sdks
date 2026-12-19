package com.vertiice.wflow;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.io.IOException;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Deque;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;

/** Cliente REST contra um servidor HTTP local (sem rede externa). */
class WflowClientTest {

    private static final String KEY = "wf_test_abcdefghijklmnop1234";
    private static final ObjectMapper MAPPER = new ObjectMapper();

    record Received(String method, String path, Map<String, List<String>> headers, byte[] body) {
        String header(String name) {
            return headers.entrySet().stream().filter(e -> e.getKey().equalsIgnoreCase(name))
                    .map(e -> e.getValue().get(0)).findFirst().orElse(null);
        }
    }

    record Reply(int status, String body, Map<String, String> headers) {
        static Reply json(int status, String body) { return new Reply(status, body, Map.of()); }
    }

    private HttpServer server;
    private final Deque<Reply> replies = new ArrayDeque<>();
    private final List<Received> received = new ArrayList<>();
    private Wflow wflow;

    @BeforeEach
    void start() throws IOException {
        server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/", this::handle);
        server.start();
        wflow = Wflow.builder().apiKey(KEY).baseUrl(base()).maxRetries(2).sleeper(ms -> { }).build();
    }

    @AfterEach
    void stop() {
        server.stop(0);
    }

    private String base() {
        return "http://127.0.0.1:" + server.getAddress().getPort();
    }

    private void handle(HttpExchange ex) throws IOException {
        byte[] body = ex.getRequestBody().readAllBytes();
        synchronized (received) {
            received.add(new Received(ex.getRequestMethod(), ex.getRequestURI().toString(),
                    Map.copyOf(ex.getRequestHeaders()), body));
        }
        Reply r = replies.isEmpty() ? Reply.json(500, "{}") : replies.poll();
        r.headers().forEach((k, v) -> ex.getResponseHeaders().add(k, v));
        ex.getResponseHeaders().add("Content-Type", "application/json");
        byte[] out = r.body().getBytes(StandardCharsets.UTF_8);
        ex.sendResponseHeaders(r.status(), out.length == 0 ? -1 : out.length);
        if (out.length > 0) ex.getResponseBody().write(out);
        ex.close();
    }

    @Test
    void sendSerializesBodyAndHeaders() throws IOException {
        replies.add(Reply.json(200, "{\"success\":true,\"messageId\":\"wamid.1\",\"status\":\"SENT\"}"));
        JsonNode res = wflow.messages().send(SendMessageRequest.builder()
                .to("5511999998888").text("Olá").button("b1", "Confirmar").build(), "pedido-9482");

        assertEquals("wamid.1", res.path("messageId").asText());
        Received r = received.get(0);
        assertEquals("POST", r.method());
        assertEquals("/api/v1/messages/send", r.path());
        assertEquals("Bearer " + KEY, r.header("Authorization"));
        assertEquals("pedido-9482", r.header("Idempotency-Key"));
        assertTrue(r.header("User-Agent").startsWith("wflow-sdk-java/0.1.0"));
        assertEquals(MAPPER.readTree("{\"to\":\"5511999998888\",\"text\":\"Olá\",\"buttons\":[{\"id\":\"b1\",\"title\":\"Confirmar\"}]}"),
                MAPPER.readTree(r.body()));
    }

    @Test
    void extraFieldsAndTemplateAreSerialized() throws IOException {
        replies.add(Reply.json(200, "{}"));
        wflow.messages().send(SendMessageRequest.builder().to("5511999998888")
                .template(SendMessageRequest.Template.of("pedido_postado", "pt_BR", "João"))
                .field("customFlag", Map.of("a", 1)).build());
        JsonNode sent = MAPPER.readTree(received.get(0).body());
        assertEquals("pedido_postado", sent.path("template").path("name").asText());
        assertEquals("João", sent.path("template").path("bodyParameters").get(0).asText());
        assertFalse(sent.path("template").has("headerParameters"));
        assertEquals(1, sent.path("customFlag").path("a").asInt());
        assertFalse(sent.has("buttons"));
    }

    @Test
    void toStringMasksKey() {
        assertFalse(wflow.toString().contains(KEY));
        assertTrue(wflow.toString().contains("wf_…1234"));
    }

    @Test
    void problemDetailsBecomeTypedException() {
        replies.add(Reply.json(404, "{\"title\":\"Not Found\",\"status\":404,\"detail\":\"Template não encontrado.\","
                + "\"code\":\"template_not_found\",\"traceId\":\"abc123\"}"));
        WflowApiException.NotFound e = assertThrows(WflowApiException.NotFound.class, () -> wflow.templates().get("x"));
        assertEquals(404, e.status());
        assertEquals("template_not_found", e.code());
        assertEquals("abc123", e.traceId());
    }

    @Test
    void validationCarriesFieldErrors() {
        replies.add(Reply.json(422, "{\"status\":422,\"code\":\"validation_failed\",\"errors\":[{\"field\":\"to\",\"message\":\"inválido\"}]}"));
        WflowApiException.Validation e = assertThrows(WflowApiException.Validation.class,
                () -> wflow.messages().send(Map.of("to", "x", "text", "a")));
        assertEquals("to", e.errors().get(0).field());
    }

    @Test
    void forbiddenMentionsScope() {
        replies.add(Reply.json(403, "{\"status\":403,\"code\":\"forbidden\"}"));
        WflowApiException e = assertThrows(WflowApiException.Forbidden.class, () -> wflow.contacts().export());
        assertTrue(e.getMessage().contains("escopo"));
        assertTrue(e.isMissingScope());
    }

    @Test
    void getRetriesOn503() {
        replies.add(Reply.json(503, ""));
        replies.add(Reply.json(503, ""));
        replies.add(Reply.json(200, "[{\"id\":\"n1\"}]"));
        assertEquals("n1", wflow.channels().phoneNumbers().get(0).path("id").asText());
        assertEquals(3, received.size());
    }

    @Test
    void retryAfterIsHonored() {
        List<Long> waits = new ArrayList<>();
        Wflow w = Wflow.builder().apiKey(KEY).baseUrl(base()).sleeper(waits::add).build();
        replies.add(new Reply(429, "{}", Map.of("Retry-After", "3")));
        replies.add(Reply.json(200, "[]"));
        w.campaigns().list();
        assertEquals(List.of(3000L), waits);
    }

    @Test
    void postWithoutIdempotencyKeyIsNotRetried() {
        replies.add(Reply.json(503, "{\"status\":503}"));
        replies.add(Reply.json(200, "{}"));
        WflowApiException e = assertThrows(WflowApiException.class,
                () -> wflow.messages().send(Map.of("to", "5511999998888", "text", "Olá")));
        assertEquals(503, e.status());
        assertEquals(1, received.size());
    }

    @Test
    void postWithIdempotencyKeyIsRetried() {
        replies.add(Reply.json(503, ""));
        replies.add(Reply.json(200, "{\"success\":true}"));
        assertTrue(wflow.messages().send(Map.of("to", "5511999998888", "text", "Olá"), "k1").path("success").asBoolean());
        assertEquals(2, received.size());
    }

    @Test
    void mediaUploadRunsThreeStepsWithoutApiKeyOnPut() throws IOException {
        byte[] data = "%PDF-1.4 conteudo".getBytes(StandardCharsets.UTF_8);
        replies.add(Reply.json(200, "{\"id\":\"m1\",\"uploadUrl\":\"" + base() + "/bucket/obj?X-Amz-Signature=1\","
                + "\"uploadHeaders\":{\"Content-Type\":\"application/pdf\"},\"expiresAt\":\"2026-12-19T00:00:00Z\"}"));
        replies.add(Reply.json(200, ""));
        replies.add(Reply.json(200, "{\"id\":\"m1\",\"publicUrl\":\"https://s3.teste/bucket/obj\"}"));

        JsonNode media = wflow.media().upload(data, "nota.pdf", "application/pdf");

        assertEquals("https://s3.teste/bucket/obj", media.path("publicUrl").asText());
        assertEquals(MAPPER.readTree("{\"fileName\":\"nota.pdf\",\"mimeType\":\"application/pdf\",\"sizeBytes\":" + data.length + "}"),
                MAPPER.readTree(received.get(0).body()));
        Received put = received.get(1);
        assertEquals("PUT", put.method());
        assertEquals("/bucket/obj?X-Amz-Signature=1", put.path());
        assertNull(put.header("Authorization"));
        assertEquals(String.valueOf(data.length), put.header("Content-Length"));
        assertEquals("application/pdf", put.header("Content-Type"));
        assertArrayEquals(data, put.body());
        assertEquals("/api/v1/media/m1/complete", received.get(2).path());
    }

    @Test
    void importCsvSendsMultipart() {
        replies.add(Reply.json(200, "{\"imported\":1}"));
        wflow.contacts().importCsv("name,phone\nJoão,5511999998888\n".getBytes(StandardCharsets.UTF_8), "base.csv");
        Received r = received.get(0);
        assertTrue(r.header("Content-Type").startsWith("multipart/form-data; boundary="));
        String body = new String(r.body(), StandardCharsets.UTF_8);
        assertTrue(body.contains("name=\"file\"; filename=\"base.csv\""));
        assertTrue(body.contains("João,5511999998888"));
    }

    @Test
    void queryParamsAreEncodedAndNullsDropped() {
        replies.add(Reply.json(200, "[]"));
        java.util.HashMap<String, Object> q = new java.util.HashMap<>();
        q.put("search", "joão silva");
        q.put("tag", null);
        wflow.contacts().list(q);
        assertEquals("/api/v1/contacts?search=jo%C3%A3o%20silva", received.get(0).path());
    }
}
