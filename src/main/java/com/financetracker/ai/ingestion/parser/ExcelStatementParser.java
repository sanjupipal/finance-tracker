package com.financetracker.ai.ingestion.parser;

import com.financetracker.ai.exception.PdfPasswordException;
import com.financetracker.ai.ingestion.model.ParsedStatementDocument;
import com.financetracker.ai.ingestion.model.StatementFormat;
import com.financetracker.ai.ingestion.security.FileValidationService;
import java.io.ByteArrayInputStream;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import org.apache.poi.EncryptedDocumentException;
import org.apache.poi.ss.usermodel.Cell;
import org.apache.poi.ss.usermodel.CellType;
import org.apache.poi.ss.usermodel.DataFormatter;
import org.apache.poi.ss.usermodel.DateUtil;
import org.apache.poi.ss.usermodel.FormulaEvaluator;
import org.apache.poi.ss.usermodel.Row;
import org.apache.poi.ss.usermodel.Sheet;
import org.apache.poi.ss.usermodel.Workbook;
import org.apache.poi.ss.usermodel.WorkbookFactory;
import org.springframework.stereotype.Component;

/** Parses Excel (.xls and .xlsx) bank and card statements using Apache POI safely. */
@Component
public class ExcelStatementParser implements StatementParser {

    private final TabularStatementMapper tabularMapper;

    public ExcelStatementParser(TabularStatementMapper tabularMapper) {
        this.tabularMapper = tabularMapper;
    }

    @Override
    public boolean supports(StatementFormat format) {
        return format == StatementFormat.XLS || format == StatementFormat.XLSX;
    }

    @Override
    public String version() {
        return "excel-poi-1.0";
    }

    @Override
    public ParsedStatementDocument parse(ParserContext ctx) {
        List<List<String>> bestGrid = new ArrayList<>();
        StringBuilder bestText = new StringBuilder();
        try (Workbook wb = openWorkbook(ctx.bytes(), ctx.password())) {
            DataFormatter formatter = new DataFormatter(Locale.ENGLISH);
            FormulaEvaluator eval = wb.getCreationHelper().createFormulaEvaluator();
            SimpleDateFormat isoDate = new SimpleDateFormat("yyyy-MM-dd", Locale.ENGLISH);
            for (int s = 0; s < wb.getNumberOfSheets(); s++) {
                Sheet sheet = wb.getSheetAt(s);
                List<List<String>> grid = new ArrayList<>();
                StringBuilder rawText = new StringBuilder();
                for (Row row : sheet) {
                    int lastCell = Math.min(40, Math.max(0, (int) row.getLastCellNum()));
                    List<String> cells = new ArrayList<>(lastCell);
                    for (int c = 0; c < lastCell; c++) {
                        cells.add(readCell(row.getCell(c), formatter, eval, isoDate));
                    }
                    if (!cells.stream().allMatch(String::isBlank)) {
                        grid.add(cells);
                        if (rawText.length() < 64_000) rawText.append(String.join(" | ", cells)).append('\n');
                    }
                }
                if (bestGrid.isEmpty() || looksLikeTransactionSheet(grid)) {
                    bestGrid = grid;
                    bestText = rawText;
                    if (looksLikeTransactionSheet(grid)) break;
                }
            }
        } catch (PdfPasswordException ex) {
            throw ex;
        } catch (Exception e) {
            throw new IllegalStateException("Unable to read Excel statement: " + e.getMessage(), e);
        }
        ParsedStatementDocument doc = tabularMapper.mapGrid(
                bestGrid, ctx, ctx.format(), "EXCEL_POI", version(), bestText.toString());
        return new ParsedStatementDocument(
                doc.metadata(), FileValidationService.maskSensitiveText(bestText.toString()), doc.rows());
    }

    private static Workbook openWorkbook(byte[] bytes, String password) throws Exception {
        try {
            return password != null && !password.isBlank()
                    ? WorkbookFactory.create(new ByteArrayInputStream(bytes), password)
                    : WorkbookFactory.create(new ByteArrayInputStream(bytes));
        } catch (EncryptedDocumentException ex) {
            boolean blank = password == null || password.isBlank();
            throw new PdfPasswordException(
                    blank ? "PDF_PASSWORD_REQUIRED" : "INVALID_PDF_PASSWORD",
                    blank ? "Encrypted workbook. Please supply password." : "Incorrect workbook password.");
        }
    }

    private static boolean looksLikeTransactionSheet(List<List<String>> grid) {
        for (int i = 0; i < Math.min(grid.size(), 40); i++) {
            String rowLow = String.join(" ", grid.get(i)).toLowerCase(Locale.ROOT);
            if ((rowLow.contains("date") || rowLow.contains("txn"))
                    && (rowLow.contains("debit") || rowLow.contains("credit") || rowLow.contains("amount") || rowLow.contains("withdrawal"))) {
                return true;
            }
        }
        return false;
    }

    private static String readCell(
            Cell cell, DataFormatter formatter, FormulaEvaluator eval, SimpleDateFormat isoDate) {
        if (cell == null) return "";
        try {
            CellType eff = cell.getCellType() == CellType.FORMULA
                    ? eval.evaluateFormulaCell(cell) : cell.getCellType();
            if (eff == CellType.NUMERIC && DateUtil.isCellDateFormatted(cell)) {
                return isoDate.format(cell.getDateCellValue());
            }
            String v = formatter.formatCellValue(cell, eval);
            return v != null ? v.trim() : "";
        } catch (Exception e) {
            return "";
        }
    }
}
