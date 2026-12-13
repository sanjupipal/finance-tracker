package com.financetracker.ai.ingestion.parser;

import java.time.LocalDateTime;
import java.util.Map;

/** Mutable row accumulator supporting multi-line narrations and same-day omitted dates in PDF tables. */
final class PdfPendingRow {

    final int page;
    final int rowNum;
    final String rawLine;
    final String valDate;
    final String ref;
    final LocalDateTime txDate;
    final StringBuilder desc = new StringBuilder();
    String debit;
    String credit;
    String amount;
    String type;
    String balance;

    private PdfPendingRow(int page, int rowNum, String rawLine, LocalDateTime txDate, Map<String, String> c) {
        this.page = page;
        this.rowNum = rowNum;
        this.rawLine = rawLine;
        this.txDate = txDate;
        this.valDate = c.getOrDefault("valDate", "");
        this.ref = c.getOrDefault("ref", "");
        this.desc.append(c.getOrDefault("desc", ""));
        this.debit = c.getOrDefault("debit", "");
        this.credit = c.getOrDefault("credit", "");
        this.amount = c.getOrDefault("amount", "");
        this.type = c.getOrDefault("type", "");
        this.balance = c.getOrDefault("balance", "");
    }

    static PdfPendingRow from(int page, int rowNum, String raw, LocalDateTime dt, Map<String, String> c) {
        return new PdfPendingRow(page, rowNum, raw, dt, c);
    }

    void appendDesc(String more) {
        if (!desc.isEmpty()) desc.append(' ');
        desc.append(more.trim());
    }

    void absorbMissingAmounts(Map<String, String> c) {
        if (debit.isBlank() && !c.getOrDefault("debit", "").isBlank()) debit = c.get("debit");
        if (credit.isBlank() && !c.getOrDefault("credit", "").isBlank()) credit = c.get("credit");
        if (amount.isBlank() && !c.getOrDefault("amount", "").isBlank()) amount = c.get("amount");
        if (balance.isBlank() && !c.getOrDefault("balance", "").isBlank()) balance = c.get("balance");
    }

    boolean hasMoney() {
        return !debit.isBlank() || !credit.isBlank() || !amount.isBlank();
    }

    static boolean hasNewMoney(Map<String, String> c) {
        return !c.getOrDefault("debit", "").isBlank()
                || !c.getOrDefault("credit", "").isBlank()
                || !c.getOrDefault("amount", "").isBlank();
    }
}
