package com.vertiice.wflow.grpc;

import com.vertiice.wflow.proto.v1.ChannelsServiceGrpc;
import com.vertiice.wflow.proto.v1.WebhooksServiceGrpc;
import com.vertiice.wflow.proto.v1.WhatsAppServiceGrpc;
import io.grpc.CallOptions;
import io.grpc.Channel;
import io.grpc.ClientCall;
import io.grpc.ClientInterceptor;
import io.grpc.ClientInterceptors;
import io.grpc.ForwardingClientCall;
import io.grpc.ManagedChannel;
import io.grpc.ManagedChannelBuilder;
import io.grpc.Metadata;
import io.grpc.MethodDescriptor;

import java.util.Objects;

/**
 * Acesso gRPC ao wflow ({@code grpc.wflow.vertiice.com:443}, TLS), com a chave de API na metadata
 * {@code authorization: Bearer <chave>} de toda chamada.
 *
 * <pre>{@code
 * ManagedChannel channel = WflowGrpc.channel(System.getenv("WFLOW_API_KEY"));
 * var whatsapp = WhatsAppServiceGrpc.newBlockingStub(channel);
 * whatsapp.sendMessage(SendMessageRequest.newBuilder().setTo("5511987654321").setText("Olá!").build());
 * channel.shutdown();
 * }</pre>
 *
 * <p>Os stubs ficam em {@code com.vertiice.wflow.proto.v1} (gerados do {@code wflow_service.proto}).
 */
public final class WflowGrpc {

    public static final String DEFAULT_ADDRESS = "grpc.wflow.vertiice.com:443";

    static final Metadata.Key<String> AUTHORIZATION =
            Metadata.Key.of("authorization", Metadata.ASCII_STRING_MARSHALLER);

    private WflowGrpc() {
    }

    /** Canal TLS para o endereço padrão. Feche com {@code shutdown()} ao encerrar a aplicação. */
    public static ManagedChannel channel(String apiKey) {
        return channel(apiKey, DEFAULT_ADDRESS);
    }

    /** Canal TLS para {@code host:porta}. */
    public static ManagedChannel channel(String apiKey, String address) {
        return ManagedChannelBuilder.forTarget(address)
                .useTransportSecurity()
                .intercept(authInterceptor(apiKey))
                .userAgent("wflow-sdk-java-grpc/0.1.0")
                .build();
    }

    /** Interceptor que injeta a chave; use com um canal próprio ({@code ClientInterceptors.intercept}). */
    public static ClientInterceptor authInterceptor(String apiKey) {
        if (apiKey == null || apiKey.isBlank()) {
            throw new IllegalArgumentException("apiKey é obrigatória (crie em Painel › Configurações › APIs e MCP).");
        }
        String value = "Bearer " + apiKey.trim();
        return new ClientInterceptor() {
            @Override
            public <Q, R> ClientCall<Q, R> interceptCall(MethodDescriptor<Q, R> method, CallOptions options, Channel next) {
                return new ForwardingClientCall.SimpleForwardingClientCall<>(next.newCall(method, options)) {
                    @Override
                    public void start(Listener<R> listener, Metadata headers) {
                        headers.put(AUTHORIZATION, value);
                        super.start(listener, headers);
                    }
                };
            }
        };
    }

    /** Aplica a chave a um canal existente (ex.: um canal sem TLS em testes locais). */
    public static Channel withApiKey(Channel channel, String apiKey) {
        return ClientInterceptors.intercept(Objects.requireNonNull(channel), authInterceptor(apiKey));
    }

    public static WhatsAppServiceGrpc.WhatsAppServiceBlockingStub whatsApp(Channel channel) {
        return WhatsAppServiceGrpc.newBlockingStub(channel);
    }

    public static ChannelsServiceGrpc.ChannelsServiceBlockingStub channels(Channel channel) {
        return ChannelsServiceGrpc.newBlockingStub(channel);
    }

    public static WebhooksServiceGrpc.WebhooksServiceBlockingStub webhooks(Channel channel) {
        return WebhooksServiceGrpc.newBlockingStub(channel);
    }
}
