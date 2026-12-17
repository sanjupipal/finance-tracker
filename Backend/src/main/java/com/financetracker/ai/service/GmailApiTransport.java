package com.financetracker.ai.service;

import com.fasterxml.jackson.databind.JsonNode;

/**
 * Abstraction over Gmail REST HTTP transport so synchronization completeness (500+/5000+ pagination,
 * historyId incremental sync, 404 stale recovery, 429/5xx backoff, and attachment fetch) can be
 * tested deterministically alongside live OAuth API calls.
 */
public interface GmailApiTransport {

    record TransportResponse(int statusCode, String body, String retryAfterHeader) {}

    class StaleHistoryException extends RuntimeException {
        public StaleHistoryException(String msg) {
            super(msg);
        }
    }

    class UnauthorizedGmailException extends RuntimeException {
        public UnauthorizedGmailException(String msg) {
            super(msg);
        }
    }

    JsonNode getJsonWithRetry(String url, String accessToken);

    JsonNode getJsonAllow404(String url, String accessToken);

    byte[] getAttachmentBytes(String accessToken, String messageId, String attachmentId);
}
