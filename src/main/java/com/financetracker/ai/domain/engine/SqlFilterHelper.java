package com.financetracker.ai.domain.engine;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.List;

/** Shared SQL filter builders and deterministic money conversion helpers across analytics/RAG. */
public final class SqlFilterHelper {

    private SqlFilterHelper() {}

    /** Builds a parameterized `AND alias.person_id ...` clause for ALL / SHARED / specific personId. */
    public static String personClause(String alias, String personId, List<Object> args) {
        if (personId == null || personId.isBlank() || "ALL".equalsIgnoreCase(personId)) {
            return "";
        }
        if ("SHARED".equalsIgnoreCase(personId)) {
            return " AND " + alias + ".person_id IS NULL";
        }
        args.add(personId.trim());
        return " AND " + alias + ".person_id = ?";
    }

    /** Appends parameterized person filter directly to a SQL StringBuilder. */
    public static void appendPersonClause(
            StringBuilder sql, String alias, String personId, List<Object> args) {
        sql.append(personClause(alias, personId, args));
    }

    /** Converts JDBC/JSON numeric or string values deterministically to scale-2 HALF_UP BigDecimal. */
    public static BigDecimal toBigDecimal(Object val) {
        if (val == null) {
            return BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);
        }
        if (val instanceof BigDecimal bd) {
            return bd.setScale(2, RoundingMode.HALF_UP);
        }
        try {
            return new BigDecimal(val.toString().trim()).setScale(2, RoundingMode.HALF_UP);
        } catch (NumberFormatException e) {
            return BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);
        }
    }
}
