package com.financetracker.ai.ingestion.parser;

import com.financetracker.ai.ingestion.model.ParsedStatementDocument;
import java.util.List;
import org.springframework.stereotype.Component;

/** Central plugin registry selecting the appropriate StatementParser by validated format. */
@Component
public class StatementParserRegistry {

    private final List<StatementParser> parsers;

    public StatementParserRegistry(List<StatementParser> parsers) {
        this.parsers = parsers;
    }

    public ParsedStatementDocument parse(ParserContext ctx) {
        for (StatementParser parser : parsers) {
            if (parser.supports(ctx.format())) {
                return parser.parse(ctx);
            }
        }
        throw new IllegalArgumentException(
                "Unsupported file format '" + ctx.format() + "'. Supported formats: CSV, XLS, XLSX, OFX, QFX, MT940, CAMT.053, PDF.");
    }
}
