package com.financetracker.ai.ingestion.email;

import com.fasterxml.jackson.databind.JsonNode;
import com.financetracker.ai.ai.rag.DocumentIndexingService;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Base64;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.regex.Pattern;

/**
 * Recursive MIME walker and safe HTML-to-structured-text normalizer for Gmail payloads.
 * Preserves table rows/columns, collects both text/plain and text/html (so boilerplate
 * plain text never drops HTML transaction tables), and extracts inline or external
 * financial statement attachments.
 */
public final class MimeEmailExtractor {

    private static final Pattern BLOCK_BREAK = Pattern.compile("(?is)</?(?:tr|p|div|li|br|h[1-6]|section)[^>]*>");
    private static final Pattern CELL_BREAK = Pattern.compile("(?is)</?(?:td|th)[^>]*>");
    private static final Set<String> ALLOWED_EXTENSIONS = Set.of(
            ".pdf", ".csv", ".tsv", ".xls", ".xlsx", ".ofx", ".qfx", ".mt940", ".sta", ".xml", ".txt");

    public record GmailAttachmentRef(
            String attachmentId,
            String fileName,
            String mimeType,
            long sizeBytes,
            byte[] inlineBytes) {}

    public record ExtractedEmailContent(
            String plainText,
            String htmlText,
            String htmlAsText,
            String combinedCleanBody,
            List<GmailAttachmentRef> attachments) {}

    private MimeEmailExtractor() {}

    public static ExtractedEmailContent extract(JsonNode payload) {
        StringBuilder plain = new StringBuilder();
        StringBuilder html = new StringBuilder();
        List<GmailAttachmentRef> attachments = new ArrayList<>();
        if (payload != null && !payload.isMissingNode()) {
            walkPart(payload, plain, html, attachments);
        }
        String plainStr = DocumentIndexingService.sanitizeUntrustedText(plain.toString());
        String htmlRaw = html.toString();
        String htmlClean = htmlToStructuredText(htmlRaw);
        String combined = combineBodies(plainStr, htmlClean);
        return new ExtractedEmailContent(plainStr, htmlRaw, htmlClean, combined, List.copyOf(attachments));
    }

    private static void walkPart(
            JsonNode part,
            StringBuilder plain,
            StringBuilder html,
            List<GmailAttachmentRef> attachments) {
        if (part == null || part.isMissingNode()) {
            return;
        }
        String mime = part.path("mimeType").asText("").toLowerCase(Locale.ROOT);
        String fileName = part.path("filename").asText("").trim();
        JsonNode bodyNode = part.path("body");
        String attachmentId = bodyNode.path("attachmentId").asText("").trim();
        long size = bodyNode.path("size").asLong(0L);
        String bodyData = bodyNode.path("data").asText("");
        boolean isAttachmentHeader = hasAttachmentDisposition(part);

        if (isSupportedAttachment(mime, fileName, attachmentId, isAttachmentHeader)) {
            String safeName = fileName.isBlank() ? guessFilename(mime, attachmentId) : fileName;
            byte[] inline = attachmentId.isBlank() && !bodyData.isBlank()
                    ? decodeBase64Url(bodyData) : null;
            attachments.add(new GmailAttachmentRef(
                    attachmentId.isBlank() ? null : attachmentId,
                    safeName,
                    mime,
                    inline != null && size == 0 ? inline.length : size,
                    inline));
        } else if ("text/plain".equals(mime) && !bodyData.isBlank()) {
            String decoded = new String(decodeBase64Url(bodyData), StandardCharsets.UTF_8);
            if (!decoded.isBlank()) {
                if (!plain.isEmpty()) plain.append('\n');
                plain.append(decoded);
            }
        } else if ("text/html".equals(mime) && !bodyData.isBlank()) {
            String decoded = new String(decodeBase64Url(bodyData), StandardCharsets.UTF_8);
            if (!decoded.isBlank()) {
                if (!html.isEmpty()) html.append('\n');
                html.append(decoded);
            }
        }

        JsonNode subParts = part.path("parts");
        if (subParts.isArray()) {
            for (JsonNode child : subParts) {
                walkPart(child, plain, html, attachments);
            }
        }
    }

    public static String htmlToStructuredText(String html) {
        if (html == null || html.isBlank()) {
            return "";
        }
        String withCells = CELL_BREAK.matcher(html).replaceAll(" | ");
        String withLines = BLOCK_BREAK.matcher(withCells).replaceAll("\n");
        String clean = DocumentIndexingService.sanitizeUntrustedText(withLines);
        return clean.replaceAll("(\\s*\\|\\s*)+", " | ")
                .replaceAll("(?m)^\\|\\s*", "")
                .replaceAll("(?m)\\s*\\|$", "")
                .trim();
    }

    private static String combineBodies(String plain, String htmlText) {
        if (plain.isBlank()) return htmlText;
        if (htmlText.isBlank()) return plain;
        if (htmlText.length() > plain.length() * 1.15 || htmlText.contains("|")) {
            return plain + "\n\n" + htmlText;
        }
        return plain.length() >= htmlText.length() ? plain : htmlText;
    }

    private static boolean hasAttachmentDisposition(JsonNode part) {
        JsonNode headers = part.path("headers");
        if (!headers.isArray()) return false;
        for (JsonNode h : headers) {
            if ("Content-Disposition".equalsIgnoreCase(h.path("name").asText(""))) {
                String val = h.path("value").asText("").toLowerCase(Locale.ROOT);
                if (val.contains("attachment")) return true;
            }
        }
        return false;
    }

    private static boolean isSupportedAttachment(
            String mime, String fileName, String attachmentId, boolean attachmentDisp) {
        String lowerName = fileName.toLowerCase(Locale.ROOT);
        if (mime.contains("pdf") || lowerName.endsWith(".pdf")) return true;
        if (mime.contains("spreadsheet") || mime.contains("excel") || mime.contains("csv")
                || mime.contains("ofx") || mime.contains("qfx") || mime.contains("camt")) {
            return true;
        }
        for (String ext : ALLOWED_EXTENSIONS) {
            if (lowerName.endsWith(ext)) return true;
        }
        return (!attachmentId.isBlank() || attachmentDisp) && !fileName.isBlank()
                && !mime.startsWith("image/");
    }

    private static String guessFilename(String mime, String attachmentId) {
        if (mime.contains("pdf")) return "statement-" + shortId(attachmentId) + ".pdf";
        if (mime.contains("csv")) return "statement-" + shortId(attachmentId) + ".csv";
        if (mime.contains("spreadsheet")) return "statement-" + shortId(attachmentId) + ".xlsx";
        if (mime.contains("excel")) return "statement-" + shortId(attachmentId) + ".xls";
        return "attachment-" + shortId(attachmentId) + ".bin";
    }

    private static String shortId(String id) {
        if (id == null || id.isBlank()) return "inline";
        return id.length() > 10 ? id.substring(0, 10) : id;
    }

    /** Safely decodes padded or unpadded Base64URL payloads; returns empty array on corrupt input. */
    public static byte[] decodeBase64Url(String raw) {
        if (raw == null || raw.isBlank()) {
            return new byte[0];
        }
        String sanitized = raw.replaceAll("\\s+", "");
        try {
            return Base64.getUrlDecoder().decode(sanitized);
        } catch (IllegalArgumentException ex) {
            try {
                return Base64.getDecoder().decode(sanitized);
            } catch (IllegalArgumentException ignored) {
                return new byte[0];
            }
        }
    }
}
