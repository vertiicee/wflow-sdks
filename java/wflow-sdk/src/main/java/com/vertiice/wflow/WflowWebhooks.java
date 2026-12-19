package com.vertiice.wflow;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.time.Instant;
import java.util.HexFormat;

/**
 * Verificação dos webhooks que o wflow envia ao seu sistema.
 *
 * <p>Cabeçalho {@code X-Wflow-Signature: t=<epoch>,v1=<hex>}, com {@code v1 = HMAC-SHA256(segredo, "<t>.<corpo bruto>")}.
 * Verifique sobre os bytes exatos recebidos, antes de qualquer parse.
 */
public final class WflowWebhooks {

    public static final String SIGNATURE_HEADER = "X-Wflow-Signature";
    public static final long DEFAULT_TOLERANCE_SECONDS = 300;

    private static final ObjectMapper MAPPER = new ObjectMapper();

    private WflowWebhooks() {
    }

    public static boolean verifySignature(String secret, String signatureHeader, byte[] rawBody) {
        return verifySignature(secret, signatureHeader, rawBody, DEFAULT_TOLERANCE_SECONDS,
                Instant.now().getEpochSecond());
    }

    /**
     * @param toleranceSeconds diferença máxima entre {@code t} e {@code nowEpochSeconds} (anti-replay)
     */
    public static boolean verifySignature(String secret, String signatureHeader, byte[] rawBody,
                                          long toleranceSeconds, long nowEpochSeconds) {
        if (secret == null || secret.isEmpty() || signatureHeader == null || rawBody == null) return false;
        Long t = null;
        String v1 = null;
        for (String part : signatureHeader.split(",")) {
            String[] kv = part.trim().split("=", 2);
            if (kv.length != 2) continue;
            if (kv[0].equals("t")) {
                try {
                    t = Long.parseLong(kv[1].trim());
                } catch (NumberFormatException e) {
                    return false;
                }
            } else if (kv[0].equals("v1") && v1 == null) {
                v1 = kv[1].trim();
            }
        }
        if (t == null || v1 == null || Math.abs(nowEpochSeconds - t) > toleranceSeconds) return false;
        byte[] expected;
        byte[] received;
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
            mac.update((t + ".").getBytes(StandardCharsets.UTF_8));
            expected = mac.doFinal(rawBody);
            received = HexFormat.of().parseHex(v1);
        } catch (IllegalArgumentException e) {
            return false; // v1 não é hexadecimal
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException("HmacSHA256 indisponível na JVM.", e);
        }
        return MessageDigest.isEqual(expected, received);
    }

    /** Verifica e devolve o evento; lança {@link WflowException.Signature} se a assinatura não conferir. */
    public static JsonNode constructEvent(String secret, String signatureHeader, byte[] rawBody) {
        if (!verifySignature(secret, signatureHeader, rawBody)) {
            throw new WflowException.Signature("Assinatura do webhook inválida, ausente ou expirada.");
        }
        try {
            return MAPPER.readTree(rawBody);
        } catch (java.io.IOException e) {
            throw new WflowException.Signature("Corpo do webhook não é JSON válido.");
        }
    }
}
