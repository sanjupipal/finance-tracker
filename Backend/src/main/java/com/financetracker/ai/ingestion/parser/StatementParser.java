package com.financetracker.ai.ingestion.parser;

import com.financetracker.ai.ingestion.model.ParsedStatementDocument;
import com.financetracker.ai.ingestion.model.StatementFormat;

/** Pluggable parser adapter contract for structured, PDF, and OCR bank/card statements. */
public interface StatementParser {

    boolean supports(StatementFormat format);

    String version();

    ParsedStatementDocument parse(ParserContext ctx);
}
