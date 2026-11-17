package com.example.backend.infrastructure.security.service;

import org.springframework.web.context.request.RequestAttributes;
import org.springframework.web.context.request.RequestContextHolder;

import java.util.UUID;

/** The session of the access token in the current request, set by the JWT filter. */
public final class CurrentSession {
    public static final String ATTRIBUTE = CurrentSession.class.getName();

    private CurrentSession() {
    }

    /** Null outside a request or for access tokens issued before sessions had IDs. */
    public static UUID id() {
        RequestAttributes attributes = RequestContextHolder.getRequestAttributes();
        return attributes == null ? null : (UUID) attributes.getAttribute(ATTRIBUTE, RequestAttributes.SCOPE_REQUEST);
    }
}
