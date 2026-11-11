package com.example.backend.infrastructure.exception;

import com.fasterxml.jackson.annotation.JsonInclude;
import lombok.Builder;
import lombok.Data;

import java.time.ZonedDateTime;
import java.util.Map;

@Data
@Builder
@JsonInclude(JsonInclude.Include.NON_NULL)
public class ApiErrorResponse {
    @Builder.Default
    private ZonedDateTime timestamp = ZonedDateTime.now();
    private int status;
    private String message;
    private String error;
    /** For failed calls to an integrated service: AUTH, FORBIDDEN, UNREACHABLE, NOT_FOUND, SERVER_ERROR or BAD_RESPONSE. */
    private String reason;
    private Map<String, String> validationErrors;
}
