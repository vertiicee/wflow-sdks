package com.vertiice.wflow;

import org.junit.jupiter.api.Test;

import java.nio.charset.StandardCharsets;

import static org.junit.jupiter.api.Assertions.*;

/** Vetor oficial de assinatura dos webhooks do wflow. */
class WflowWebhooksTest {

    private static final String SECRET = "whsec_teste_wflow";
    private static final long T = 1767225600L;
    private static final byte[] BODY = "{\"event\":\"webhook.test\",\"data\":{\"message\":\"olá\"}}".getBytes(StandardCharsets.UTF_8);
    private static final String HEADER = "t=1767225600,v1=5f13994481577183c1110367df86f3c0aa65f9ab4a29620be56fd422a1902e28";

    @Test
    void valid() {
        assertTrue(WflowWebhooks.verifySignature(SECRET, HEADER, BODY, 300, T));
    }

    @Test
    void bodyChangedByOneByte() {
        byte[] changed = BODY.clone();
        changed[changed.length - 2] ^= 1;
        assertFalse(WflowWebhooks.verifySignature(SECRET, HEADER, changed, 300, T));
    }

    @Test
    void expired() {
        assertFalse(WflowWebhooks.verifySignature(SECRET, HEADER, BODY, 300, T + 301));
    }

    @Test
    void missingV1OrGarbage() {
        assertFalse(WflowWebhooks.verifySignature(SECRET, "t=1767225600", BODY, 300, T));
        assertFalse(WflowWebhooks.verifySignature(SECRET, "t=1767225600,v1=zz", BODY, 300, T));
        assertFalse(WflowWebhooks.verifySignature(SECRET, null, BODY, 300, T));
    }

    @Test
    void constructEventRejectsInvalid() {
        assertThrows(WflowException.Signature.class, () -> WflowWebhooks.constructEvent(SECRET, HEADER, BODY));
    }
}
