package com.financetracker.ai.ingestion.parser;

import com.financetracker.ai.exception.PdfPasswordException;
import java.io.IOException;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import org.apache.pdfbox.Loader;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.pdmodel.encryption.InvalidPasswordException;
import org.apache.pdfbox.text.PDFTextStripper;
import org.apache.pdfbox.text.TextPosition;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/**
 * Extracts coordinate-aware horizontal text cells per PDF page using Apache PDFBox 3.0.3,
 * flags scanned/image-only pages for OCR fallback, and handles password errors cleanly.
 */
@Component
public class PdfCoordinateExtractor {

    public record WordSpan(String text, float x, float endX, float y, float height, int page) {}

    public record PositionedCell(String text, float x, float endX) {}

    public record VisualRow(int page, float y, List<PositionedCell> cells, String joinedText) {}

    public record ExtractedPage(int pageNumber, List<VisualRow> rows, String plainText, boolean lowTextScanned) {}

    public record PdfLayoutResult(int totalPages, List<ExtractedPage> pages, List<Integer> scannedPages) {}

    private final int maxPages;

    public PdfCoordinateExtractor(@Value("${app.statement.max-pages:250}") int maxPages) {
        this.maxPages = maxPages;
    }

    public PdfLayoutResult extract(byte[] pdfBytes, String password) {
        try (PDDocument doc = loadDocument(pdfBytes, password)) {
            int pageCount = doc.getNumberOfPages();
            if (pageCount > maxPages) {
                throw new IllegalArgumentException(
                        "PDF has " + pageCount + " pages, exceeding limit of " + maxPages + ".");
            }
            List<ExtractedPage> pages = new ArrayList<>(pageCount);
            List<Integer> scannedPages = new ArrayList<>();
            for (int p = 1; p <= pageCount; p++) {
                ExtractedPage page = extractSinglePage(doc, p);
                pages.add(page);
                if (page.lowTextScanned()) {
                    scannedPages.add(p);
                }
            }
            return new PdfLayoutResult(pageCount, pages, scannedPages);
        } catch (PdfPasswordException ex) {
            throw ex;
        } catch (IllegalArgumentException ex) {
            throw ex;
        } catch (Exception ex) {
            throw new IllegalArgumentException("Unable to read PDF document: " + ex.getMessage(), ex);
        }
    }

    public PDDocument loadDocument(byte[] pdfBytes, String password) throws IOException {
        try {
            return password != null && !password.isBlank()
                    ? Loader.loadPDF(pdfBytes, password)
                    : Loader.loadPDF(pdfBytes);
        } catch (InvalidPasswordException ex) {
            boolean blank = password == null || password.isBlank();
            throw new PdfPasswordException(
                    blank ? "PDF_PASSWORD_REQUIRED" : "INVALID_PDF_PASSWORD",
                    blank ? "This PDF is password-protected. Please enter its password."
                            : "Incorrect PDF password. Please verify and try again.");
        }
    }

    private ExtractedPage extractSinglePage(PDDocument doc, int pageNum) throws IOException {
        List<WordSpan> spans = new ArrayList<>();
        PDFTextStripper stripper = new PDFTextStripper() {
            @Override
            protected void writeString(String text, List<TextPosition> positions) throws IOException {
                super.writeString(text, positions);
                if (positions == null || positions.isEmpty() || text == null || text.isBlank()) return;
                TextPosition first = positions.get(0);
                TextPosition last = positions.get(positions.size() - 1);
                spans.add(new WordSpan(text.trim(),
                        first.getXDirAdj(),
                        last.getXDirAdj() + last.getWidthDirAdj(),
                        first.getYDirAdj(),
                        first.getHeightDir(),
                        pageNum));
            }
        };
        stripper.setSortByPosition(true);
        stripper.setStartPage(pageNum);
        stripper.setEndPage(pageNum);
        String plainText = stripper.getText(doc);
        List<VisualRow> rows = clusterIntoVisualRows(pageNum, spans);
        int alphaNumCount = plainText.replaceAll("[^A-Za-z0-9]", "").length();
        boolean lowText = alphaNumCount < 15;
        return new ExtractedPage(pageNum, rows, plainText, lowText);
    }

    private static List<VisualRow> clusterIntoVisualRows(int pageNum, List<WordSpan> spans) {
        if (spans.isEmpty()) return List.of();
        List<WordSpan> sorted = new ArrayList<>(spans);
        sorted.sort(Comparator.comparingDouble(WordSpan::y).thenComparingDouble(WordSpan::x));

        List<List<WordSpan>> bands = new ArrayList<>();
        List<WordSpan> currentBand = new ArrayList<>();
        float bandY = sorted.get(0).y();
        for (WordSpan ws : sorted) {
            float tol = Math.max(3.2f, ws.height() * 0.45f);
            if (!currentBand.isEmpty() && Math.abs(ws.y() - bandY) > tol) {
                bands.add(currentBand);
                currentBand = new ArrayList<>();
                bandY = ws.y();
            }
            currentBand.add(ws);
        }
        if (!currentBand.isEmpty()) bands.add(currentBand);

        List<VisualRow> rows = new ArrayList<>(bands.size());
        for (List<WordSpan> band : bands) {
            band.sort(Comparator.comparingDouble(WordSpan::x));
            List<PositionedCell> cells = mergeCloseSpansIntoCells(band);
            String joined = String.join(" ", cells.stream().map(PositionedCell::text).toList());
            rows.add(new VisualRow(pageNum, band.get(0).y(), cells, joined));
        }
        return rows;
    }

    private static List<PositionedCell> mergeCloseSpansIntoCells(List<WordSpan> band) {
        List<PositionedCell> cells = new ArrayList<>();
        StringBuilder buf = new StringBuilder(band.get(0).text());
        float startX = band.get(0).x();
        float prevEndX = band.get(0).endX();
        for (int i = 1; i < band.size(); i++) {
            WordSpan w = band.get(i);
            float gap = w.x() - prevEndX;
            if (gap > Math.max(7.5f, w.height() * 0.85f)) {
                cells.add(new PositionedCell(buf.toString().trim(), startX, prevEndX));
                buf.setLength(0);
                buf.append(w.text());
                startX = w.x();
            } else {
                if (gap > 1.2f) buf.append(' ');
                buf.append(w.text());
            }
            prevEndX = Math.max(prevEndX, w.endX());
        }
        cells.add(new PositionedCell(buf.toString().trim(), startX, prevEndX));
        return cells;
    }
}
