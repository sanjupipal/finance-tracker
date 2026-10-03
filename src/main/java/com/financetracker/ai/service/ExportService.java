package com.financetracker.ai.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.financetracker.ai.repository.ReferenceRepository;
import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
import java.util.Set;
import lombok.extern.slf4j.Slf4j;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Slf4j
@Service
public class ExportService {
    private static final Set<String> TYPES =
        Set.of("INCOME", "EXPENSE", "INVESTMENT", "TRANSFER", "REFUND", "UNKNOWN");
    private static final Set<String> STATUSES =
        Set.of("CONFIRMED", "NEEDS_REVIEW", "REJECTED", "DUPLICATE");

    public record ImportResult(int imported, int skipped) {}

    private final JdbcTemplate jdbc;
    private final ObjectMapper mapper;
    private final ReferenceRepository refs;

    public ExportService(JdbcTemplate jdbc, ObjectMapper mapper, ReferenceRepository refs) {
        this.jdbc = jdbc;
        this.mapper = mapper;
        this.refs = refs;
    }

    public String exportAll() throws Exception {
        return mapper.writerWithDefaultPrettyPrinter().writeValueAsString(exportAllMap());
    }

    /** Structured backup of all 7 tables, for both Thymeleaf and JSON endpoints. */
    public Map<String, Object> exportAllMap() {
        return Map.of(
            "persons", jdbc.queryForList("SELECT * FROM persons"),
            "accounts", jdbc.queryForList("SELECT * FROM accounts"),
            "categories", jdbc.queryForList("SELECT * FROM categories"),
            "transactions", jdbc.queryForList("SELECT * FROM transactions"),
            "goals", jdbc.queryForList("SELECT * FROM goals"),
            "investments", jdbc.queryForList("SELECT * FROM investments"),
            "merchant_rules", jdbc.queryForList("SELECT * FROM merchant_rules"));
    }

    @Transactional
    public ImportResult importAll(String json) throws Exception {
        @SuppressWarnings("unchecked")
        Map<String, Object> data = mapper.readValue(json, Map.class);
        return importAll(data);
    }

    @Transactional
    @SuppressWarnings("unchecked")
    public ImportResult importAll(Map<String, Object> data) {
        List<Map<String, Object>> txs = (List<Map<String, Object>>) data.getOrDefault("transactions", List.of());
        int imported = 0, skipped = 0;
        for (Map<String, Object> t : txs) {
            if (!isValidRow(t)) {
                skipped++;
                continue;
            }
            Integer c = jdbc.queryForObject("SELECT COUNT(*) FROM transactions WHERE id=?",
                Integer.class, String.valueOf(t.get("id")));
            if (c != null && c > 0) {
                skipped++; // idempotent re-import
                continue;
            }
            jdbc.update("INSERT INTO transactions (id, tx_date, amount, currency, type, merchant, category_id, person_id, account_id, source, confidence, status, notes) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)",
                t.get("id"), t.get("tx_date"), t.get("amount"), t.getOrDefault("currency", "INR"),
                t.get("type"), t.get("merchant"), t.get("category_id"), t.get("person_id"),
                t.get("account_id"), t.getOrDefault("source", "MANUAL"), t.getOrDefault("confidence", 1.0),
                t.getOrDefault("status", "CONFIRMED"), t.get("notes"));
            imported++;
        }
        return new ImportResult(imported, skipped);
    }

    /** Rejects malformed or referentially-invalid rows from untrusted JSON. */
    boolean isValidRow(Map<String, Object> t) {
        if (t.get("id") == null || String.valueOf(t.get("id")).isBlank()) return false;
        if (t.get("tx_date") == null || String.valueOf(t.get("tx_date")).isBlank()) return false;
        BigDecimal amount;
        try {
            amount = new BigDecimal(String.valueOf(t.get("amount")));
        } catch (Exception e) {
            return false;
        }
        if (amount.compareTo(BigDecimal.ZERO) <= 0) return false;
        if (!TYPES.contains(String.valueOf(t.get("type")))) return false;
        if (!STATUSES.contains(String.valueOf(t.getOrDefault("status", "CONFIRMED")))) return false;
        Object cat = t.get("category_id");
        if (cat != null && !String.valueOf(cat).isBlank() && !refs.categoryExists(String.valueOf(cat))) return false;
        Object person = t.get("person_id");
        if (person != null && !String.valueOf(person).isBlank() && !refs.personExists(String.valueOf(person))) return false;
        Object account = t.get("account_id");
        if (account != null && !String.valueOf(account).isBlank() && !refs.accountExists(String.valueOf(account))) return false;
        return true;
    }
}
