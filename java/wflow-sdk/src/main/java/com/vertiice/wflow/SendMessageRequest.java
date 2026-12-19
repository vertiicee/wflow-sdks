package com.vertiice.wflow;

import com.fasterxml.jackson.annotation.JsonAnyGetter;
import com.fasterxml.jackson.annotation.JsonInclude;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Corpo de {@code POST /api/v1/messages/send} (esquema {@code SendFriendlyMessageRequest}).
 *
 * <p>Campos comuns têm método próprio; os demais do contrato ({@code listMenu}, {@code media},
 * {@code template.buttonParameters}…) entram por {@link Builder#field(String, Object)}.
 */
@JsonInclude(JsonInclude.Include.NON_EMPTY)
public final class SendMessageRequest {

    /** Botão de resposta rápida (até 3; título com até 20 caracteres). */
    public record Button(String id, String title) {
    }

    /** Anexo já enviado ({@code mediaId}) ou por URL pública; uma mensagem é enviada por anexo, na ordem. */
    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record Attachment(String mediaId, String url, String kind, String caption, String fileName) {
        public static Attachment ofMedia(String mediaId) { return new Attachment(mediaId, null, null, null, null); }

        public static Attachment ofMedia(String mediaId, String caption) {
            return new Attachment(mediaId, null, null, caption, null);
        }
    }

    /** Template aprovado pela Meta; os parâmetros preenchem {@code {{1}}, {{2}}…} na ordem. */
    @JsonInclude(JsonInclude.Include.NON_EMPTY)
    public record Template(String name, String language, List<String> headerParameters, List<String> bodyParameters) {
        public static Template of(String name, String language, String... bodyParameters) {
            return new Template(name, language, List.of(), List.of(bodyParameters));
        }
    }

    private final String to;
    private final String text;
    private final Boolean previewUrl;
    private final String phoneNumberId;
    private final String customId;
    private final List<Button> buttons;
    private final List<Attachment> attachments;
    private final Template template;
    private final Map<String, Object> extra;

    private SendMessageRequest(Builder b) {
        if (b.to == null || b.to.isBlank()) throw new IllegalArgumentException("'to' é obrigatório.");
        this.to = b.to;
        this.text = b.text;
        this.previewUrl = b.previewUrl;
        this.phoneNumberId = b.phoneNumberId;
        this.customId = b.customId;
        this.buttons = List.copyOf(b.buttons);
        this.attachments = List.copyOf(b.attachments);
        this.template = b.template;
        this.extra = Map.copyOf(b.extra);
    }

    public static Builder builder() { return new Builder(); }

    public String getTo() { return to; }
    public String getText() { return text; }
    public Boolean getPreviewUrl() { return previewUrl; }
    public String getPhoneNumberId() { return phoneNumberId; }
    public String getCustomId() { return customId; }
    public List<Button> getButtons() { return buttons; }
    public List<Attachment> getAttachments() { return attachments; }
    public Template getTemplate() { return template; }

    @JsonAnyGetter
    Map<String, Object> extra() { return extra; }

    public static final class Builder {
        private String to;
        private String text;
        private Boolean previewUrl;
        private String phoneNumberId;
        private String customId;
        private final List<Button> buttons = new ArrayList<>();
        private final List<Attachment> attachments = new ArrayList<>();
        private Template template;
        private final Map<String, Object> extra = new LinkedHashMap<>();

        private Builder() {
        }

        /** Telefone no formato internacional, só dígitos (ex.: {@code 5511987654321}). */
        public Builder to(String to) { this.to = to; return this; }

        public Builder text(String text) { this.text = text; return this; }

        public Builder previewUrl(boolean previewUrl) { this.previewUrl = previewUrl; return this; }

        /** UUID do número de envio; omitido, sai pelo número padrão da conta. */
        public Builder phoneNumberId(String phoneNumberId) { this.phoneNumberId = phoneNumberId; return this; }

        /** Seu identificador (até 128 caracteres), devolvido nos logs e webhooks. */
        public Builder customId(String customId) { this.customId = customId; return this; }

        public Builder button(String id, String title) { this.buttons.add(new Button(id, title)); return this; }

        public Builder attachment(Attachment attachment) { this.attachments.add(attachment); return this; }

        public Builder template(Template template) { this.template = template; return this; }

        /** Qualquer outro campo do esquema (ex.: {@code listMenu}). */
        public Builder field(String name, Object value) { this.extra.put(name, value); return this; }

        public SendMessageRequest build() { return new SendMessageRequest(this); }
    }
}
