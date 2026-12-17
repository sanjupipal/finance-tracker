package com.financetracker.ai.ingestion.profile;

import com.financetracker.ai.ingestion.model.StatementKind;
import java.util.List;

/** Declarative bank/card profile plugin so new institutions require no core parser edits. */
public record BankProfile(
        String id,
        String displayName,
        StatementKind defaultKind,
        String defaultCurrency,
        boolean dayFirstDates,
        List<String> issuerKeywords,
        List<String> cardKeywords,
        String accountRegex
) {}
