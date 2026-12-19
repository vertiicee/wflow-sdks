package com.vertiice.wflow;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;

import java.util.ArrayList;
import java.util.List;

/**
 * Resposta de erro da API (RFC 9457 Problem Details): {@code type, title, status, detail, code, traceId} e, em
 * validação, {@code errors[]} com {@code field} e {@code message}.
 *
 * <p>Há uma subclasse por status comum ({@link Unauthorized}, {@link Forbidden}, {@link NotFound}, {@link Conflict},
 * {@link Validation}, {@link RateLimited}); os demais chegam como {@code WflowApiException}.
 */
public class WflowApiException extends WflowException {

    /** Erro de validação de um campo (ex.: {@code listMenu.sections[0].rows[2].title}). */
    public record FieldError(String field, String message) {
    }

    private final int status;
    private final String code;
    private final String title;
    private final String detail;
    private final String traceId;
    private final String type;
    private final List<FieldError> errors;
    private final String rawBody;
    private final Long retryAfterSeconds;

    protected WflowApiException(int status, String code, String title, String detail, String traceId, String type,
                                List<FieldError> errors, String rawBody, Long retryAfterSeconds) {
        super(buildMessage(status, code, title, detail, traceId));
        this.status = status;
        this.code = code;
        this.title = title;
        this.detail = detail;
        this.traceId = traceId;
        this.type = type;
        this.errors = List.copyOf(errors);
        this.rawBody = rawBody;
        this.retryAfterSeconds = retryAfterSeconds;
    }

    public int status() { return status; }

    /** Código estável do erro (ex.: {@code template_not_found}); use-o em vez do texto para decidir o que fazer. */
    public String code() { return code; }

    public String title() { return title; }

    public String detail() { return detail; }

    /** Identificador da requisição; informe ao suporte da Vertiice. */
    public String traceId() { return traceId; }

    public String type() { return type; }

    public List<FieldError> errors() { return errors; }

    public String rawBody() { return rawBody; }

    /** Valor de {@code Retry-After}, em segundos, quando a API informou. */
    public Long retryAfterSeconds() { return retryAfterSeconds; }

    /** 403 com chave válida: quase sempre falta o escopo exigido pela rota. */
    public boolean isMissingScope() { return status == 403; }

    private static String buildMessage(int status, String code, String title, String detail, String traceId) {
        StringBuilder sb = new StringBuilder();
        sb.append(switch (status) {
            case 401 -> "Não autenticado (401): chave de API ausente, inválida, revogada ou expirada.";
            case 403 -> "Acesso negado (403): a chave não tem o escopo exigido por esta rota.";
            case 404 -> "Recurso não encontrado (404).";
            case 409 -> "Conflito (409).";
            case 422 -> "Dados inválidos (422).";
            case 429 -> "Limite de requisições atingido (429).";
            default -> "Erro da API do wflow (" + status + ").";
        });
        if (detail != null && !detail.isBlank()) {
            sb.append(' ').append(detail);
        } else if (title != null && !title.isBlank()) {
            sb.append(' ').append(title);
        }
        if (code != null) sb.append(" [code=").append(code).append(']');
        if (traceId != null) sb.append(" [traceId=").append(traceId).append(']');
        return sb.toString();
    }

    /** Monta a exceção certa a partir do status e do corpo da resposta (JSON ou não). */
    static WflowApiException from(int status, String body, String retryAfterHeader, ObjectMapper mapper) {
        JsonNode node = null;
        if (body != null && !body.isBlank()) {
            try {
                node = mapper.readTree(body);
            } catch (Exception ignored) {
                // corpo não-JSON (ex.: página de erro do proxy): segue só com o status
            }
        }
        String code = text(node, "code");
        String title = text(node, "title");
        String detail = text(node, "detail");
        String traceId = text(node, "traceId");
        String type = text(node, "type");
        List<FieldError> errors = new ArrayList<>();
        if (node != null && node.path("errors").isArray()) {
            for (JsonNode e : node.path("errors")) {
                errors.add(new FieldError(text(e, "field"), text(e, "message")));
            }
        }
        Long retryAfter = parseRetryAfter(retryAfterHeader);
        return switch (status) {
            case 401 -> new Unauthorized(status, code, title, detail, traceId, type, errors, body, retryAfter);
            case 403 -> new Forbidden(status, code, title, detail, traceId, type, errors, body, retryAfter);
            case 404 -> new NotFound(status, code, title, detail, traceId, type, errors, body, retryAfter);
            case 409 -> new Conflict(status, code, title, detail, traceId, type, errors, body, retryAfter);
            case 400, 422 -> new Validation(status, code, title, detail, traceId, type, errors, body, retryAfter);
            case 429 -> new RateLimited(status, code, title, detail, traceId, type, errors, body, retryAfter);
            default -> new WflowApiException(status, code, title, detail, traceId, type, errors, body, retryAfter);
        };
    }

    static Long parseRetryAfter(String header) {
        if (header == null || header.isBlank()) return null;
        try {
            return Math.max(0L, Long.parseLong(header.trim()));
        } catch (NumberFormatException e) {
            return null; // formato de data HTTP: ignorado, vale o backoff padrão
        }
    }

    private static String text(JsonNode node, String field) {
        if (node == null) return null;
        JsonNode v = node.get(field);
        return v == null || v.isNull() ? null : v.asText();
    }

    public static final class Unauthorized extends WflowApiException {
        Unauthorized(int s, String c, String ti, String d, String tr, String ty, List<FieldError> e, String b, Long r) {
            super(s, c, ti, d, tr, ty, e, b, r);
        }
    }

    public static final class Forbidden extends WflowApiException {
        Forbidden(int s, String c, String ti, String d, String tr, String ty, List<FieldError> e, String b, Long r) {
            super(s, c, ti, d, tr, ty, e, b, r);
        }
    }

    public static final class NotFound extends WflowApiException {
        NotFound(int s, String c, String ti, String d, String tr, String ty, List<FieldError> e, String b, Long r) {
            super(s, c, ti, d, tr, ty, e, b, r);
        }
    }

    public static final class Conflict extends WflowApiException {
        Conflict(int s, String c, String ti, String d, String tr, String ty, List<FieldError> e, String b, Long r) {
            super(s, c, ti, d, tr, ty, e, b, r);
        }
    }

    /** 400 ou 422; {@link #errors()} traz os campos rejeitados. */
    public static final class Validation extends WflowApiException {
        Validation(int s, String c, String ti, String d, String tr, String ty, List<FieldError> e, String b, Long r) {
            super(s, c, ti, d, tr, ty, e, b, r);
        }
    }

    public static final class RateLimited extends WflowApiException {
        RateLimited(int s, String c, String ti, String d, String tr, String ty, List<FieldError> e, String b, Long r) {
            super(s, c, ti, d, tr, ty, e, b, r);
        }
    }
}
