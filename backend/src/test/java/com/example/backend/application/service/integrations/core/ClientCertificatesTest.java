package com.example.backend.application.service.integrations.core;

import com.sun.net.httpserver.HttpsConfigurator;
import com.sun.net.httpserver.HttpsParameters;
import com.sun.net.httpserver.HttpsServer;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import javax.net.ssl.KeyManagerFactory;
import javax.net.ssl.SSLContext;
import javax.net.ssl.SSLParameters;
import javax.net.ssl.TrustManagerFactory;
import java.io.IOException;
import java.io.InputStream;
import java.net.InetSocketAddress;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import java.security.cert.Certificate;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/**
 * Talks to a local HTTPS server that demands a client certificate, as the Docker Engine API on port 2376 does. The PEM
 * files in src/test/resources/tls are throwaway test material made with openssl for these tests only.
 */
class ClientCertificatesTest {
    private HttpsServer server;

    private static String pem(String name) throws IOException {
        try (InputStream in = ClientCertificatesTest.class.getResourceAsStream("/tls/" + name)) {
            return new String(in.readAllBytes(), StandardCharsets.US_ASCII);
        }
    }

    @BeforeEach
    void startServerThatWantsAClientCertificate() throws Exception {
        KeyStore keys = KeyStore.getInstance("PKCS12");
        keys.load(null, null);
        keys.setKeyEntry("server", ClientCertificates.privateKey(pem("server-key.pem")), new char[0],
                ClientCertificates.certificates(pem("server-cert.pem")).toArray(Certificate[]::new));
        KeyManagerFactory keyManagers = KeyManagerFactory.getInstance(KeyManagerFactory.getDefaultAlgorithm());
        keyManagers.init(keys, new char[0]);
        KeyStore trusted = KeyStore.getInstance("PKCS12");
        trusted.load(null, null);
        trusted.setCertificateEntry("ca", ClientCertificates.certificates(pem("ca.pem")).get(0));
        TrustManagerFactory trustManagers = TrustManagerFactory.getInstance(TrustManagerFactory.getDefaultAlgorithm());
        trustManagers.init(trusted);
        SSLContext context = SSLContext.getInstance("TLS");
        context.init(keyManagers.getKeyManagers(), trustManagers.getTrustManagers(), null);

        server = HttpsServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.setHttpsConfigurator(new HttpsConfigurator(context) {
            @Override
            public void configure(HttpsParameters params) {
                SSLParameters parameters = context.getDefaultSSLParameters();
                parameters.setNeedClientAuth(true);
                params.setSSLParameters(parameters);
            }
        });
        server.createContext("/version", exchange -> {
            byte[] body = "{\"Version\":\"test\"}".getBytes(StandardCharsets.UTF_8);
            exchange.sendResponseHeaders(200, body.length);
            exchange.getResponseBody().write(body);
            exchange.close();
        });
        server.start();
    }

    @AfterEach
    void stopServer() {
        server.stop(0);
    }

    private HttpResponse<String> get(SSLContext context) throws Exception {
        HttpClient client = HttpClient.newBuilder().sslContext(context).build();
        return client.send(HttpRequest.newBuilder(URI.create("https://127.0.0.1:" + server.getAddress().getPort() + "/version")).build(),
                HttpResponse.BodyHandlers.ofString());
    }

    @Test
    void aClientCertificateSignedByTheCaGetsIn() throws Exception {
        SSLContext context = ClientCertificates.context(pem("ca.pem"), pem("client-cert.pem"), pem("client-key.pem"), null);

        assertThat(get(context).body()).contains("\"Version\":\"test\"");
    }

    @Test
    void withoutTheCaTheServerIsNotTrusted() {
        // The JDK's own authorities do not know the test CA.
        SSLContext context = ClientCertificates.context(null, pem0("client-cert.pem"), pem0("client-key.pem"), null);

        assertThatThrownBy(() -> get(context)).isInstanceOf(IOException.class);
    }

    @Test
    void readsPkcs1RsaKeysAndExplainsOtherFormats() throws Exception {
        assertThat(ClientCertificates.privateKey(pem("rsa-pkcs1-key.pem")).getAlgorithm()).isEqualTo("RSA");
        assertThat(ClientCertificates.privateKey(pem("client-key.pem")).getAlgorithm()).isEqualTo("EC");
        assertThatThrownBy(() -> ClientCertificates.privateKey(pem("ec-sec1-key.pem"))).hasMessageContaining("openssl pkcs8 -topk8");
        assertThatThrownBy(() -> ClientCertificates.context(null, pem("client-cert.pem"), "not a key", null))
                .hasMessageContaining("not a PEM private key");
        assertThatThrownBy(() -> ClientCertificates.context(null, "", pem("client-key.pem"), null))
                .hasMessageContaining("client certificate is missing");
    }

    private static String pem0(String name) {
        try {
            return pem(name);
        } catch (IOException e) {
            throw new IllegalStateException(e);
        }
    }
}
