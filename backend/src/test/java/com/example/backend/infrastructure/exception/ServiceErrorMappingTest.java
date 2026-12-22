package com.example.backend.infrastructure.exception;

import com.example.backend.application.service.integrations.core.ApiResponses;
import com.example.backend.application.service.integrations.core.IntegrationCallException;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.HttpServerErrorException;
import org.springframework.web.client.ResourceAccessException;
import org.springframework.web.client.RestClientException;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertInstanceOf;
import static org.junit.jupiter.api.Assertions.assertThrows;

class ServiceErrorMappingTest {
    private final GlobalExceptionHandler handler = new GlobalExceptionHandler();

    @Test
    void guardedCallsKeepTheirMessagesAndGainAReason() {
        IntegrationCallException auth = assertThrows(IntegrationCallException.class, () -> ApiResponses.guarded("Gitea", () -> {
            throw HttpClientErrorException.create(HttpStatus.UNAUTHORIZED, "", null, null, null);
        }));
        assertEquals("Gitea rejected the login details.", auth.getMessage());
        assertEquals(IntegrationCallException.Reason.AUTH, auth.getReason());
        // Still an IllegalStateException, so existing handling and the 400 status stay the same.
        assertInstanceOf(IllegalStateException.class, auth);

        IntegrationCallException down = assertThrows(IntegrationCallException.class,
                () -> ApiResponses.guarded("Gitea", () -> { throw new ResourceAccessException("timeout"); }));
        assertEquals("Cannot reach Gitea.", down.getMessage());
        assertEquals(IntegrationCallException.Reason.UNREACHABLE, down.getReason());

        ApiErrorResponse body = handler.handleIntegrationCall(auth);
        assertEquals(400, body.getStatus());
        assertEquals("AUTH", body.getReason());
    }

    @Test
    void unhandledServiceErrorsGetAReasonInsteadOfABare500() {
        ApiErrorResponse notFound = handler.handleServiceError(HttpClientErrorException.create(HttpStatus.NOT_FOUND, "", null, null, null));
        assertEquals(502, notFound.getStatus());
        assertEquals("NOT_FOUND", notFound.getReason());

        ApiErrorResponse broken = handler.handleServiceError(HttpServerErrorException.create(HttpStatus.SERVICE_UNAVAILABLE, "", null, null, null));
        assertEquals("SERVER_ERROR", broken.getReason());

        assertEquals("UNREACHABLE", handler.handleUnreachable(new ResourceAccessException("refused")).getReason());
        assertEquals("BAD_RESPONSE", handler.handleUnreadable(new RestClientException("not JSON")).getReason());
    }

    @Test
    void aSenselessRequestIsAnsweredWithItsMessage() {
        ApiErrorResponse body = handler.handleIllegalRequest(new IllegalArgumentException("Give the design a name."));
        assertEquals(400, body.getStatus());
        assertEquals("Give the design a name.", body.getMessage());
    }
}
