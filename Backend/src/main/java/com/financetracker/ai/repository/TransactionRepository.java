package com.financetracker.ai.repository;

import java.math.BigDecimal;
import java.sql.Timestamp;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.List;
import com.financetracker.ai.config.CurrentUser;
import java.util.Map;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

@Repository
public class TransactionRepository {
    private static final DateTimeFormatter SQL_DT =
            DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss");
    private final JdbcTemplate jdbc;

    public TransactionRepository(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    public List<Map<String, Object>> search(String merchant, String categoryId, String personId,
            String accountId, String status, String fromDate, String toDate, int limit) {
        return search(merchant, categoryId, personId, accountId, status,
                fromDate, toDate, null, null, limit);
    }

    public List<Map<String, Object>> search(String merchant, String categoryId, String personId,
            String accountId, String status, String fromDate, String toDate,
            String type, String tag, int limit) {
        return search(merchant, categoryId, personId, accountId, status,
                fromDate, toDate, type, tag, null, limit);
    }

    public List<Map<String, Object>> search(String merchant, String categoryId, String personId,
            String accountId, String status, String fromDate, String toDate,
            String type, String tag, List<String> ids, int limit) {
        StringBuilder sql = new StringBuilder(
                "SELECT t.*, c.name AS category_name FROM transactions t "
                + "LEFT JOIN categories c ON c.id = t.category_id WHERE t.owner_user_id = ?");
        List<Object> args = new ArrayList<>();
        args.add(CurrentUser.requireUserId());
        if (ids != null && !ids.isEmpty()) {
            List<String> clean = ids.stream().filter(id -> id != null && !id.isBlank()).limit(100).toList();
            if (!clean.isEmpty()) {
                sql.append(" AND t.id IN (");
                for (int i = 0; i < clean.size(); i++) {
                    if (i > 0) sql.append(',');
                    sql.append('?');
                    args.add(clean.get(i).trim());
                }
                sql.append(')');
            }
        }
        if (merchant != null && !merchant.isBlank()) {
            sql.append(" AND (UPPER(t.merchant) LIKE UPPER(?) OR UPPER(COALESCE(t.notes,'')) LIKE UPPER(?))");
            String like = "%" + merchant.trim() + "%";
            args.add(like);
            args.add(like);
        }
        if (categoryId != null && !categoryId.isBlank()) {
            String cat = categoryId.trim();
            if ("UNCATEGORIZED".equalsIgnoreCase(cat)) {
                sql.append(" AND ((COALESCE(t.is_split, FALSE) = FALSE"
                        + " AND (t.category_id IS NULL OR t.category_id = ''"
                        + " OR t.category_id = 'UNCATEGORIZED'))"
                        + " OR (t.is_split = TRUE AND EXISTS (SELECT 1 FROM transaction_splits ts"
                        + " WHERE ts.transaction_id = t.id AND (ts.category_id IS NULL"
                        + " OR ts.category_id = '' OR ts.category_id = 'UNCATEGORIZED'))))");
            } else {
                sql.append(" AND ((COALESCE(t.is_split, FALSE) = FALSE AND t.category_id = ?)"
                        + " OR EXISTS (SELECT 1 FROM transaction_splits ts"
                        + " WHERE ts.transaction_id = t.id AND ts.category_id = ?))");
                args.add(cat);
                args.add(cat);
            }
        }
        if (personId != null && !personId.isBlank() && !"ALL".equalsIgnoreCase(personId)) {
            if ("SHARED".equalsIgnoreCase(personId)) {
                sql.append(" AND t.person_id IS NULL");
            } else {
                sql.append(" AND t.person_id=?");
                args.add(personId);
            }
        }
        if (accountId != null && !accountId.isBlank()) {
            sql.append(" AND t.account_id=?");
            args.add(accountId);
        }
        if (status != null && !status.isBlank()) {
            sql.append(" AND t.status=?");
            args.add(status);
        }
        if (type != null && !type.isBlank()) {
            sql.append(" AND t.type=?");
            args.add(type);
        }
        if (fromDate != null && !fromDate.isBlank()) {
            sql.append(" AND t.tx_date>=?");
            args.add(Timestamp.valueOf(LocalDate.parse(fromDate.trim()).atStartOfDay()));
        }
        if (toDate != null && !toDate.isBlank()) {
            // Exclusive next-day bound so the whole of toDate is included.
            sql.append(" AND t.tx_date<?");
            args.add(Timestamp.valueOf(LocalDate.parse(toDate.trim()).plusDays(1).atStartOfDay()));
        }
        if (tag != null && !tag.isBlank()) {
            sql.append(" AND EXISTS (SELECT 1 FROM transaction_tags tt JOIN tags tg ON tg.id=tt.tag_id "
                    + "WHERE tt.transaction_id=t.id AND tg.slug=?)");
            args.add(tag.trim().toLowerCase());
        }
        sql.append(" ORDER BY t.tx_date DESC LIMIT ?");
        args.add(Math.max(1, Math.min(limit, 500)));
        return jdbc.queryForList(sql.toString(), args.toArray());
    }

    public boolean exists(String id) {
        Integer c = jdbc.queryForObject("SELECT COUNT(*) FROM transactions WHERE id=? AND owner_user_id=?",
                Integer.class, id, CurrentUser.requireUserId());
        return c != null && c > 0;
    }

    /** Window around parsed txDate (±48h) so historical backfills dedup accurately. */
    public List<Map<String, Object>> findFingerprintDuplicates(
            BigDecimal amount, String merchant, String accountId, LocalDateTime parsedTxDate) {
        LocalDateTime anchor = parsedTxDate != null ? parsedTxDate : LocalDateTime.now();
        Timestamp start = Timestamp.valueOf(anchor.minusHours(48));
        Timestamp end = Timestamp.valueOf(anchor.plusHours(48));
        String m = merchant != null ? merchant.trim() : "";
        String owner = CurrentUser.requireUserId();
        if (m.length() < 2) {
            return jdbc.queryForList("""
                SELECT * FROM transactions
                WHERE owner_user_id = ?
                  AND status <> 'REJECTED'
                  AND amount = ?
                  AND account_id IS NOT DISTINCT FROM ?
                  AND tx_date >= ? AND tx_date <= ?
                  AND LENGTH(TRIM(COALESCE(merchant,''))) < 2""",
                owner, amount, accountId, start, end);
        }
        return jdbc.queryForList("""
            SELECT * FROM transactions
            WHERE owner_user_id = ?
              AND status <> 'REJECTED'
              AND amount = ?
              AND account_id IS NOT DISTINCT FROM ?
              AND tx_date >= ? AND tx_date <= ?
              AND LENGTH(TRIM(COALESCE(merchant,''))) >= 2
              AND (UPPER(merchant) = UPPER(?)
                   OR UPPER(merchant) LIKE UPPER(?)
                   OR UPPER(?) LIKE '%' || UPPER(merchant) || '%')""",
            owner, amount, accountId, start, end, m, "%" + m + "%", m);
    }

    public int deleteById(String id) {
        return jdbc.update("DELETE FROM transactions WHERE id=? AND owner_user_id=?",
                id, CurrentUser.requireUserId());
    }
}
