package com.financetracker.ai.ingestion.parser;

import com.financetracker.ai.ingestion.model.CanonicalStatementRow;
import com.financetracker.ai.ingestion.model.ParsedStatementDocument;
import com.financetracker.ai.ingestion.model.StatementFormat;
import com.financetracker.ai.ingestion.model.StatementKind;
import com.financetracker.ai.ingestion.model.StatementMetadata;
import com.financetracker.ai.ingestion.normalize.FinancialAmountParser;
import com.financetracker.ai.ingestion.normalize.FinancialDateParser;
import com.financetracker.ai.ingestion.normalize.TransactionSemanticsClassifier;
import com.financetracker.ai.ingestion.parser.PdfColumnMapper.ColumnBand;
import com.financetracker.ai.ingestion.parser.PdfCoordinateExtractor.ExtractedPage;
import com.financetracker.ai.ingestion.parser.PdfCoordinateExtractor.PdfLayoutResult;
import com.financetracker.ai.ingestion.parser.PdfCoordinateExtractor.VisualRow;
import com.financetracker.ai.ingestion.profile.BankProfileRegistry;
import com.financetracker.ai.ingestion.security.FileValidationService;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;
import org.springframework.stereotype.Component;

/**
 * Multi-page coordinate-based PDF statement parser with shifted/headerless page support,
 * multi-line narration/amount continuation assembly, OCR page fallback, and local AI rescue.
 */
@Component
public class PdfDigitalStatementParser implements StatementParser {

    private static final String VERSION = "pdf-coord-2.0.0";

    private final PdfCoordinateExtractor extractor;
    private final PdfColumnMapper colMapper;
    private final BankProfileRegistry profileRegistry;
    private final TransactionSemanticsClassifier classifier;
    private final PdfOcrFallbackParser ocrFallback;
    private final AiStatementAssistService aiAssist;

    public PdfDigitalStatementParser(
            PdfCoordinateExtractor extractor,
            PdfColumnMapper colMapper,
            BankProfileRegistry profileRegistry,
            TransactionSemanticsClassifier classifier,
            PdfOcrFallbackParser ocrFallback,
            AiStatementAssistService aiAssist) {
        this.extractor = extractor;
        this.colMapper = colMapper;
        this.profileRegistry = profileRegistry;
        this.classifier = classifier;
        this.ocrFallback = ocrFallback;
        this.aiAssist = aiAssist;
    }

    @Override
    public boolean supports(StatementFormat format) {
        return format == StatementFormat.PDF_DIGITAL || format == StatementFormat.PDF_SCANNED;
    }

    @Override
    public String version() {
        return VERSION;
    }

    @Override
    public ParsedStatementDocument parse(ParserContext ctx) {
        PdfLayoutResult layout = extractor.extract(ctx.bytes(), ctx.password());
        String combinedText = layout.pages().stream()
                .map(ExtractedPage::plainText)
                .collect(Collectors.joining("\n"));
        var det = profileRegistry.detect(ctx.fileName(), combinedText, ctx.bankHint(), ctx.kindHint());

        StatementMetadata meta = new StatementMetadata();
        meta.setFileName(ctx.fileName());
        meta.setFileSha256(ctx.sha256());
        meta.setFileSize(ctx.bytes().length);
        meta.setFormat(!layout.scannedPages().isEmpty() && layout.scannedPages().size() == layout.totalPages()
                ? StatementFormat.PDF_SCANNED : StatementFormat.PDF_DIGITAL);
        meta.setPageCount(layout.totalPages());
        meta.setBankName(det.bankName());
        meta.setStatementKind(det.statementKind());
        meta.setAccountHint(det.accountHint());
        meta.setCardLast4(det.cardLast4());
        meta.setCurrency(det.currency());
        meta.setParserVersion(VERSION);

        boolean dayFirst = inferDayFirstFromPages(layout.pages(), det.dayFirstDates());
        LocalDate[] period = FinancialDateParser.extractPeriodRange(combinedText, dayFirst);
        if (period != null) {
            meta.setPeriodStart(period[0]);
            meta.setPeriodEnd(period[1]);
        }
        List<CanonicalStatementRow> rows = new ArrayList<>();
        List<String> unresolvedLines = new ArrayList<>();
        List<ColumnBand> activeBands = List.of();
        PdfPendingRow pending = null;

        for (ExtractedPage page : layout.pages()) {
            if (page.lowTextScanned()) continue;
            int rowNum = 0;
            for (VisualRow vr : page.rows()) {
                rowNum++;
                String joined = vr.joinedText();
                if (colMapper.captureStatementSummary(joined, meta)) {
                    flushPending(pending, rows, meta, dayFirst);
                    pending = null;
                    continue;
                }
                if (colMapper.isFooterOrBoilerplate(joined)) continue;

                List<ColumnBand> header = colMapper.detectHeaderBands(vr);
                if (!header.isEmpty()) {
                    activeBands = header;
                    continue;
                }
                if (activeBands.isEmpty()) {
                    unresolvedLines.add(joined);
                    continue;
                }

                Map<String, String> cells = colMapper.assignCellsToBands(vr, activeBands);
                String dateText = cells.getOrDefault("date", cells.getOrDefault("valDate", ""));
                if (dateText.isBlank() && !vr.cells().isEmpty()
                        && FinancialDateParser.startsWithDateToken(vr.cells().get(0).text())) {
                    dateText = vr.cells().get(0).text();
                }
                LocalDateTime parsedDate = !dateText.isBlank()
                        ? FinancialDateParser.parseDateTime(dateText, dayFirst, meta.getPeriodStart(), meta.getPeriodEnd(), false)
                        : null;

                if (parsedDate != null) {
                    flushPending(pending, rows, meta, dayFirst);
                    pending = PdfPendingRow.from(page.pageNumber(), rowNum, joined, parsedDate, cells);
                } else if (pending != null) {
                    if (pending.hasMoney() && PdfPendingRow.hasNewMoney(cells)) {
                        LocalDateTime sameDay = pending.txDate;
                        flushPending(pending, rows, meta, dayFirst);
                        pending = PdfPendingRow.from(page.pageNumber(), rowNum, joined, sameDay, cells);
                    } else {
                        String extraDesc = cells.getOrDefault("desc", "");
                        if (extraDesc.isBlank() && !classifier.isSummaryOrNoiseRow(joined)) {
                            extraDesc = extractNonMoneyContinuation(vr, cells);
                        }
                        if (!extraDesc.isBlank()) pending.appendDesc(extraDesc);
                        pending.absorbMissingAmounts(cells);
                    }
                } else {
                    unresolvedLines.add(joined);
                }
            }
        }
        flushPending(pending, rows, meta, dayFirst);

        if (rows.isEmpty() && !unresolvedLines.isEmpty()) {
            List<CanonicalStatementRow> fallbackRows = ocrFallback.parseOcrTextBlock(
                    String.join("\n", unresolvedLines), 1, meta, dayFirst);
            for (CanonicalStatementRow r : fallbackRows) {
                r.setExtractionMethod("PDF_TEXT_LINE");
                r.setConfidence(BigDecimal.valueOf(0.84));
                r.setValidationStatus("READY");
                r.setValidationNotes(null);
            }
            rows.addAll(fallbackRows);
        }

        StringBuilder fullRawText = new StringBuilder(combinedText);
        if (!layout.scannedPages().isEmpty() && ctx.allowOcr()) {
            StringBuilder ocrText = new StringBuilder();
            List<CanonicalStatementRow> ocrRows = ocrFallback.parseScannedPages(
                    ctx.bytes(), ctx.password(), layout.scannedPages(), meta, dayFirst, ocrText);
            if (!ocrText.isEmpty()) {
                fullRawText.append('\n').append(ocrText);
                var ocrDet = profileRegistry.detect(ctx.fileName(), ocrText.toString(), ctx.bankHint(), ctx.kindHint());
                if (ocrDet.bankName() != null && meta.getBankName() == null) meta.setBankName(ocrDet.bankName());
                if (ocrDet.statementKind() == StatementKind.CREDIT_CARD) meta.setStatementKind(StatementKind.CREDIT_CARD);
                if (ocrDet.accountHint() != null && meta.getAccountHint() == null) meta.setAccountHint(ocrDet.accountHint());
                if (ocrDet.cardLast4() != null && meta.getCardLast4() == null) meta.setCardLast4(ocrDet.cardLast4());
                for (CanonicalStatementRow r : ocrRows) {
                    r.setBankName(meta.getBankName());
                    r.setAccountIdentifier(meta.getAccountHint());
                    r.setCardIdentifier(meta.getCardLast4());
                    r.setAccountType(meta.getStatementKind().name());
                }
            }
            rows.addAll(ocrRows);
        }
        if (rows.isEmpty() && ctx.allowAiFallback() && !unresolvedLines.isEmpty()) {
            rows.addAll(aiAssist.rescueUnresolvedLines(unresolvedLines, meta, dayFirst));
        }

        colMapper.inferMissingDirectionsFromRunningBalance(rows, meta.getOpeningBalance());
        for (CanonicalStatementRow r : rows) {
            classifier.classify(r, meta.getStatementKind());
        }
        finalizeRowsAndBounds(rows, meta);
        return new ParsedStatementDocument(meta, FileValidationService.maskSensitiveText(fullRawText.toString()), rows);
    }

    private void flushPending(PdfPendingRow p, List<CanonicalStatementRow> out, StatementMetadata meta, boolean dayFirst) {
        if (p == null) return;
        String desc = p.desc.toString().trim();
        if (desc.isBlank() || classifier.isSummaryOrNoiseRow(desc)) return;

        var dr = FinancialAmountParser.parse(p.debit, meta.getCurrency(), false);
        var cr = FinancialAmountParser.parse(p.credit, meta.getCurrency(), false);
        var am = FinancialAmountParser.parse(p.amount, meta.getCurrency(), false);

        BigDecimal amt = null;
        String dir = null;
        String ccy = meta.getCurrency();
        if (dr.valid() && dr.absAmount().compareTo(BigDecimal.ZERO) > 0 && !(cr.valid() && cr.absAmount().compareTo(BigDecimal.ZERO) > 0)) {
            amt = dr.absAmount(); dir = "DEBIT"; ccy = dr.currency();
        } else if (cr.valid() && cr.absAmount().compareTo(BigDecimal.ZERO) > 0 && !(dr.valid() && dr.absAmount().compareTo(BigDecimal.ZERO) > 0)) {
            amt = cr.absAmount(); dir = "CREDIT"; ccy = cr.currency();
        } else if (am.valid() && am.absAmount().compareTo(BigDecimal.ZERO) > 0) {
            amt = am.absAmount();
            ccy = am.currency();
            String typeDir = FinancialAmountParser.parse(amt + " " + p.type, ccy, false).directionOverride();
            dir = am.directionOverride() != null ? am.directionOverride() : typeDir;
        }
        if (amt == null) return;

        CanonicalStatementRow row = new CanonicalStatementRow();
        row.setSourcePage(p.page);
        row.setSourceRow(p.rowNum);
        row.setExtractionMethod("PDF_COORDINATE");
        row.setRawLine(FileValidationService.maskSensitiveText(p.rawLine));
        row.setTxDate(p.txDate);
        row.setTxDateIso(p.txDate.format(FinancialDateParser.SQLITE_TS));
        row.setValueDate(FinancialDateParser.parseLocalDate(p.valDate, dayFirst, meta.getPeriodStart(), meta.getPeriodEnd(), false));
        row.setDescription(desc);
        row.setReferenceNumber(p.ref);
        row.setAmount(amt);
        row.setCurrency(ccy);
        if (dir != null) {
            row.setDirection(dir);
            if ("CREDIT".equals(dir)) row.setCreditAmount(amt);
            else row.setDebitAmount(amt);
        } else {
            row.setDirection("DEBIT");
        }

        var bal = FinancialAmountParser.parse(p.balance, meta.getCurrency(), false);
        if (bal.valid()) row.setRunningBalance(bal.signedAmount());
        row.setBankName(meta.getBankName());
        row.setAccountIdentifier(meta.getAccountHint());
        row.setCardIdentifier(meta.getCardLast4());
        row.setAccountType(meta.getStatementKind().name());
        row.setConfidence(BigDecimal.valueOf(0.92));
        out.add(row);
    }

    private static boolean inferDayFirstFromPages(List<ExtractedPage> pages, boolean def) {
        List<String> samples = new ArrayList<>();
        for (ExtractedPage p : pages) {
            for (VisualRow vr : p.rows()) {
                if (!vr.cells().isEmpty() && FinancialDateParser.startsWithDateToken(vr.cells().get(0).text())) {
                    samples.add(vr.cells().get(0).text());
                    if (samples.size() >= 80) return FinancialDateParser.inferDayFirst(samples, def);
                }
            }
        }
        return FinancialDateParser.inferDayFirst(samples, def);
    }

    private static String extractNonMoneyContinuation(VisualRow vr, Map<String, String> cells) {
        String debit = cells.getOrDefault("debit", "");
        String credit = cells.getOrDefault("credit", "");
        String bal = cells.getOrDefault("balance", "");
        String raw = vr.joinedText();
        return (debit.isBlank() && credit.isBlank() && bal.isBlank()) ? raw : "";
    }

    private static void finalizeRowsAndBounds(List<CanonicalStatementRow> rows, StatementMetadata meta) {
        LocalDate min = null;
        LocalDate max = null;
        for (int i = 0; i < rows.size(); i++) {
            CanonicalStatementRow r = rows.get(i);
            r.setRowIndex(i);
            if (r.getTxDate() != null) {
                LocalDate d = r.getTxDate().toLocalDate();
                if (min == null || d.isBefore(min)) min = d;
                if (max == null || d.isAfter(max)) max = d;
            }
        }
        if (meta.getPeriodStart() == null) meta.setPeriodStart(min);
        if (meta.getPeriodEnd() == null) meta.setPeriodEnd(max);
    }
}
