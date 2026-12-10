package com.example.backend.application.service.integrations.core;

/**
 * What one request of Widget Studio's test answered: the HTTP status (0 when the server was not reached), how long it
 * took, the answer (JSON when it was JSON, otherwise its text) and an error to show when it failed.
 */
public record CustomRequestResult(boolean ok, int status, long durationMs, Object data, String error, String contentType, boolean truncated) {
}
