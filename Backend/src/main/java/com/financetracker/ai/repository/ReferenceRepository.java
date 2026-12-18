package com.financetracker.ai.repository;

import com.financetracker.ai.config.CurrentUser;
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
        return id != null && found("SELECT COUNT(*) FROM accounts WHERE id=? AND owner_user_id=?",
                id, CurrentUser.requireUserId());
    }
    /** Household members carry income, so a person id only resolves for its owner. */
    public boolean personExists(String id) {
        return id != null && found("SELECT COUNT(*) FROM persons WHERE id=? AND owner_user_id=?",
                id, CurrentUser.requireUserId());
    }
    public boolean categoryExists(String id) {
        return id != null && found("SELECT COUNT(*) FROM categories WHERE id=?", id);
    }
    private boolean found(String countSql, Object... args) {
        Integer c = jdbc.queryForObject(countSql, Integer.class, args);
        return c != null && c > 0;
    }

    public List<Map<String, Object>> categories() { return jdbc.queryForList("SELECT * FROM categories ORDER BY id"); }
    public List<Map<String, Object>> accounts() {
        return jdbc.queryForList("SELECT * FROM accounts WHERE active=TRUE AND owner_user_id=? ORDER BY name",
                CurrentUser.requireUserId());
    }
    public List<Map<String, Object>> persons() {
        return jdbc.queryForList("SELECT * FROM persons WHERE active=TRUE AND owner_user_id=?",
                CurrentUser.requireUserId());
    }
}
