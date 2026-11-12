package com.example.backend.application.service.integrations.core;

/**
 * A call to an integrated service failed in a way the user can act on. It stays an IllegalStateException, so
 * every place that already handles those keeps working; the reason lets the dashboard suggest what to do.
 */
public class IntegrationCallException extends IllegalStateException {
    public enum Reason {
        /** The service rejected the key, token or password. */
        AUTH,
        /** The login works, but it may not read this data. */
        FORBIDDEN,
        /** No answer: the service is down or the address is wrong. */
        UNREACHABLE,
        /** The service has no such page, usually because the address includes a path. */
        NOT_FOUND,
        /** The service answered with an error of its own. */
        SERVER_ERROR,
        /** The answer was not what the integration expected. */
        BAD_RESPONSE
    }

    private final Reason reason;

    public IntegrationCallException(String message, Reason reason) {
        super(message);
        this.reason = reason;
    }

    public Reason getReason() {
        return reason;
    }
}
