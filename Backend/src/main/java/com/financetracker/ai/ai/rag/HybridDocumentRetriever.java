package com.financetracker.ai.ai.rag;

import com.financetracker.ai.ai.rag.RagModels.DocCitation;
import com.financetracker.ai.domain.engine.PeriodRange;
import com.financetracker.ai.domain.entity.HouseholdPreference;
import com.financetracker.ai.repository.jpa.HouseholdPreferenceRepository;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

/**
 * Hybrid lexical (PostgreSQL full-text) + keyword/recency/metadata reranker
 * over ingested {@code document_chunks}. Works 100% offline with zero LLM dependency.
 */
@Slf4j
@Service
public class HybridDocumentRetriever {

    private final JdbcTemplate jdbc;
    private HouseholdPreferenceRepository prefRepo;

    @Autowired(required = false)
    public void setPrefRepo(HouseholdPreferenceRepository prefRepo) {
        this.prefRepo = prefRepo;
    }

    @Autowired
    public HybridDocumentRetriever(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    public List<DocCitation> search(String query, PeriodRange range, int limit) {
        HouseholdPreference pref = prefRepo != null ? prefRepo.findById("DEFAULT").orElse(null) : null;
        if (pref != null && !pref.isRagSemanticSearchEnabled() && !pref.isRagHybridRetrievalEnabled()) {
            return List.of();
        }
        int effectiveLimit = pref != null ? pref.getRagResultLimit() : limit;
        int topK = Math.max(1, Math.min(effectiveLimit, 20));
        String ftsQuery = buildFtsQuery(query);
        List<DocCitation> candidates = new ArrayList<>();

        if (!ftsQuery.isBlank()) {
            try {
                List<Map<String, Object>> rows = jdbc.queryForList("""
                    SELECT dc.id AS chunk_id, dc.document_id, dc.chunk_text, dc.doc_date,
                           d.source_provider, d.document_type, d.extraction_metadata,
                           ts_rank(dc.search_vector, plainto_tsquery('simple', ?)) AS rank_score
                    FROM document_chunks dc
                    JOIN financial_source_documents d ON d.id = dc.document_id
                    WHERE dc.search_vector @@ plainto_tsquery('simple', ?)
                    ORDER BY rank_score DESC
                    LIMIT 25
                    """, ftsQuery, ftsQuery);
                candidates.addAll(scoreAndMap(rows, query, range));
            } catch (Exception e) {
                log.debug("PostgreSQL full-text search fallback to LIKE: {}", e.getMessage());
            }
        }

        if (candidates.isEmpty()) {
            List<String> terms = extractKeywords(query);
            if (!terms.isEmpty()) {
                String kw = "%" + terms.get(0) + "%";
                List<Map<String, Object>> rows = jdbc.queryForList("""
                    SELECT dc.id AS chunk_id, dc.document_id, dc.chunk_text, dc.doc_date,
                           d.source_provider, d.document_type, d.extraction_metadata,
                           0.0 AS rank_score
                    FROM document_chunks dc
                    JOIN financial_source_documents d ON d.id = dc.document_id
                    WHERE UPPER(dc.chunk_text) LIKE UPPER(?)
                    ORDER BY dc.created_at DESC
                    LIMIT 20
                    """, kw);
                candidates.addAll(scoreAndMap(rows, query, range));
            }
        }

        Map<String, DocCitation> dedupByDoc = new LinkedHashMap<>();
        candidates.stream()
                .sorted(Comparator.comparingDouble(DocCitation::score).reversed())
                .forEach(c -> dedupByDoc.putIfAbsent(c.docId(), c));
        return dedupByDoc.values().stream().limit(topK).toList();
    }

    private List<DocCitation> scoreAndMap(
            List<Map<String, Object>> rows, String query, PeriodRange range) {
        List<String> terms = extractKeywords(query);
        List<DocCitation> out = new ArrayList<>();
        for (Map<String, Object> r : rows) {
            String chunkId = String.valueOf(r.get("chunk_id"));
            String docId = String.valueOf(r.get("document_id"));
            String text = String.valueOf(r.get("chunk_text"));
            String provider = String.valueOf(r.get("source_provider"));
            String docType = String.valueOf(r.get("document_type"));
            String meta = r.get("extraction_metadata") != null
                    ? String.valueOf(r.get("extraction_metadata")) : "";
            double bm25 = r.get("rank_score") instanceof Number n ? Math.abs(n.doubleValue()) : 0.0;

            String lowerText = text.toLowerCase(Locale.ROOT);
            int hits = 0;
            for (String t : terms) {
                if (lowerText.contains(t)) hits++;
            }
            double termOverlap = terms.isEmpty() ? 0.5 : (double) hits / terms.size();
            double dateBoost = computeDateBoost(r.get("doc_date"), range);
            double score = Math.max(0.05, Math.min(0.99,
                    0.45 * termOverlap + 0.35 * (1.0 / (1.0 + bm25)) + dateBoost));

            String title = provider + " · " + docType;
            if (meta.contains("\"subject\"") || meta.contains("\"fileName\"")) {
                title = meta.length() > 80 ? meta.substring(0, 80) : meta;
            }
            String snippet = text.length() > 260 ? text.substring(0, 260) + "..." : text;
            out.add(new DocCitation(docId, chunkId, provider, docType, title, snippet,
                    Math.round(score * 100.0) / 100.0));
        }
        return out;
    }

    private static double computeDateBoost(Object rawDocDate, PeriodRange range) {
        if (range == null || rawDocDate == null) return 0.15;
        LocalDateTime docDt = parseDocDate(rawDocDate);
        if (docDt == null) return 0.10;
        boolean inRange = !docDt.isBefore(range.startInclusive()) && docDt.isBefore(range.endExclusive());
        return inRange ? 0.20 : 0.02;
    }

    private static LocalDateTime parseDocDate(Object raw) {
        try {
            if (raw instanceof Number n) {
                return LocalDateTime.ofInstant(
                        Instant.ofEpochMilli(n.longValue()), ZoneId.systemDefault());
            }
            String s = String.valueOf(raw).trim();
            if (s.matches("\\d{10,13}")) {
                long val = Long.parseLong(s);
                return LocalDateTime.ofInstant(
                        Instant.ofEpochMilli(s.length() == 10 ? val * 1000L : val),
                        ZoneId.systemDefault());
            }
            if (s.length() >= 19) {
                return LocalDateTime.parse(s.substring(0, 19).replace(' ', 'T'));
            }
        } catch (Exception ignored) { /* fallback cleanly */ }
        return null;
    }

    private static String buildFtsQuery(String query) {
        List<String> kws = extractKeywords(query);
        if (kws.isEmpty()) return "";
        return kws.stream().limit(6)
                .map(k -> "\"" + k.replace("\"", "") + "\"*")
                .reduce((a, b) -> a + " OR " + b)
                .orElse("");
    }

    private static List<String> extractKeywords(String query) {
        if (query == null) return List.of();
        String[] stop = {"find", "show", "what", "which", "when", "where", "how", "much", "many",
                "did", "does", "was", "were", "the", "this", "that", "last", "month", "year",
                "from", "with", "about", "received", "spent", "spend", "my", "for", "and", "or",
                "are", "can", "you", "please", "all", "total", "compare"};
        var stopSet = java.util.Set.of(stop);
        List<String> out = new ArrayList<>();
        for (String tok : query.toLowerCase(Locale.ROOT).split("[^a-z0-9]+")) {
            if (tok.length() >= 3 && !stopSet.contains(tok) && !out.contains(tok)) {
                out.add(tok);
            }
        }
        return out;
    }
}
