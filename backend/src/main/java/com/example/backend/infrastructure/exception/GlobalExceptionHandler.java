package com.example.backend.infrastructure.exception;

import com.example.backend.application.service.integrations.core.IntegrationCallException;
import org.springframework.http.HttpStatus;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.authentication.DisabledException;
import org.springframework.security.authentication.LockedException;
import org.springframework.validation.FieldError;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.client.ResourceAccessException;
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.RestClientResponseException;

import java.util.HashMap;
import java.util.Map;

@RestControllerAdvice
public class GlobalExceptionHandler {
    @ExceptionHandler(MethodArgumentNotValidException.class)
    @ResponseStatus(HttpStatus.BAD_REQUEST)
    public ApiErrorResponse handleValidationExceptions(MethodArgumentNotValidException exception) {
        Map<String, String> errors = new HashMap<>();
        exception.getBindingResult().getAllErrors().forEach((error) -> {
            String fieldName = ((FieldError) error).getField();
            String errorMessage = error.getDefaultMessage();
            errors.put(fieldName, errorMessage);
        });

        return ApiErrorResponse.builder()
                .status(HttpStatus.BAD_REQUEST.value())
                .error("Validation Error")
                .message("Validation failed")
                .validationErrors(errors)
                .build();
    }

    @ExceptionHandler(IntegrationCallException.class)
    @ResponseStatus(HttpStatus.BAD_REQUEST)
    public ApiErrorResponse handleIntegrationCall(IntegrationCallException exception) {
        return ApiErrorResponse.builder()
                .status(HttpStatus.BAD_REQUEST.value())
                .error("Bad Request")
                .message(exception.getMessage())
                .reason(exception.getReason().name())
                .build();
    }

    /**
     * A service answered with an HTTP error that no integration handled. These used to end as a bare 500; now
     * the widget can say what went wrong.
     */
    @ExceptionHandler(RestClientResponseException.class)
    @ResponseStatus(HttpStatus.BAD_GATEWAY)
    public ApiErrorResponse handleServiceError(RestClientResponseException exception) {
        int code = exception.getStatusCode().value();
        IntegrationCallException.Reason reason = switch (code) {
            case 401 -> IntegrationCallException.Reason.AUTH;
            case 403 -> IntegrationCallException.Reason.FORBIDDEN;
            case 404 -> IntegrationCallException.Reason.NOT_FOUND;
            default -> code >= 500 ? IntegrationCallException.Reason.SERVER_ERROR : IntegrationCallException.Reason.BAD_RESPONSE;
        };
        String message = switch (reason) {
            case NOT_FOUND -> "The service answered 404 Not Found. Check that the integration address is the service's main address, without a path.";
            case SERVER_ERROR -> "The service answered with an error of its own (HTTP " + code + ").";
            case AUTH -> "The service rejected the login details.";
            case FORBIDDEN -> "The service does not allow this account to read that data.";
            default -> "The service refused the request (HTTP " + code + ").";
        };
        return serviceError(message, reason);
    }

    @ExceptionHandler(ResourceAccessException.class)
    @ResponseStatus(HttpStatus.BAD_GATEWAY)
    public ApiErrorResponse handleUnreachable(ResourceAccessException exception) {
        return serviceError("Cannot reach the service.", IntegrationCallException.Reason.UNREACHABLE);
    }

    /** Anything else from the HTTP client, mostly an answer that could not be read as the expected JSON. */
    @ExceptionHandler(RestClientException.class)
    @ResponseStatus(HttpStatus.BAD_GATEWAY)
    public ApiErrorResponse handleUnreadable(RestClientException exception) {
        return serviceError("The service gave an answer the integration could not read. Check that the address points to the right service.",
                IntegrationCallException.Reason.BAD_RESPONSE);
    }

    private static ApiErrorResponse serviceError(String message, IntegrationCallException.Reason reason) {
        return ApiErrorResponse.builder()
                .status(HttpStatus.BAD_GATEWAY.value())
                .error("Bad Gateway")
                .message(message)
                .reason(reason.name())
                .build();
    }

    /** A request asked for something that makes no sense, such as a design without a name; the message says what. */
    @ExceptionHandler({IllegalStateException.class, IllegalArgumentException.class})
    @ResponseStatus(HttpStatus.BAD_REQUEST)
    public ApiErrorResponse handleIllegalRequest(RuntimeException exception) {
        return ApiErrorResponse.builder()
                .status(HttpStatus.BAD_REQUEST.value())
                .error("Bad Request")
                .message(exception.getMessage())
                .build();
    }

    @ExceptionHandler(DisabledException.class)
    @ResponseStatus(HttpStatus.FORBIDDEN)
    public ApiErrorResponse handleDisabledException(DisabledException exception) {
        return ApiErrorResponse.builder()
                .status(HttpStatus.FORBIDDEN.value())
                .error("Account Disabled")
                .message(exception.getMessage() + " Please contact the administrator.")
                .build();
    }

    @ExceptionHandler(LockedException.class)
    @ResponseStatus(HttpStatus.FORBIDDEN)
    public ApiErrorResponse handleLockedException(LockedException exception) {
        return ApiErrorResponse.builder()
                .status(HttpStatus.FORBIDDEN.value())
                .error("Account Locked")
                .message(exception.getMessage() + " Please contact the administrator.")
                .build();
    }

    @ExceptionHandler(BadCredentialsException.class)
    @ResponseStatus(HttpStatus.UNAUTHORIZED)
    public ApiErrorResponse handleBadCredentialsException(BadCredentialsException exception) {
        return ApiErrorResponse.builder()
                .status(HttpStatus.UNAUTHORIZED.value())
                .error("Unauthorized")
                .message("Invalid credentials.")
                .build();
    }

    @ExceptionHandler(RateLimitExceededException.class)
    @ResponseStatus(HttpStatus.TOO_MANY_REQUESTS)
    public ApiErrorResponse handleRateLimitExceededException(RateLimitExceededException exception) {
        return ApiErrorResponse.builder()
                .status(HttpStatus.TOO_MANY_REQUESTS.value())
                .error("Too Many Requests")
                .message(exception.getMessage())
                .build();
    }
}
