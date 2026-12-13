package com.financetracker.ai.ingestion.parser;

import com.financetracker.ai.ingestion.model.StatementFormat;

/** Immutable execution context passed to StatementParser plugins. */
public record ParserContext(
        String fileName,
        StatementFormat format,
        byte[] bytes,
        String sha256,
        String password,
        String bankHint,
        String kindHint,
        boolean allowOcr,
        boolean allowAiFallback
) {}
