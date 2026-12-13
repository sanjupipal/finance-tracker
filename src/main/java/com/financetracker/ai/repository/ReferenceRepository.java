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

    public List<Map<String, Object>> categories() { return jdbc.queryForList("SELECT * FROM categories ORDER BY id"); }
    public List<Map<String, Object>> accounts() { return jdbc.queryForList("SELECT * FROM accounts WHERE active=TRUE"); }
    public List<Map<String, Object>> persons() { return jdbc.queryForList("SELECT * FROM persons WHERE active=TRUE"); }
}
