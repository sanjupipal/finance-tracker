package com.financetracker.ai.exception;

import com.financetracker.ai.dto.ApiResponse;
import jakarta.validation.ConstraintViolationException;
import java.time.format.DateTimeParseException;
import java.util.List;
import java.util.NoSuchElementException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.HttpRequestMethodNotSupportedException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.MissingServletRequestParameterException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.method.annotation.HandlerMethodValidationException;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;
import org.springframework.web.multipart.MaxUploadSizeExceededException;
import org.springframework.web.servlet.resource.NoResourceFoundException;

/** Centralized JSON error contract. Never leaks HTML error pages or stack traces. */
@RestControllerAdvice
public class GlobalExceptionHandler {

    private static final Logger log = LoggerFactory.getLogger(GlobalExceptionHandler.class);

    @ExceptionHandler(MethodArgumentNotValidException.class)
    public ResponseEntity<ApiResponse<Void>> handleValidation(MethodArgumentNotValidException ex) {
        List<String> details = ex.getBindingResult().getFieldErrors().stream()
                .map(e -> e.getField() + ": " + (e.getDefaultMessage() == null ? "invalid" : e.getDefaultMessage()))
                .toList();
        String msg = details.isEmpty() ? "Validation failed" : String.join("; ", details.stream().limit(3).toList());
        return ResponseEntity.badRequest()
                .body(ApiResponse.error(msg, "VALIDATION_ERROR", details));
    }

    @ExceptionHandler({
            IllegalArgumentException.class,
            ConstraintViolationException.class,
            HandlerMethodValidationException.class,
            HttpMessageNotReadableException.class,
            MissingServletRequestParameterException.class,
            MethodArgumentTypeMismatchException.class
    })
    public ResponseEntity<ApiResponse<Void>> handleBadRequest(Exception ex) {
        String msg = ex instanceof HttpMessageNotReadableException
                ? "Malformed JSON request payload"
                : (ex.getMessage() != null && !ex.getMessage().isBlank() ? ex.getMessage() : "Invalid request parameter");
        return ResponseEntity.badRequest()
                .body(ApiResponse.error(msg, "BAD_REQUEST", List.of(msg)));
    }

    @ExceptionHandler(DateTimeParseException.class)
    public ResponseEntity<ApiResponse<Void>> handleDateParse(DateTimeParseException ex) {
        String msg = "Invalid date or yearMonth format";
        return ResponseEntity.badRequest()
                .body(ApiResponse.error(msg, "INVALID_DATE_FORMAT", List.of(msg)));
    }

    @ExceptionHandler({ResourceNotFoundException.class, NoSuchElementException.class, NoResourceFoundException.class})
    public ResponseEntity<ApiResponse<Void>> handleNotFound(Exception ex) {
        String msg = ex.getMessage() != null && !ex.getMessage().isBlank()
                ? ex.getMessage() : "Requested resource was not found";
        return ResponseEntity.status(HttpStatus.NOT_FOUND)
                .body(ApiResponse.error(msg, "NOT_FOUND", List.of(msg)));
    }

    @ExceptionHandler(HttpRequestMethodNotSupportedException.class)
    public ResponseEntity<ApiResponse<Void>> handleMethodNotAllowed(HttpRequestMethodNotSupportedException ex) {
        String msg = ex.getMessage() != null ? ex.getMessage() : "HTTP method not supported";
        return ResponseEntity.status(HttpStatus.METHOD_NOT_ALLOWED)
                .body(ApiResponse.error(msg, "METHOD_NOT_ALLOWED", List.of(msg)));
    }

    @ExceptionHandler(MaxUploadSizeExceededException.class)
    public ResponseEntity<ApiResponse<Void>> handleMaxUpload(MaxUploadSizeExceededException ex) {
        String msg = "Uploaded file exceeds maximum allowed size";
        return ResponseEntity.status(HttpStatus.PAYLOAD_TOO_LARGE)
                .body(ApiResponse.error(msg, "PAYLOAD_TOO_LARGE", List.of(msg)));
    }

    @ExceptionHandler(PdfPasswordException.class)
    public ResponseEntity<ApiResponse<Void>> handlePdfPassword(PdfPasswordException ex) {
        String code = ex.getErrorCode() != null ? ex.getErrorCode() : "PDF_ERROR";
        String msg = ex.getMessage() != null ? ex.getMessage() : "Unable to unlock PDF";
        return ResponseEntity.unprocessableEntity()
                .body(ApiResponse.errorWithCode(msg, code, code, List.of(msg)));
    }

    @ExceptionHandler(IllegalStateException.class)
    public ResponseEntity<ApiResponse<Void>> handleConflict(IllegalStateException ex) {
        log.warn("State conflict: {}", ex.getMessage());
        String msg = ex.getMessage() != null ? ex.getMessage() : "Operation state conflict";
        return ResponseEntity.unprocessableEntity()
                .body(ApiResponse.error(msg, "BUSINESS_RULE_VIOLATION", List.of(msg)));
    }

    @ExceptionHandler(Exception.class)
    public ResponseEntity<ApiResponse<Void>> handleUnhandled(Exception ex) {
        log.error("Unhandled server error", ex);
        String msg = "An unexpected server error occurred.";
        return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                .body(ApiResponse.error(msg, "INTERNAL_ERROR", List.of()));
    }

    @ExceptionHandler(ApiException.class)
    public ResponseEntity<ApiResponse<Void>> handleApi(ApiException ex) {
        String msg = ex.getMessage() != null && !ex.getMessage().isBlank()
                ? ex.getMessage() : "Operation failed";
        return ResponseEntity.status(ex.getHttpStatus())
                .body(ApiResponse.error(msg, ex.getClass().getSimpleName().toUpperCase(), List.of(msg)));
    }
}
