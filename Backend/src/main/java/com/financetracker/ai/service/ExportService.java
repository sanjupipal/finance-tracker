package com.financetracker.ai.service;

import com.financetracker.ai.config.CurrentUser;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.financetracker.ai.repository.ReferenceRepository;
import java.math.BigDecimal;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.sql.Timestamp;
import java.time.LocalDateTime;
import java.util.Set;
import lombok.extern.slf4j.Slf4j;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Slf4j
@Service
public class ExportService {
    private static final Set<String> TYPES = Set.of(
            "INCOME", "EXPENSE", "INVESTMENT", "TRANSFER", "REFUND",
            "CASH_WITHDRAWAL", "CASH_DEPOSIT", "CC_PAYMENT", "LOAN_REPAYMENT", "UNKNOWN");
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

    /**
     * Structured backup allowlist. Explicitly excludes mailbox_connections (OAuth tokens)
     * and raw credentials from exports.
     */
    public Map<String, Object> exportAllMap() {
        String owner = CurrentUser.requireUserId();
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("persons", jdbc.queryForList("SELECT * FROM persons WHERE owner_user_id = ?", owner));
        out.put("accounts", jdbc.queryForList("SELECT * FROM accounts WHERE owner_user_id = ?", owner));
        out.put("categories", jdbc.queryForList("SELECT * FROM categories"));
        out.put("transactions", jdbc.queryForList("SELECT * FROM transactions WHERE owner_user_id = ?", owner));
        out.put("transaction_splits", jdbc.queryForList(
            "SELECT s.* FROM transaction_splits s JOIN transactions t ON t.id = s.transaction_id WHERE t.owner_user_id = ?", owner));
        out.put("tags", jdbc.queryForList("SELECT * FROM tags"));
        out.put("transaction_tags", jdbc.queryForList(
            "SELECT g.* FROM transaction_tags g JOIN transactions t ON t.id = g.transaction_id WHERE t.owner_user_id = ?", owner));
        out.put("goals", jdbc.queryForList("SELECT * FROM goals WHERE owner_user_id = ?", owner));
        out.put("investments", jdbc.queryForList("SELECT * FROM investments WHERE owner_user_id = ?", owner));
        out.put("merchant_rules", jdbc.queryForList("SELECT * FROM merchant_rules"));
        out.put("budgets", jdbc.queryForList("SELECT * FROM budgets WHERE owner_user_id = ?", owner));
        out.put("bills", jdbc.queryForList("SELECT * FROM bills WHERE owner_user_id = ?", owner));
        out.put("credit_cards", jdbc.queryForList("SELECT * FROM credit_cards WHERE owner_user_id = ?", owner));
        return out;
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
                skipped++;
                continue;
            }
            jdbc.update("""
                INSERT INTO transactions (id, tx_date, amount, currency, type, subtype, merchant,
                category_id, person_id, account_id, payment_method, reference_id, tx_hash,
                source, confidence, status, notes, is_split, owner_user_id)
                VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)""",
                t.get("id"), parseTimestamp(t.get("tx_date")), t.get("amount"), t.getOrDefault("currency", "INR"),
                t.get("type"), t.get("subtype"), t.get("merchant"), t.get("category_id"),
                t.get("person_id"), t.get("account_id"), t.get("payment_method"), t.get("reference_id"),
                t.get("tx_hash"), t.getOrDefault("source", "MANUAL"), t.getOrDefault("confidence", 1.0),
                t.getOrDefault("status", "CONFIRMED"), t.get("notes"), t.getOrDefault("is_split", false), CurrentUser.requireUserId());
            imported++;
        }
        return new ImportResult(imported, skipped);
    }

    /** Rejects malformed or referentially-invalid rows from untrusted JSON. */
    boolean isValidRow(Map<String, Object> t) {
        if (t.get("id") == null || String.valueOf(t.get("id")).isBlank()) return false;
        if (t.get("tx_date") == null || String.valueOf(t.get("tx_date")).isBlank()) return false;
        try {
            parseTimestamp(t.get("tx_date"));
        } catch (Exception e) {
            return false;
        }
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

    private Timestamp parseTimestamp(Object value) {
        if (value == null) {
            throw new IllegalArgumentException("tx_date is required");
        }
        String raw = String.valueOf(value).trim();
        if (raw.length() >= 19) {
            raw = raw.substring(0, 19).replace('T', ' ');
        }
        return Timestamp.valueOf(LocalDateTime.parse(raw.replace(' ', 'T')));
    }
}
