package com.financetracker.ai.repository;

import java.util.List;
import java.util.Map;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

@Repository
public class ReferenceRepository {
    private final JdbcTemplate jdbc;
    public ReferenceRepository(JdbcTemplate jdbc) { this.jdbc = jdbc; }

    /** Accounts are per-user: an account id only resolves for its owner. */
    public boolean accountExists(String id) {
        if (id == null) return false;
        Integer c = jdbc.queryForObject("SELECT COUNT(*) FROM accounts WHERE id=? AND owner_user_id=?",
                Integer.class, id, com.financetracker.ai.config.CurrentUser.requireUserId());
        return c != null && c > 0;
    }
    public boolean personExists(String id) { return count("persons", id); }
    public boolean categoryExists(String id) { return count("categories", id); }
    private boolean count(String table, String id) {
        if (id == null) return false;
        Integer c = jdbc.queryForObject("SELECT COUNT(*) FROM " + table + " WHERE id=?", Integer.class, id);
        return c != null && c > 0;
    }

    public List<Map<String, Object>> categories() { return jdbc.queryForList("SELECT * FROM categories ORDER BY id"); }
    public List<Map<String, Object>> accounts() {
        return jdbc.queryForList("SELECT * FROM accounts WHERE active=TRUE AND owner_user_id=? ORDER BY name",
                com.financetracker.ai.config.CurrentUser.requireUserId());
    }
    public List<Map<String, Object>> persons() { return jdbc.queryForList("SELECT * FROM persons WHERE active=TRUE"); }
}
