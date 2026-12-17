package com.financetracker.ai.exception;

import org.springframework.http.HttpStatus;

/**
 * Custom exception that returns a structured JSON error via ApiResponse.
 * Unlike plain RuntimeException, this sets the correct HTTP status
 * and can be handled globally without leaking stack traces.
 */
public class ApiException extends RuntimeException {

  private final HttpStatus httpStatus;

  public ApiException(HttpStatus httpStatus, String message) {
    super(message);
    this.httpStatus = httpStatus;
  }

  public HttpStatus getHttpStatus() {
    return httpStatus;
  }
}