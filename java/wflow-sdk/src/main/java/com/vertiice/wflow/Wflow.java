package com.vertiice.wflow;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.databind.DeserializationFeature;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.vertiice.wflow.resources.CampaignsResource;
import com.vertiice.wflow.resources.ChannelsResource;
import com.vertiice.wflow.resources.ContactsResource;
import com.vertiice.wflow.resources.ConversationsResource;
import com.vertiice.wflow.resources.MediaResource;
import com.vertiice.wflow.resources.MessagesResource;
import com.vertiice.wflow.resources.PresetsResource;
import com.vertiice.wflow.resources.SchedulesResource;
import com.vertiice.wflow.resources.TemplatesResource;
import com.vertiice.wflow.resources.WebhookEndpointsResource;
import com.vertiice.wflow.resources.WorkflowsResource;

import java.io.IOException;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.StringJoiner;
import java.util.UUID;
import java.util.concurrent.ThreadLocalRandom;
import java.util.function.LongConsumer;

/**
 * Cliente do wflow. Thread-safe: crie um por aplicação e reutilize.
 *
 * <pre>{@code
 * Wflow wflow = Wflow.builder().apiKey(System.getenv("WFLOW_API_KEY")).build();
 * wflow.messages().send(SendMessageRequest.builder().to("5511987654321").text("Olá!").build());
 * }</pre>
 *
 * <p>Respostas chegam como {@link JsonNode}; converta para suas classes com {@link #json()}
 * ({@code wflow.json().treeToValue(node, MinhaClasse.class)}). Os campos seguem o OpenAPI publicado em
 * {@code https://wflow.vertiice.com/assets/dev/wflow-openapi.json}.
 */
public final class Wflow {

    public static final String VERSION = "0.1.0";
    public static final String DEFAULT_BASE_URL = "https://wflow.vertiice.com";

    private static final Set<String> IDEMPOTENT = Set.of("GET", "HEAD", "PUT", "DELETE");
    private static final Set<Integer> RETRYABLE_STATUS = Set.of(429, 502, 503, 504);
    /** Cabeçalhos que o java.net.http calcula sozinho e recusa receber. */
    private static final Set<String> RESTRICTED = Set.of("content-length", "host", "connection", "expect", "upgrade");
    private static final long BASE_DELAY_MS = 500;

    private final String apiKey;
    private final String baseUrl;
    private final Duration timeout;
    private final int maxRetries;
    private final HttpClient http;
    private final ObjectMapper mapper;
    private final LongConsumer sleeper;
    private final String userAgent;

    private final MessagesResource messages;
    private final ConversationsResource conversations;
    private final SchedulesResource schedules;
    private final MediaResource media;
    private final ContactsResource contacts;
    private final CampaignsResource campaigns;
    private final TemplatesResource templates;
    private final PresetsResource presets;
    private final ChannelsResource channels;
    private final WebhookEndpointsResource webhookEndpoints;
    private final WorkflowsResource workflows;

    private Wflow(Builder b) {
        if (b.apiKey == null || b.apiKey.isBlank()) {
            throw new IllegalArgumentException("apiKey é obrigatória (crie em Painel › Configurações › APIs e MCP).");
        }
        if (b.maxRetries < 0) throw new IllegalArgumentException("maxRetries não pode ser negativo.");
        this.apiKey = b.apiKey.trim();
        this.baseUrl = b.baseUrl.replaceAll("/+$", "");
        URI.create(this.baseUrl); // valida cedo
        this.timeout = b.timeout;
        this.maxRetries = b.maxRetries;
        this.http = b.httpClient != null ? b.httpClient
                : HttpClient.newBuilder().connectTimeout(b.timeout).followRedirects(HttpClient.Redirect.NEVER).build();
        this.mapper = new ObjectMapper()
                .setSerializationInclusion(JsonInclude.Include.NON_NULL)
                .configure(DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES, false);
        this.sleeper = b.sleeper != null ? b.sleeper : Wflow::sleep;
        this.userAgent = "wflow-sdk-java/" + VERSION + " (java/" + System.getProperty("java.version") + ")";

        this.messages = new MessagesResource(this);
        this.conversations = new ConversationsResource(this);
        this.schedules = new SchedulesResource(this);
        this.media = new MediaResource(this);
        this.contacts = new ContactsResource(this);
        this.campaigns = new CampaignsResource(this);
        this.templates = new TemplatesResource(this);
        this.presets = new PresetsResource(this);
        this.channels = new ChannelsResource(this);
        this.webhookEndpoints = new WebhookEndpointsResource(this);
        this.workflows = new WorkflowsResource(this);
    }

    public static Builder builder() {
        return new Builder();
    }

    public MessagesResource messages() { return messages; }
    public ConversationsResource conversations() { return conversations; }
    public SchedulesResource schedules() { return schedules; }
    public MediaResource media() { return media; }
    public ContactsResource contacts() { return contacts; }
    public CampaignsResource campaigns() { return campaigns; }
    public TemplatesResource templates() { return templates; }
    public PresetsResource presets() { return presets; }
    public ChannelsResource channels() { return channels; }
    public WebhookEndpointsResource webhookEndpoints() { return webhookEndpoints; }
    public WorkflowsResource workflows() { return workflows; }

    /** ObjectMapper do cliente, para converter respostas em classes próprias. */
    public ObjectMapper json() { return mapper; }

    public String baseUrl() { return baseUrl; }

    /**
     * Chama qualquer rota do contrato com autenticação, tratamento de erros e retries.
     *
     * @param method GET, POST, PUT, PATCH ou DELETE
     * @param path   caminho iniciado em {@code /api/v1/...}
     * @param body   objeto serializável em JSON (Map, record, JsonNode) ou {@code null}
     * @param query  parâmetros de query (valores {@code null} são omitidos) ou {@code null}
     */
    public JsonNode request(String method, String path, Object body, Map<String, ?> query) {
        return request(method, path, body, query, null);
    }

    /**
     * Igual a {@link #request(String, String, Object, Map)}, com {@code Idempotency-Key}. Com a chave, um POST
     * também é repetido em falhas transitórias, sem risco de duplicar o efeito.
     */
    public JsonNode request(String method, String path, Object body, Map<String, ?> query, String idempotencyKey) {
        HttpResponse<byte[]> res = send(method, path, query, idempotencyKey,
                body == null ? null : serialize(body), "application/json");
        return parse(res.body());
    }

    /** Rota que devolve texto (ex.: exportação CSV). */
    public String requestText(String method, String path, Map<String, ?> query) {
        HttpResponse<byte[]> res = send(method, path, query, null, null, null);
        return new String(res.body(), StandardCharsets.UTF_8);
    }

    /** Envia um arquivo em {@code multipart/form-data} no campo {@code fieldName}. */
    public JsonNode requestMultipart(String path, String fieldName, String fileName, String contentType, byte[] bytes) {
        String boundary = "wflow-" + UUID.randomUUID();
        String safeName = fileName.replace("\"", "").replace("\r", "").replace("\n", "");
        byte[] head = ("--" + boundary + "\r\nContent-Disposition: form-data; name=\"" + fieldName + "\"; filename=\""
                + safeName + "\"\r\nContent-Type: " + contentType + "\r\n\r\n").getBytes(StandardCharsets.UTF_8);
        byte[] tail = ("\r\n--" + boundary + "--\r\n").getBytes(StandardCharsets.UTF_8);
        byte[] payload = new byte[head.length + bytes.length + tail.length];
        System.arraycopy(head, 0, payload, 0, head.length);
        System.arraycopy(bytes, 0, payload, head.length, bytes.length);
        System.arraycopy(tail, 0, payload, head.length + bytes.length, tail.length);
        HttpResponse<byte[]> res = send("POST", path, null, null, payload, "multipart/form-data; boundary=" + boundary);
        return parse(res.body());
    }

    /**
     * PUT direto na URL pré-assinada do armazenamento: só os {@code uploadHeaders} devolvidos pela API, sem a chave do
     * wflow (a URL é de outro host). {@code Content-Length} é o tamanho real, calculado pelo HttpClient.
     */
    public void putPresigned(String uploadUrl, byte[] bytes, Map<String, String> uploadHeaders) {
        HttpRequest.Builder rb = HttpRequest.newBuilder(URI.create(uploadUrl))
                .timeout(timeout)
                .PUT(HttpRequest.BodyPublishers.ofByteArray(bytes));
        if (uploadHeaders != null) {
            uploadHeaders.forEach((k, v) -> {
                String lower = k.toLowerCase(Locale.ROOT);
                if (!RESTRICTED.contains(lower) && !lower.equals("authorization")) rb.header(k, v);
            });
        }
        HttpResponse<byte[]> res = execute(rb.build(), true);
        if (res.statusCode() >= 300) {
            throw new WflowException("O armazenamento recusou o envio do arquivo (HTTP " + res.statusCode()
                    + "). A URL pode ter expirado: peça um novo upload.");
        }
    }

    // ------------------------------------------------------------------------------------------------ transporte

    private HttpResponse<byte[]> send(String method, String path, Map<String, ?> query, String idempotencyKey,
                                      byte[] body, String contentType) {
        String m = method.toUpperCase(Locale.ROOT);
        HttpRequest.Builder rb = HttpRequest.newBuilder(URI.create(baseUrl + path + queryString(query)))
                .timeout(timeout)
                .header("Authorization", "Bearer " + apiKey)
                .header("Accept", "application/json")
                .header("User-Agent", userAgent);
        if (idempotencyKey != null && !idempotencyKey.isBlank()) rb.header("Idempotency-Key", idempotencyKey);
        if (body != null) {
            rb.header("Content-Type", contentType);
            rb.method(m, HttpRequest.BodyPublishers.ofByteArray(body));
        } else {
            rb.method(m, HttpRequest.BodyPublishers.noBody());
        }
        boolean retryable = IDEMPOTENT.contains(m) || (idempotencyKey != null && !idempotencyKey.isBlank());
        HttpResponse<byte[]> res = execute(rb.build(), retryable);
        if (res.statusCode() >= 400) {
            throw WflowApiException.from(res.statusCode(), new String(res.body(), StandardCharsets.UTF_8),
                    res.headers().firstValue("Retry-After").orElse(null), mapper);
        }
        return res;
    }

    private HttpResponse<byte[]> execute(HttpRequest request, boolean retryable) {
        int attempt = 0;
        while (true) {
            HttpResponse<byte[]> res;
            try {
                res = http.send(request, HttpResponse.BodyHandlers.ofByteArray());
            } catch (IOException e) {
                if (retryable && attempt < maxRetries) {
                    sleeper.accept(backoff(attempt, null));
                    attempt++;
                    continue;
                }
                throw new WflowException.Network("Falha de rede ao chamar " + request.uri().getHost() + ": "
                        + e.getMessage(), e);
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
                throw new WflowException.Network("Chamada interrompida.", e);
            }
            if (retryable && RETRYABLE_STATUS.contains(res.statusCode()) && attempt < maxRetries) {
                sleeper.accept(backoff(attempt, WflowApiException.parseRetryAfter(
                        res.headers().firstValue("Retry-After").orElse(null))));
                attempt++;
                continue;
            }
            return res;
        }
    }

    /** Exponencial com jitter (500 ms, 1 s, 2 s… + até 500 ms), ou o {@code Retry-After} informado. */
    static long backoff(int attempt, Long retryAfterSeconds) {
        if (retryAfterSeconds != null) return Math.min(retryAfterSeconds, 60L) * 1000L;
        return BASE_DELAY_MS * (1L << Math.min(attempt, 6)) + ThreadLocalRandom.current().nextLong(BASE_DELAY_MS);
    }

    private static void sleep(long ms) {
        try {
            Thread.sleep(ms);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        }
    }

    private byte[] serialize(Object body) {
        try {
            return mapper.writeValueAsBytes(body);
        } catch (IOException e) {
            throw new WflowException("Não foi possível serializar o corpo da requisição em JSON.", e);
        }
    }

    private JsonNode parse(byte[] body) {
        if (body == null || body.length == 0) return mapper.nullNode();
        try {
            return mapper.readTree(body);
        } catch (IOException e) {
            return mapper.getNodeFactory().textNode(new String(body, StandardCharsets.UTF_8));
        }
    }

    private static String queryString(Map<String, ?> query) {
        if (query == null || query.isEmpty()) return "";
        StringJoiner sj = new StringJoiner("&", "?", "");
        query.forEach((k, v) -> {
            if (v == null) return;
            if (v instanceof Iterable<?> it) {
                for (Object item : it) sj.add(enc(k) + "=" + enc(String.valueOf(item)));
            } else {
                sj.add(enc(k) + "=" + enc(String.valueOf(v)));
            }
        });
        return sj.length() == 1 ? "" : sj.toString();
    }

    private static String enc(String s) {
        return URLEncoder.encode(s, StandardCharsets.UTF_8).replace("+", "%20");
    }

    /** Codifica um id ou telefone para uso como segmento de caminho. */
    public static String segment(Object value) {
        return enc(String.valueOf(Objects.requireNonNull(value, "id")));
    }

    /** Mascara a chave: {@code wf_…abcd}. */
    static String mask(String key) {
        return key.length() <= 8 ? "wf_…" : "wf_…" + key.substring(key.length() - 4);
    }

    @Override
    public String toString() {
        return "Wflow(baseUrl=" + baseUrl + ", apiKey=" + mask(apiKey) + ")";
    }

    public static final class Builder {
        private String apiKey;
        private String baseUrl = DEFAULT_BASE_URL;
        private Duration timeout = Duration.ofSeconds(30);
        private int maxRetries = 2;
        private HttpClient httpClient;
        private LongConsumer sleeper;

        private Builder() {
        }

        public Builder apiKey(String apiKey) { this.apiKey = apiKey; return this; }

        public Builder baseUrl(String baseUrl) { this.baseUrl = Objects.requireNonNull(baseUrl); return this; }

        public Builder timeout(Duration timeout) { this.timeout = Objects.requireNonNull(timeout); return this; }

        /** Novas tentativas em 429/502/503/504 e falhas de rede (padrão 2). */
        public Builder maxRetries(int maxRetries) { this.maxRetries = maxRetries; return this; }

        /** HttpClient próprio (proxy, SSLContext, executor). */
        public Builder httpClient(HttpClient httpClient) { this.httpClient = httpClient; return this; }

        /** Troca a espera entre tentativas (útil em testes). */
        public Builder sleeper(LongConsumer sleeper) { this.sleeper = sleeper; return this; }

        public Wflow build() { return new Wflow(this); }
    }
}
