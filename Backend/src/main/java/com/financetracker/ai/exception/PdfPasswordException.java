package com.financetracker.ai.exception;

public class PdfPasswordException extends IllegalStateException {
    private final String errorCode;

    public PdfPasswordException(String errorCode, String message) {
        super(message);
        this.errorCode = errorCode;
    }

    public String getErrorCode() {
        return errorCode;
    }
}
