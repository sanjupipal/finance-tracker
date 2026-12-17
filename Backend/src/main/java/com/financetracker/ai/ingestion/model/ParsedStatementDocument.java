package com.financetracker.ai.ingestion.model;

import java.util.List;

/** Aggregate parser output prior to reconciliation & staging. */
public record ParsedStatementDocument(
        StatementMetadata metadata,
        String sanitizedText,
        List<CanonicalStatementRow> rows
) {}
