package com.financetracker.ai.ingestion.model;

/** Canonical file/statement formats supported by the ingestion engine. */
public enum StatementFormat {
    CSV,
    XLS,
    XLSX,
    OFX,
    QFX,
    MT940,
    CAMT053,
    PDF_DIGITAL,
    PDF_SCANNED,
    TEXT,
    UNKNOWN
}
