package com.example.backend.infrastructure.security.config;

import com.example.backend.infrastructure.security.filter.JwtAuthenticationFilter;
import jakarta.servlet.DispatcherType;
import jakarta.servlet.Filter;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.Answers;
import org.springframework.context.annotation.AnnotatedBeanDefinitionReader;
import org.springframework.mock.web.MockFilterChain;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.mock.web.MockServletContext;
import org.springframework.security.authentication.AuthenticationProvider;
import org.springframework.web.context.support.GenericWebApplicationContext;

import java.util.Arrays;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.mockito.Mockito.mock;

class SecurityConfigTest {
    private final GenericWebApplicationContext context = new GenericWebApplicationContext(new MockServletContext());
    private Filter security;

    @BeforeEach
    void start() {
        context.registerBean(JwtAuthenticationFilter.class, SecurityConfigTest::jwtFilter);
        context.registerBean(AuthenticationProvider.class, () -> mock(AuthenticationProvider.class));
        new AnnotatedBeanDefinitionReader(context).register(SecurityConfig.class);
        context.refresh();
        security = context.getBean("springSecurityFilterChain", Filter.class);
    }

    @AfterEach
    void stop() {
        context.close();
    }

    /** The real filter with stand-ins for what it needs; without a token it only passes the request on. */
    private static JwtAuthenticationFilter jwtFilter() {
        try {
            var constructor = JwtAuthenticationFilter.class.getDeclaredConstructors()[0];
            Object[] arguments = Arrays.stream(constructor.getParameterTypes())
                    .map(type -> (Object) mock(type, Answers.RETURNS_DEFAULTS)).toArray();
            return (JwtAuthenticationFilter) constructor.newInstance(arguments);
        } catch (ReflectiveOperationException e) {
            throw new IllegalStateException(e);
        }
    }

    private MockHttpServletRequest live(DispatcherType type) {
        MockHttpServletRequest request = new MockHttpServletRequest("GET", "/api/live");
        request.setDispatcherType(type);
        return request;
    }

    @Test
    void refusesALiveStreamWithoutSigningIn() throws Exception {
        MockHttpServletResponse response = new MockHttpServletResponse();
        MockFilterChain chain = new MockFilterChain();

        security.doFilter(live(DispatcherType.REQUEST), response, chain);

        assertEquals(401, response.getStatus());
        assertNull(chain.getRequest());
    }

    /** The end of a stream passes the filters again, without the user and with the answer already sent. */
    @Test
    void letsAnOpenedStreamEndWithoutAnError() throws Exception {
        MockHttpServletResponse response = new MockHttpServletResponse();
        response.setCommitted(true);
        MockFilterChain chain = new MockFilterChain();

        security.doFilter(live(DispatcherType.ASYNC), response, chain);

        assertNotNull(chain.getRequest());
    }
}
