package com.example.backend.infrastructure.security.service;

import com.example.backend.infrastructure.exception.RateLimitExceededException;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;

import static org.junit.jupiter.api.Assertions.*;

class LoginRateLimitServiceTest {
    private final LoginRateLimitService service = new LoginRateLimitService("127.0.0.1,::1");

    private static MockHttpServletRequest request(String remote, String forwarded) {
        MockHttpServletRequest request = new MockHttpServletRequest();
        request.setRemoteAddr(remote);
        if (forwarded != null) request.addHeader("X-Forwarded-For", forwarded);
        return request;
    }

    @Test
    void aClientCannotChooseItsOwnAddress() {
        // Directly connected client sending a made-up header: the header is ignored.
        assertEquals("203.0.113.9", service.getClientIp(request("203.0.113.9", "1.2.3.4, 203.0.113.9")));
        assertEquals("203.0.113.9", service.getClientIp(request("203.0.113.9", "1.2.3.4")));
    }

    @Test
    void behindATrustedProxyTheClientIsTheLastUntrustedHop() {
        assertEquals("192.168.1.50", service.getClientIp(request("127.0.0.1", "192.168.1.50")));
        // Whatever the client put first, the proxy appended the real address last.
        assertEquals("192.168.1.50", service.getClientIp(request("127.0.0.1", "6.6.6.6, 192.168.1.50")));
        assertEquals("192.168.1.50", service.getClientIp(request("127.0.0.1", "192.168.1.50, 127.0.0.1")));
        assertEquals("127.0.0.1", service.getClientIp(request("127.0.0.1", "")));
    }

    @Test
    void changingTheHeaderDoesNotGiveMoreTries() {
        for (int attempt = 0; attempt < 5; attempt++) {
            service.verifyLoginLimit(service.getClientIp(request("203.0.113.9", "10.0.0." + attempt + ", 203.0.113.9")));
        }
        String sixth = service.getClientIp(request("203.0.113.9", "10.0.0.99, 203.0.113.9"));
        assertThrows(RateLimitExceededException.class, () -> service.verifyLoginLimit(sixth));
    }
}
