package com.financetracker.ai.ingestion.parser;

import com.financetracker.ai.ingestion.model.ParsedStatementDocument;
import com.financetracker.ai.ingestion.model.StatementFormat;
import com.financetracker.ai.ingestion.security.FileValidationService;
import java.io.StringReader;
import java.nio.charset.Charset;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import org.apache.commons.csv.CSVFormat;
import org.apache.commons.csv.CSVParser;
import org.apache.commons.csv.CSVRecord;
import org.springframework.stereotype.Component;

/**
 * RFC-4180 + lenient bank-CSV parser with BOM stripping, charset detection,
 * delimiter voting (comma, semicolon, tab, pipe), and broken-quote fallback.
 */
@Component
public class CsvParserAdapter implements StatementParser {

    private static final String VERSION = "csv-2.0.0";
    private final TabularStatementMapper mapper;

    public CsvParserAdapter(TabularStatementMapper mapper) {
        this.mapper = mapper;
    }

    @Override
    public boolean supports(StatementFormat format) {
        return format == StatementFormat.CSV;
    }

    @Override
    public String version() {
        return VERSION;
    }

    @Override
    public ParsedStatementDocument parse(ParserContext ctx) {
        String raw = decodeWithBom(ctx.bytes()).replace("\r\n", "\n").replace("\r", "\n");
        char delim = detectDelimiter(raw);
        List<List<String>> grid = parseGrid(raw, delim, true);
        if (grid.isEmpty()) {
            grid = parseGridPerLineFallback(raw, delim);
        }
        ParsedStatementDocument doc = mapper.mapGrid(grid, ctx, StatementFormat.CSV, "CSV", VERSION, raw);
        return new ParsedStatementDocument(
                doc.metadata(), FileValidationService.maskSensitiveText(raw), doc.rows());
    }

    private static List<List<String>> parseGridPerLineFallback(String raw, char delim) {
        List<List<String>> grid = new ArrayList<>();
        String[] lines = raw.split("\n");
        for (String line : lines) {
            if (line.isBlank()) continue;
            List<List<String>> one = parseGrid(line, delim, true);
            if (!one.isEmpty()) {
                grid.add(one.get(0));
            } else {
                List<String> split = new ArrayList<>();
                for (String p : line.split(java.util.regex.Pattern.quote(String.valueOf(delim)), -1)) {
                    split.add(p.trim());
                }
                grid.add(split);
            }
        }
        return grid;
    }

    private static List<List<String>> parseGrid(String raw, char delim, boolean quoted) {
        List<List<String>> grid = new ArrayList<>();
        CSVFormat.Builder builder = CSVFormat.Builder.create()
                .setDelimiter(delim)
                .setTrim(true)
                .setIgnoreEmptyLines(true)
                .setIgnoreSurroundingSpaces(true);
        if (!quoted) {
            builder.setQuote(null);
        }
        try (CSVParser parser = new CSVParser(new StringReader(raw), builder.build())) {
            for (CSVRecord rec : parser) {
                List<String> row = new ArrayList<>(rec.size());
                for (int i = 0; i < rec.size(); i++) {
                    row.add(rec.get(i));
                }
                grid.add(row);
            }
        } catch (Exception ex) {
            return List.of();
        }
        return grid;
    }

    public static String decodeWithBom(byte[] bytes) {
        if (bytes == null || bytes.length == 0) return "";
        if (bytes.length >= 3 && (bytes[0] & 0xFF) == 0xEF && (bytes[1] & 0xFF) == 0xBB && (bytes[2] & 0xFF) == 0xBF) {
            return new String(bytes, 3, bytes.length - 3, StandardCharsets.UTF_8);
        }
        if (bytes.length >= 2 && (bytes[0] & 0xFF) == 0xFF && (bytes[1] & 0xFF) == 0xFE) {
            return new String(bytes, 2, bytes.length - 2, StandardCharsets.UTF_16LE);
        }
        if (bytes.length >= 2 && (bytes[0] & 0xFF) == 0xFE && (bytes[1] & 0xFF) == 0xFF) {
            return new String(bytes, 2, bytes.length - 2, StandardCharsets.UTF_16BE);
        }
        int nulls = 0;
        for (int i = 0; i < Math.min(bytes.length, 512); i++) if (bytes[i] == 0) nulls++;
        if (nulls > Math.min(bytes.length, 512) / 4 && bytes.length >= 4) {
            return new String(bytes, StandardCharsets.UTF_16LE);
        }
        String utf8 = new String(bytes, StandardCharsets.UTF_8);
        if (utf8.indexOf('\uFFFD') >= 0) {
            return new String(bytes, Charset.forName("ISO-8859-1"));
        }
        return utf8;
    }

    public static char detectDelimiter(String text) {
        String sample = text.substring(0, Math.min(text.length(), 8192));
        String[] lines = sample.split("\n");
        char[] candidates = {',', ';', '\t', '|'};
        char best = ',';
        int bestScore = -1;
        for (char c : candidates) {
            int maxCount = 0;
            int consistentRows = 0;
            int prev = -1;
            for (String l : lines) {
                if (l.isBlank()) continue;
                int count = countOutsideQuotes(l, c);
                if (count >= 2) {
                    maxCount = Math.max(maxCount, count);
                    if (prev == -1 || Math.abs(count - prev) <= 1) consistentRows++;
                    prev = count;
                }
            }
            int score = consistentRows * 10 + maxCount;
            if (maxCount >= 2 && score > bestScore) {
                bestScore = score;
                best = c;
            }
        }
        return best;
    }

    private static int countOutsideQuotes(String line, char target) {
        boolean inQuote = false;
        int n = 0;
        for (int i = 0; i < line.length(); i++) {
            char ch = line.charAt(i);
            if (ch == '"') inQuote = !inQuote;
            else if (!inQuote && ch == target) n++;
        }
        return n;
    }
}
