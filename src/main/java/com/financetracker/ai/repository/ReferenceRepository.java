package com.financetracker.ai.repository;

import java.util.List;
import java.util.Map;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

@Repository
public class ReferenceRepository {
    private final JdbcTemplate jdbc;
    public ReferenceRepository(JdbcTemplate jdbc) { this.jdbc = jdbc; }

    public boolean accountExists(String id) { return count("accounts", id); }
    public boolean personExists(String id) { return count("persons", id); }
    public boolean categoryExists(String id) { return count("categories", id); }
    private boolean count(String table, String id) {
        if (id == null) return false;
        Integer c = jdbc.queryForObject("SELECT COUNT(*) FROM " + table + " WHERE id=?", Integer.class, id);
        return c != null && c > 0;
    }

    public String categoryForMerchant(String text) {
        List<Map<String, Object>> rules = jdbc.queryForList("SELECT * FROM merchant_rules");
        String upper = text.toUpperCase();
        for (Map<String, Object> r : rules) {
            String pattern = String.valueOf(r.get("pattern")).toUpperCase();
            if (upper.contains(pattern)) return String.valueOf(r.get("category_id"));
        }
        return null;
    }

    public List<Map<String, Object>> categories() { return jdbc.queryForList("SELECT * FROM categories ORDER BY id"); }
    public List<Map<String, Object>> accounts() { return jdbc.queryForList("SELECT * FROM accounts WHERE active=TRUE"); }
    public List<Map<String, Object>> persons() { return jdbc.queryForList("SELECT * FROM persons WHERE active=TRUE"); }
}
