package com.financetracker.ai.repository;

import java.util.List;
import java.util.Map;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

@Repository
public class TransactionRepository {
    private final JdbcTemplate jdbc;
    public TransactionRepository(JdbcTemplate jdbc) { this.jdbc = jdbc; }

    public List<Map<String, Object>> search(String merchant, String categoryId, String personId,
            String accountId, String status, String fromDate, String toDate, int limit) {
        StringBuilder sql = new StringBuilder("SELECT * FROM transactions WHERE 1=1");
        java.util.List<Object> args = new java.util.ArrayList<>();
        if (merchant != null && !merchant.isBlank()) { sql.append(" AND merchant LIKE ?"); args.add("%" + merchant + "%"); }
        if (categoryId != null && !categoryId.isBlank()) { sql.append(" AND category_id=?"); args.add(categoryId); }
        if (personId != null && !personId.isBlank()) { sql.append(" AND person_id=?"); args.add(personId); }
        if (accountId != null && !accountId.isBlank()) { sql.append(" AND account_id=?"); args.add(accountId); }
        if (status != null && !status.isBlank()) { sql.append(" AND status=?"); args.add(status); }
        if (fromDate != null && !fromDate.isBlank()) { sql.append(" AND tx_date>=?"); args.add(fromDate); }
        if (toDate != null && !toDate.isBlank()) { sql.append(" AND tx_date<=?"); args.add(toDate); }
        sql.append(" ORDER BY tx_date DESC LIMIT ?");
        args.add(Math.max(1, Math.min(limit, 500)));
        return jdbc.queryForList(sql.toString(), args.toArray());
    }

    public int insert(Map<String, Object> tx) {
        return jdbc.update("""
            INSERT INTO transactions (id, tx_date, amount, currency, type, merchant, category_id,
            person_id, account_id, payment_method, reference_id, source, raw_message_id,
            confidence, status, notes) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)""",
            tx.get("id"), tx.get("txDate"), tx.get("amount"), tx.getOrDefault("currency", "INR"),
            tx.get("type"), tx.get("merchant"), tx.get("categoryId"), tx.get("personId"),
            tx.get("accountId"), tx.get("paymentMethod"), tx.get("referenceId"), tx.get("source"),
            tx.get("rawMessageId"), tx.getOrDefault("confidence", 1.0), tx.get("status"), tx.get("notes"));
    }

    public int updateStatus(String id, String status) {
        return jdbc.update("UPDATE transactions SET status=?, updated_at=CURRENT_TIMESTAMP WHERE id=?", status, id);
    }

    public int updateCategory(String id, String categoryId) {
        return jdbc.update("UPDATE transactions SET category_id=?, status='CONFIRMED', updated_at=CURRENT_TIMESTAMP WHERE id=?", categoryId, id);
    }

    public boolean exists(String id) {
        Integer c = jdbc.queryForObject("SELECT COUNT(*) FROM transactions WHERE id=?", Integer.class, id);
        return c != null && c > 0;
    }

    public List<Map<String, Object>> findFingerprintDuplicates(java.math.BigDecimal amount, String merchant, String accountId) {
        return jdbc.queryForList("""
            SELECT * FROM transactions WHERE amount=? AND merchant=? AND (account_id=? OR (account_id IS NULL AND ? IS NULL))
            AND datetime(tx_date) >= datetime('now','-2 hours')""", amount, merchant, accountId, accountId);
    }

    public int deleteById(String id) {
        return jdbc.update(
                "DELETE FROM transactions WHERE id=?",
                id);
    }
}
