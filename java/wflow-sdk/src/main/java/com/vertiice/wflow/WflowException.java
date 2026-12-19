package com.vertiice.wflow;

/** Base de todas as exceções do SDK (unchecked). */
public class WflowException extends RuntimeException {

    public WflowException(String message) {
        super(message);
    }

    public WflowException(String message, Throwable cause) {
        super(message, cause);
    }

    /** Falha de rede, DNS, TLS ou timeout antes de haver uma resposta HTTP. */
    public static final class Network extends WflowException {
        public Network(String message, Throwable cause) {
            super(message, cause);
        }
    }

    /** Assinatura de webhook ausente, malformada, expirada ou que não confere. */
    public static final class Signature extends WflowException {
        public Signature(String message) {
            super(message);
        }
    }
}
