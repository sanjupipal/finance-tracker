package com.financetracker.ai.ingestion.model;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/** Detected statement header, account, period, balance, and card billing metadata. */
@Getter
@Setter
@NoArgsConstructor
public class StatementMetadata {

    private String fileName;
    private String fileSha256;
    private long fileSize;
    private StatementFormat format = StatementFormat.UNKNOWN;
    private StatementKind statementKind = StatementKind.BANK;
    private String bankName;
    private String accountHint;
    private String cardLast4;
    private String currency = "INR";
    private LocalDate periodStart;
    private LocalDate periodEnd;
    private int pageCount = 1;
    private String parserVersion = "2.0.0";

    private BigDecimal openingBalance;
    private BigDecimal closingBalance;
    private BigDecimal totalDebits;
    private BigDecimal totalCredits;

    private BigDecimal previousBalance;
    private BigDecimal totalAmountDue;
    private BigDecimal minimumAmountDue;
    private BigDecimal creditLimit;
    private BigDecimal unbilledTotal;
    private LocalDate statementDate;
    private LocalDate paymentDueDate;

    private final List<String> warnings = new ArrayList<>();
}
