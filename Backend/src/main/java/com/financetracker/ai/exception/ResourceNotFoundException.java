package com.financetracker.ai.exception;

/** Domain exception mapped to HTTP 404 Not Found by GlobalExceptionHandler. */
public class ResourceNotFoundException extends IllegalArgumentException {
    public ResourceNotFoundException(String message) {
        super(message);
    }
}
