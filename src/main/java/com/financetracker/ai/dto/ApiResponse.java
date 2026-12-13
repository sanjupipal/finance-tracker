package com.financetracker.ai.dto;

import com.fasterxml.jackson.annotation.JsonInclude;
import java.time.Instant;
import java.util.List;

/** Unified API response contract across all /api/v1 endpoints and root metadata. */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record ApiResponse<T>(
        boolean success,
        String message,
        T data,
        ErrorDetail error,
        String errorCode,
        Instant timestamp
) {
    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record ErrorDetail(String code, List<String> details) {}

    public static <T> ApiResponse<T> ok(T data) {
        return new ApiResponse<>(true, "OK", data, null, null, Instant.now());
    }

    public static <T> ApiResponse<T> ok(String message, T data) {
        return new ApiResponse<>(true, message, data, null, null, Instant.now());
    }

    public static ApiResponse<Void> error(String message, String code, List<String> details) {
        return new ApiResponse<>(false, message, null, new ErrorDetail(code, details), null, Instant.now());
    }

    public static ApiResponse<Void> errorWithCode(
            String message, String code, String errorCode, List<String> details) {
        return new ApiResponse<>(
                false, message, null, new ErrorDetail(code, details), errorCode, Instant.now());
    }
}
