package com.example.backend.application.service.integrations.core;

import com.example.backend.domain.integrations.integration.Integration;
import com.example.backend.domain.integrations.integration.IntegrationAuthType;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpHeaders;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.http.client.support.HttpRequestWrapper;
import org.springframework.stereotype.Component;
import org.springframework.util.StringUtils;
import org.springframework.web.client.RestClient;
import org.springframework.web.util.UriComponentsBuilder;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.json.JsonMapper;

import javax.net.ssl.SSLContext;
import javax.net.ssl.SSLEngine;
import javax.net.ssl.TrustManager;
import javax.net.ssl.X509ExtendedTrustManager;
import java.net.Socket;
import java.net.URI;
import java.net.http.HttpClient;
import java.time.Duration;
import java.security.cert.X509Certificate;
import java.util.Base64;
import java.util.Collections;
import java.util.Map;

@Component
@RequiredArgsConstructor
public class IntegrationHttpClientFactory {

    private static final Duration CONNECT_TIMEOUT = Duration.ofSeconds(5);
    private static final Duration READ_TIMEOUT = Duration.ofSeconds(20);

    private final JsonMapper jsonMapper;

    @SuppressWarnings("unchecked")
    private Map<String, String> getCredentials(Integration integration) {
        if (integration.getAuthCredentials() == null || integration.getAuthCredentials().isEmpty()) {
            return Collections.emptyMap();
        }
        try {
            return jsonMapper.readValue(integration.getAuthCredentials(), Map.class);
        } catch (JacksonException e) {
            throw new RuntimeException("Failed to parse integration credentials", e);
        }
    }

    /** For integrations that sign in over their own protocol instead of an HTTP header. */
    public String getCredential(Integration integration, String key) {
        return getCredentials(integration).get(key);
    }

    /**
     * Główna metoda zwracająca RestClient.Builder dla danej integracji.
     * Zwracamy Buildera, na wypadek gdyby konkretny serwis chciał
     * dorzucić do niego jeszcze jakiś specyficzny interceptor lub nagłówek.
     */
    public RestClient.Builder getRestClientBuilder(Integration integration) {
        return getRestClientBuilder(integration, integration.getUrl());
    }

    /** Variant for integrations that can reach the same service through more than one address. */
    public RestClient.Builder getRestClientBuilder(Integration integration, String url) {
        RestClient.Builder builder = RestClient.builder()
                .baseUrl(StringUtils.trimTrailingCharacter(url, '/'));

        applyHttpClient(builder, integration);
        applyAuthentication(builder, integration);

        return builder;
    }

    /**
     * Konfiguracja klienta HTTP. Wymuszamy HTTP/1.1, bo część usług zrywa połączenie
     * przy próbie przejścia na HTTP/2 po zwykłym http://. Opcjonalnie omijamy certyfikaty SSL
     * w środowiskach homelab.
     */
    public HttpClient buildHttpClient(Integration integration) {
        Map<String, Object> settings = integration.getSettings();
        boolean ignoreTls = settings != null && Boolean.TRUE.equals(settings.get("ignoreTls"));
        HttpClient.Builder httpClient = HttpClient.newBuilder()
                .version(HttpClient.Version.HTTP_1_1)
                .connectTimeout(CONNECT_TIMEOUT);

        TrustManager[] trustAll = ignoreTls ? trustAllManagers() : null;
        if (integration.getAuthType() == IntegrationAuthType.CLIENT_CERTIFICATE) {
            // Mutual TLS (the Docker Engine API): the client certificate is always presented; "ignore TLS errors" only
            // stops checking the server's certificate.
            Map<String, String> credentials = getCredentials(integration);
            httpClient.sslContext(ClientCertificates.context(credentials.get("caCertificate"), credentials.get("clientCertificate"),
                    credentials.get("clientKey"), trustAll));
        } else if (trustAll != null) {
            try {
                SSLContext sslContext = SSLContext.getInstance("TLS");
                sslContext.init(null, trustAll, new java.security.SecureRandom());
                httpClient.sslContext(sslContext);
            } catch (Exception e) {
                throw new RuntimeException("Failed to configure SSL bypass", e);
            }
        }

        return httpClient.build();
    }

    /** TLS for integrations that open their own sockets (mqtts://): the system trust store, or any certificate with "Ignore TLS errors". */
    public SSLContext sslContext(Integration integration) {
        Map<String, Object> settings = integration.getSettings();
        try {
            if (settings == null || !Boolean.TRUE.equals(settings.get("ignoreTls"))) return SSLContext.getDefault();
            SSLContext sslContext = SSLContext.getInstance("TLS");
            sslContext.init(null, trustAllManagers(), new java.security.SecureRandom());
            return sslContext;
        } catch (Exception e) {
            throw new RuntimeException("Failed to configure TLS", e);
        }
    }

    /**
     * Trusts any server certificate. The "Extended" version is needed: a plain X509TrustManager still checks the host
     * name, so self-signed certificates would be refused when the service is reached by IP address.
     */
    private static TrustManager[] trustAllManagers() {
        return new TrustManager[]{
                new X509ExtendedTrustManager() {
                    public X509Certificate[] getAcceptedIssuers() {
                        return new X509Certificate[0];
                    }

                    public void checkClientTrusted(X509Certificate[] certs, String authType) {
                    }

                    public void checkServerTrusted(X509Certificate[] certs, String authType) {
                    }

                    public void checkClientTrusted(X509Certificate[] certs, String authType, Socket socket) {
                    }

                    public void checkServerTrusted(X509Certificate[] certs, String authType, Socket socket) {
                    }

                    public void checkClientTrusted(X509Certificate[] certs, String authType, SSLEngine engine) {
                    }

                    public void checkServerTrusted(X509Certificate[] certs, String authType, SSLEngine engine) {
                    }
                }
        };
    }

    /** For calls that wait for long work (pulling an image, an upgrade): the same client with a longer read timeout. */
    public RestClient.Builder getSlowRestClientBuilder(Integration integration, Duration readTimeout) {
        JdkClientHttpRequestFactory requestFactory = new JdkClientHttpRequestFactory(buildHttpClient(integration));
        requestFactory.setReadTimeout(readTimeout);
        return getRestClientBuilder(integration).requestFactory(requestFactory);
    }

    private void applyHttpClient(RestClient.Builder builder, Integration integration) {
        JdkClientHttpRequestFactory requestFactory = new JdkClientHttpRequestFactory(buildHttpClient(integration));
        requestFactory.setReadTimeout(READ_TIMEOUT);
        builder.requestFactory(requestFactory);
    }

    /**
     * Mapowanie różnorodnych typów autoryzacji na żądanie HTTP.
     */
    private void applyAuthentication(RestClient.Builder builder, Integration integration) {
        Map<String, String> credentials = getCredentials(integration);

        switch (integration.getAuthType()) {
            case BASIC -> {
                String username = credentials.getOrDefault("username", "");
                String password = credentials.getOrDefault("password", "");
                String authHeader = "Basic " + Base64.getEncoder().encodeToString((username + ":" + password).getBytes());
                builder.defaultHeader(HttpHeaders.AUTHORIZATION, authHeader);
            }
            case PROXMOX_API_TOKEN -> {
                String tokenId = credentials.getOrDefault("username", "");
                String secret = credentials.getOrDefault("password", "");
                builder.defaultHeader(HttpHeaders.AUTHORIZATION, "PVEAPIToken=" + tokenId + "=" + secret);
            }
            case BEARER_TOKEN -> {
                String token = credentials.getOrDefault("token", "");
                builder.defaultHeader(HttpHeaders.AUTHORIZATION, "Bearer " + token);
            }
            case CUSTOM_HEADER -> {
                String headerName = credentials.getOrDefault("headerName", "X-API-KEY");
                String headerValue = credentials.getOrDefault("headerValue", "");
                builder.defaultHeader(headerName, headerValue);
            }
            case QUERY_PARAM -> {
                String paramName = credentials.getOrDefault("paramName", "apikey");
                String paramValue = credentials.getOrDefault("paramValue", "");

                // Używamy interceptora, aby dokleić klucz do KAŻDEGO żądania wychodzącego
                builder.requestInterceptor((request, body, execution) -> {
                    URI newUri = UriComponentsBuilder.fromUri(request.getURI())
                            .queryParam(paramName, paramValue)
                            .build().toUri();

                    HttpRequestWrapper wrapper = new HttpRequestWrapper(request) {
                        @Override
                        public URI getURI() {
                            return newUri;
                        }
                    };
                    return execution.execute(wrapper, body);
                });
            }
            case NONE, SESSION_COOKIE_FLOW, WEBSOCKET_AUTH, CLIENT_CERTIFICATE -> {
                // SESSION_COOKIE_FLOW oraz WEBSOCKET_AUTH będą obsługiwane w dedykowanych
                // klasach serwisowych, tu zostawiamy czystego Buildera.
            }
        }
    }
}