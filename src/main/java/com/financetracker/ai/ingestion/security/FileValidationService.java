package com.financetracker.ai.ingestion.security;

import com.financetracker.ai.ingestion.model.StatementFormat;
import java.io.ByteArrayInputStream;
import java.nio.ByteBuffer;
import java.nio.charset.CharacterCodingException;
import java.nio.charset.CodingErrorAction;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Locale;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;
import org.apache.poi.openxml4j.util.ZipSecureFile;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

/**
 * Enforces file size limits, magic-byte signature validation (never trusting extensions alone),
 * ZIP-bomb protection for OOXML workbooks, path sanitization, and log PII redaction.
 */
@Service
public class FileValidationService {

    private final long maxBytes;

    public FileValidationService(@Value("${app.statement.max-file-bytes:15728640}") long maxBytes) {
        this.maxBytes = maxBytes;
        ZipSecureFile.setMinInflateRatio(0.01d);
        ZipSecureFile.setMaxEntrySize(50L * 1024 * 1024);
    }

    public record ValidatedUpload(String safeFileName, StatementFormat format, String sha256, byte[] bytes) {}

    public ValidatedUpload validate(String rawFileName, byte[] bytes) {
        if (bytes == null || bytes.length == 0) {
            throw new IllegalArgumentException("Uploaded file is empty.");
        }
        if (bytes.length > maxBytes) {
            throw new IllegalArgumentException("File exceeds maximum allowed size (" + (maxBytes / 1024 / 1024) + " MB).");
        }
        String safeName = sanitizeFileName(rawFileName);
        StatementFormat format = detectFormat(safeName, bytes);
        if (format == StatementFormat.UNKNOWN) {
            throw new IllegalArgumentException(
                    "Unsupported or corrupted statement file. Supported: PDF, CSV, XLS, XLSX, OFX, QFX, MT940, CAMT.053, TXT.");
        }
        return new ValidatedUpload(safeName, format, sha256Hex(bytes), bytes);
    }

    public static String sanitizeFileName(String raw) {
        String name = raw == null || raw.isBlank() ? "statement" : raw.trim();
        name = name.replace('\\', '/');
        int slash = name.lastIndexOf('/');
        if (slash >= 0) name = name.substring(slash + 1);
        name = name.replaceAll("[\\p{Cntrl}]+", "").replace("..", "");
        return name.isBlank() ? "statement" : (name.length() > 200 ? name.substring(0, 200) : name);
    }

    public static StatementFormat detectFormat(String fileName, byte[] bytes) {
        String lower = fileName.toLowerCase(Locale.ROOT);
        if (startsWith(bytes, new byte[]{'%', 'P', 'D', 'F'})) {
            return StatementFormat.PDF_DIGITAL;
        }
        if (startsWith(bytes, new byte[]{(byte) 0xD0, (byte) 0xCF, 0x11, (byte) 0xE0})) {
            return StatementFormat.XLS;
        }
        if (startsWith(bytes, new byte[]{0x50, 0x4B, 0x03, 0x04})) {
            if (isValidXlsxZip(bytes)) return StatementFormat.XLSX;
            return StatementFormat.UNKNOWN;
        }
        String textHead = decodeSample(bytes, Math.min(bytes.length, 4096));
        if (textHead == null) {
            return StatementFormat.UNKNOWN;
        }
        String upper = textHead.toUpperCase(Locale.ROOT);
        if (upper.contains("OFXHEADER:") || upper.contains("<OFX>")) {
            return lower.endsWith(".qfx") ? StatementFormat.QFX : StatementFormat.OFX;
        }
        if (upper.contains("CAMT.053") || upper.contains("BKTOCSTMRSTMT")) {
            return StatementFormat.CAMT053;
        }
        if ((upper.contains(":20:") && (upper.contains(":60F:") || upper.contains(":60M:") || upper.contains(":61:")))
                || lower.endsWith(".mt940") || lower.endsWith(".sta")) {
            return StatementFormat.MT940;
        }
        if (lower.endsWith(".csv") || lower.endsWith(".tsv") || looksDelimitedCsv(textHead)) {
            return StatementFormat.CSV;
        }
        if (lower.endsWith(".txt") || lower.endsWith(".eml")) {
            return StatementFormat.TEXT;
        }
        return StatementFormat.UNKNOWN;
    }

    public static String maskSensitiveText(String raw) {
        if (raw == null) return "";
        return raw.replaceAll("(?i)\\b\\d{9,18}\\b", "****")
                .replaceAll("(?i)[A-Z]{5}\\d{4}[A-Z]", "XXXXX****X");
    }

    private static boolean isValidXlsxZip(byte[] bytes) {
        boolean hasContentTypes = false;
        boolean hasWorkbook = false;
        int entries = 0;
        try (ZipInputStream zis = new ZipInputStream(new ByteArrayInputStream(bytes))) {
            ZipEntry entry;
            while ((entry = zis.getNextEntry()) != null && ++entries <= 500) {
                String n = entry.getName().toLowerCase(Locale.ROOT);
                if (n.contains("..")) return false;
                if ("[content_types].xml".equals(n)) hasContentTypes = true;
                if (n.startsWith("xl/workbook")) hasWorkbook = true;
            }
        } catch (Exception e) {
            return false;
        }
        return hasContentTypes && hasWorkbook;
    }

    private static boolean looksDelimitedCsv(String head) {
        String[] lines = head.split("\\r?\\n");
        int commaLines = 0;
        for (int i = 0; i < Math.min(lines.length, 25); i++) {
            if (lines[i].contains(",") || lines[i].contains(";") || lines[i].contains("\t")) commaLines++;
        }
        return commaLines >= 2;
    }

    private static String decodeSample(byte[] bytes, int len) {
        int nulls = 0;
        for (int i = 0; i < len; i++) {
            if (bytes[i] == 0) nulls++;
        }
        if (nulls > len / 4 && len >= 4) {
            return new String(bytes, 0, len, StandardCharsets.UTF_16);
        }
        if (nulls > 0) return null;
        try {
            return StandardCharsets.UTF_8.newDecoder()
                    .onMalformedInput(CodingErrorAction.REPORT)
                    .decode(ByteBuffer.wrap(bytes, 0, len)).toString();
        } catch (CharacterCodingException e) {
            return new String(bytes, 0, len, StandardCharsets.ISO_8859_1);
        }
    }

    private static boolean startsWith(byte[] data, byte[] prefix) {
        if (data.length < prefix.length) return false;
        for (int i = 0; i < prefix.length; i++) {
            if (data[i] != prefix[i]) return false;
        }
        return true;
    }

    public static String sha256Hex(byte[] bytes) {
        try {
            byte[] d = MessageDigest.getInstance("SHA-256").digest(bytes);
            StringBuilder sb = new StringBuilder(d.length * 2);
            for (byte b : d) sb.append(String.format("%02x", b));
            return sb.toString();
        } catch (Exception e) {
            throw new IllegalStateException("SHA-256 unavailable", e);
        }
    }
}
