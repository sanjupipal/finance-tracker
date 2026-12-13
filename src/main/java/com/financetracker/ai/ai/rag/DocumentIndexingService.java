package com.financetracker.ai.ai.rag;

import com.financetracker.ai.domain.entity.DocumentChunk;
import com.financetracker.ai.domain.entity.HouseholdPreference;
import com.financetracker.ai.repository.jpa.DocumentChunkRepository;
import com.financetracker.ai.repository.jpa.HouseholdPreferenceRepository;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.regex.Pattern;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Sanitizes untrusted document/email text and chunks it into {@code document_chunks}
 * (which automatically syncs the SQLite FTS5 virtual table via DB triggers).
 */
@Slf4j
@Service
public class DocumentIndexingService {

    private static final int CHUNK_SIZE = 700;
    private static final int CHUNK_OVERLAP = 100;
    private static final Pattern SCRIPT_STYLE =
            Pattern.compile("(?is)<(script|style)\\b[^>]*>.*?</\\1>");
    private static final Pattern HIDDEN_STYLE = Pattern.compile(
            "(?is)<([a-z0-9]+)\\b[^>]*(?:\\bhidden\\b|style\\s*=\\s*[\"'][^\"']*(?:display\\s*:\\s*none"
                    + "|visibility\\s*:\\s*hidden|opacity\\s*:\\s*0|font-size\\s*:\\s*0)[^\"']*[\"'])[^>]*>"
                    + ".*?</\\1>");
    private static final Pattern HTML_TAGS = Pattern.compile("<[^>]+>");
    private static final Pattern FENCE_TAG = Pattern.compile("(?i)</?untrusted_evidence[^>]*>|\\buntrusted_evidence\\b");
    private static final Pattern INVISIBLE_CHARS = Pattern.compile("[\\u200B-\\u200D\\uFEFF\\p{Cntrl}&&[^\n\t]]");

    private final DocumentChunkRepository chunkRepo;
    private HouseholdPreferenceRepository prefRepo;

    @Autowired(required = false)
    public void setPrefRepo(HouseholdPreferenceRepository prefRepo) {
        this.prefRepo = prefRepo;
    }

    @Autowired
    public DocumentIndexingService(DocumentChunkRepository chunkRepo) {
        this.chunkRepo = chunkRepo;
    }

    public static String sanitizeUntrustedText(String raw) {
        if (raw == null || raw.isBlank()) return "";
        String cleaned = SCRIPT_STYLE.matcher(raw).replaceAll(" ");
        for (int pass = 0; pass < 3; pass++) {
            cleaned = HIDDEN_STYLE.matcher(cleaned).replaceAll(" ");
        }
        cleaned = HTML_TAGS.matcher(cleaned).replaceAll(" ");
        cleaned = cleaned.replace("&nbsp;", " ")
                .replace("&amp;", "&")
                .replace("&lt;", " ")
                .replace("&gt;", " ");
        cleaned = FENCE_TAG.matcher(cleaned).replaceAll(" ");
        cleaned = HTML_TAGS.matcher(cleaned).replaceAll(" ");
        cleaned = INVISIBLE_CHARS.matcher(cleaned).replaceAll("");
        return cleaned.replaceAll("[ \\t\\x0B\\f\\r]+", " ")
                .replaceAll("\\n{3,}", "\n\n")
                .trim();
    }

    @Transactional
    public int indexDocument(
            String documentId,
            String rawText,
            LocalDateTime docDate,
            String accountId,
            String metadataJson) {
        if (documentId == null || rawText == null || rawText.isBlank()) return 0;
        if (prefRepo != null) {
            HouseholdPreference p = prefRepo.findById("DEFAULT").orElse(null);
            if (p != null && !p.isRagDocIndexingEnabled()) return 0;
        }
        String clean = sanitizeUntrustedText(rawText);
        if (clean.isBlank()) return 0;

        chunkRepo.deleteByDocumentId(documentId);
        List<String> slices = chunkText(clean);
        int idx = 0;
        for (String slice : slices) {
            int tokens = slice.split("\\s+").length;
            chunkRepo.save(new DocumentChunk(
                    UUID.randomUUID().toString(),
                    documentId,
                    idx++,
                    slice,
                    tokens,
                    docDate,
                    accountId,
                    metadataJson));
        }
        log.debug("Indexed {} chunk(s) for document {}", idx, documentId);
        return idx;
    }

    @Transactional
    public void deleteDocumentChunks(String documentId) {
        if (documentId != null) {
            chunkRepo.deleteByDocumentId(documentId);
        }
    }

    static List<String> chunkText(String text) {
        List<String> out = new ArrayList<>();
        if (text.length() <= CHUNK_SIZE) {
            out.add(text);
            return out;
        }
        int start = 0;
        while (start < text.length()) {
            int end = Math.min(text.length(), start + CHUNK_SIZE);
            if (end < text.length()) {
                int space = text.lastIndexOf(' ', end);
                if (space > start + CHUNK_SIZE / 2) {
                    end = space;
                }
            }
            String piece = text.substring(start, end).trim();
            if (!piece.isEmpty()) out.add(piece);
            if (end >= text.length()) break;
            start = Math.max(start + 1, end - CHUNK_OVERLAP);
        }
        return out;
    }
}
