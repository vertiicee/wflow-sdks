package com.vertiice.wflow.grpc;

import com.vertiice.wflow.proto.v1.HealthCheckRequest;
import com.vertiice.wflow.proto.v1.HealthCheckResponse;
import com.vertiice.wflow.proto.v1.WhatsAppServiceGrpc;
import io.grpc.ManagedChannel;
import io.grpc.Metadata;
import io.grpc.Server;
import io.grpc.ServerCall;
import io.grpc.ServerCallHandler;
import io.grpc.ServerInterceptor;
import io.grpc.ServerInterceptors;
import io.grpc.inprocess.InProcessChannelBuilder;
import io.grpc.inprocess.InProcessServerBuilder;
import io.grpc.stub.StreamObserver;
import org.junit.jupiter.api.Test;

import java.util.concurrent.atomic.AtomicReference;

import static org.junit.jupiter.api.Assertions.*;

/** O interceptor injeta {@code authorization: Bearer <chave>} em toda chamada. */
class WflowGrpcTest {

    @Test
    void injectsAuthorizationMetadata() throws Exception {
        AtomicReference<String> seen = new AtomicReference<>();
        ServerInterceptor capture = new ServerInterceptor() {
            @Override
            public <Q, R> ServerCall.Listener<Q> interceptCall(ServerCall<Q, R> call, Metadata headers,
                                                               ServerCallHandler<Q, R> next) {
                seen.set(headers.get(WflowGrpc.AUTHORIZATION));
                return next.startCall(call, headers);
            }
        };
        WhatsAppServiceGrpc.WhatsAppServiceImplBase impl = new WhatsAppServiceGrpc.WhatsAppServiceImplBase() {
            @Override
            public void checkHealth(HealthCheckRequest request, StreamObserver<HealthCheckResponse> out) {
                out.onNext(HealthCheckResponse.newBuilder().setStatus("UP").build());
                out.onCompleted();
            }
        };
        String name = InProcessServerBuilder.generateName();
        Server server = InProcessServerBuilder.forName(name).directExecutor()
                .addService(ServerInterceptors.intercept(impl, capture)).build().start();
        ManagedChannel channel = InProcessChannelBuilder.forName(name).directExecutor().build();
        try {
            HealthCheckResponse res = WflowGrpc.whatsApp(WflowGrpc.withApiKey(channel, "wf_teste_123"))
                    .checkHealth(HealthCheckRequest.getDefaultInstance());
            assertEquals("UP", res.getStatus());
            assertEquals("Bearer wf_teste_123", seen.get());
        } finally {
            channel.shutdownNow();
            server.shutdownNow();
        }
    }

    @Test
    void rejectsBlankKey() {
        assertThrows(IllegalArgumentException.class, () -> WflowGrpc.authInterceptor(" "));
    }
}
