package com.financetracker.ai.repository;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.testcontainers.containers.PostgreSQLContainer;

/**
 * Proves V26 on databases that already hold V25 data. Each test gets its own database inside a
 * dedicated container so the V25 starting state is exact; the shared test container is untouched.
 */
class PersonalSettingsMigrationTest {

    private static PostgreSQLContainer<?> postgres;
    private static JdbcTemplate admin;

    @BeforeAll
    static void startContainer() {
        postgres = new PostgreSQLContainer<>("postgres:16-alpine")
                .withDatabaseName("postgres").withUsername("finance_app").withPassword("finance_app");
        postgres.start();
        admin = new JdbcTemplate(dataSource("postgres"));
    }

    @AfterAll
    static void stopContainer() {
        if (postgres != null) {
            postgres.stop();
        }
    }

    private static DriverManagerDataSource dataSource(String db) {
        String url = postgres.getJdbcUrl().replaceFirst("/[^/?]+(\\?|$)", "/" + db + "$1");
        DriverManagerDataSource ds = new DriverManagerDataSource(url, postgres.getUsername(), postgres.getPassword());
        ds.setDriverClassName("org.postgresql.Driver");
        return ds;
    }

    private static Flyway flyway(String db, String target) {
        return Flyway.configure().dataSource(dataSource(db)).locations("classpath:db/migration")
                .target(target).load();
    }

    /** Creates a database migrated to V25 and returns a JdbcTemplate for it. */
    private JdbcTemplate v25Database(String db) {
        admin.execute("CREATE DATABASE " + db);
        flyway(db, "25").migrate();
        return new JdbcTemplate(dataSource(db));
    }

    private static String addUser(JdbcTemplate jdbc, String role) {
        String id = UUID.randomUUID().toString();
        jdbc.update("INSERT INTO users (id, name, email, password_hash, role) VALUES (?,?,?,?,?)",
                id, role + " user", id + "@example.test", "x", role);
        return id;
    }

    private static void migrateToV26(String db) {
        flyway(db, "26").migrate();
    }

    @Test
    void adminGetsCopiesOfCurrentGlobalValuesAndUsersGetNothing() {
        String db = "mig_admin";
        JdbcTemplate jdbc = v25Database(db);
        String adminId = addUser(jdbc, "ADMIN");
        String user1 = addUser(jdbc, "USER");
        String user2 = addUser(jdbc, "USER");
        jdbc.update("UPDATE user_preferences SET theme='dark', default_currency='USD' WHERE id='DEFAULT'");
        jdbc.update("UPDATE notification_preferences SET enabled=FALSE, threshold_value=99999.00, "
                + "frequency='WEEKLY', email_enabled=TRUE, quiet_hours_start='22:00' "
                + "WHERE alert_key='LARGE_TRANSACTION'");

        migrateToV26(db);

        assertThat(jdbc.queryForObject("SELECT theme || '/' || default_currency FROM user_preferences "
                + "WHERE user_id = ?", String.class, adminId)).isEqualTo("dark/USD");
        assertThat(jdbc.queryForObject("SELECT length(id) FROM user_preferences WHERE user_id = ?",
                Integer.class, adminId)).isEqualTo(36);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM notification_preferences WHERE user_id = ?",
                Integer.class, adminId)).isEqualTo(18);
        assertThat(jdbc.queryForObject("SELECT threshold_value FROM notification_preferences "
                + "WHERE user_id = ? AND alert_key = 'LARGE_TRANSACTION'", BigDecimal.class, adminId))
                .isEqualByComparingTo("99999.00");
        assertThat(jdbc.queryForObject("SELECT enabled FROM notification_preferences "
                + "WHERE user_id = ? AND alert_key = 'LARGE_TRANSACTION'", Boolean.class, adminId)).isFalse();
        assertThat(jdbc.queryForObject("SELECT max(length(id)) FROM notification_preferences",
                Integer.class)).isLessThanOrEqualTo(36);

        for (String userId : List.of(user1, user2)) {
            assertThat(jdbc.queryForObject("SELECT count(*) FROM user_preferences WHERE user_id = ?",
                    Integer.class, userId)).isZero();
            assertThat(jdbc.queryForObject("SELECT count(*) FROM notification_preferences WHERE user_id = ?",
                    Integer.class, userId)).isZero();
        }

        // Legacy DEFAULT row and the template catalogue are intact.
        assertThat(jdbc.queryForObject("SELECT theme || '/' || default_currency FROM user_preferences "
                + "WHERE id = 'DEFAULT' AND user_id IS NULL", String.class)).isEqualTo("dark/USD");
        assertThat(jdbc.queryForObject("SELECT count(*) FROM user_preferences WHERE user_id IS NULL",
                Integer.class)).isEqualTo(1);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM notification_preferences WHERE user_id IS NULL",
                Integer.class)).isEqualTo(18);
        // The admin keeps the customised values...
        assertThat(jdbc.queryForObject("SELECT frequency || '/' || email_enabled || '/' || quiet_hours_start "
                + "FROM notification_preferences WHERE user_id = ? AND alert_key = 'LARGE_TRANSACTION'",
                String.class, adminId)).isEqualTo("WEEKLY/true/22:00");

        // ...while the template itself is reset to the V20 seed, so users never inherit admin values.
        assertThat(jdbc.queryForObject("SELECT enabled || '/' || threshold_value || '/' || frequency || '/' "
                + "|| in_app_enabled || '/' || email_enabled || '/' || coalesce(quiet_hours_start, 'null') "
                + "FROM notification_preferences WHERE user_id IS NULL AND alert_key = 'LARGE_TRANSACTION'",
                String.class)).isEqualTo("true/25000.00/IMMEDIATE/true/false/null");
        assertThat(jdbc.queryForObject("SELECT count(*) FROM notification_preferences "
                + "WHERE user_id IS NULL AND alert_key = 'BACKUP_REQUIRED' AND threshold_value = 30.00 "
                + "AND frequency = 'WEEKLY' AND category = 'SYSTEM'", Integer.class)).isEqualTo(1);

        // A row created lazily for a USER from the template carries seed values, not the admin's.
        jdbc.update("INSERT INTO notification_preferences (id, user_id, alert_key, category, label, enabled, "
                + "threshold_value, frequency, in_app_enabled, email_enabled, quiet_hours_start, quiet_hours_end) "
                + "SELECT ?, ?, alert_key, category, label, enabled, threshold_value, frequency, "
                + "in_app_enabled, email_enabled, quiet_hours_start, quiet_hours_end "
                + "FROM notification_preferences WHERE user_id IS NULL AND alert_key = 'LARGE_TRANSACTION'",
                UUID.randomUUID().toString(), user1);
        assertThat(jdbc.queryForObject("SELECT enabled || '/' || threshold_value || '/' || frequency "
                + "|| '/' || email_enabled FROM notification_preferences WHERE user_id = ?", String.class, user1))
                .isEqualTo("true/25000.00/IMMEDIATE/false");
    }

    @Test
    void constraintsRejectDuplicatesAndDeletingAUserCascades() {
        String db = "mig_constraints";
        JdbcTemplate jdbc = v25Database(db);
        String adminId = addUser(jdbc, "ADMIN");
        String userId = addUser(jdbc, "USER");
        migrateToV26(db);

        assertThatThrownBy(() -> jdbc.update("INSERT INTO notification_preferences "
                + "(id, user_id, alert_key, category, label) VALUES (?,?,?,?,?)",
                UUID.randomUUID().toString(), adminId, "LARGE_TRANSACTION", "FINANCIAL", "dup"))
                .isInstanceOf(DataIntegrityViolationException.class);
        assertThatThrownBy(() -> jdbc.update("INSERT INTO notification_preferences "
                + "(id, user_id, alert_key, category, label) VALUES (?,NULL,?,?,?)",
                UUID.randomUUID().toString(), "LARGE_TRANSACTION", "FINANCIAL", "dup template"))
                .isInstanceOf(DataIntegrityViolationException.class);
        assertThatThrownBy(() -> jdbc.update("INSERT INTO user_preferences (id, user_id) VALUES (?,?)",
                UUID.randomUUID().toString(), adminId)).isInstanceOf(DataIntegrityViolationException.class);

        // A normal user can still get one row of each kind.
        jdbc.update("INSERT INTO user_preferences (id, user_id) VALUES (?,?)",
                UUID.randomUUID().toString(), userId);
        jdbc.update("INSERT INTO notification_preferences (id, user_id, alert_key, category, label) "
                + "VALUES (?,?,?,?,?)", UUID.randomUUID().toString(), userId, "LOW_BALANCE", "FINANCIAL", "x");
        jdbc.update("INSERT INTO user_security_events (id, user_id, event_type, outcome) VALUES (?,?,?,?)",
                UUID.randomUUID().toString(), userId, "LOGIN_SUCCESS", "SUCCESS");
        assertThatThrownBy(() -> jdbc.update("INSERT INTO user_security_events "
                + "(id, user_id, event_type, outcome) VALUES (?,?,?,?)",
                UUID.randomUUID().toString(), UUID.randomUUID().toString(), "LOGIN_SUCCESS", "SUCCESS"))
                .isInstanceOf(DataIntegrityViolationException.class);

        jdbc.update("DELETE FROM users WHERE id = ?", adminId);
        jdbc.update("DELETE FROM users WHERE id = ?", userId);

        for (String table : List.of("user_preferences", "notification_preferences", "user_security_events")) {
            assertThat(jdbc.queryForObject("SELECT count(*) FROM " + table + " WHERE user_id IN (?, ?)",
                    Integer.class, adminId, userId)).as(table).isZero();
        }
        assertThat(jdbc.queryForObject("SELECT count(*) FROM notification_preferences WHERE user_id IS NULL",
                Integer.class)).isEqualTo(18);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM user_preferences WHERE id = 'DEFAULT'",
                Integer.class)).isEqualTo(1);
    }

    @Test
    void lightBecomesTheColumnDefaultWithoutRewritingSavedThemes() {
        String db = "mig_theme";
        JdbcTemplate jdbc = v25Database(db);
        String saved = addUser(jdbc, "USER");
        String fresh = addUser(jdbc, "USER");
        flyway(db, "27").migrate();
        jdbc.update("INSERT INTO user_preferences (id, user_id) VALUES ('P-saved', ?)", saved);

        flyway(db, "28").migrate();
        jdbc.update("INSERT INTO user_preferences (id, user_id) VALUES ('P-fresh', ?)", fresh);

        assertThat(jdbc.queryForList("SELECT id || '=' || theme FROM user_preferences ORDER BY id", String.class))
                .containsExactly("DEFAULT=system", "P-fresh=light", "P-saved=system");
    }

    @Test
    void migratesCleanlyWithZeroUsers() {
        String db = "mig_empty";
        JdbcTemplate jdbc = v25Database(db);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM users", Integer.class)).isZero();

        migrateToV26(db);

        assertThat(jdbc.queryForObject("SELECT count(*) FROM user_preferences", Integer.class)).isEqualTo(1);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM notification_preferences", Integer.class))
                .isEqualTo(18);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM user_security_events", Integer.class)).isZero();
    }

    @Test
    void newerAdminsAndMultipleAdminsEachGetTheirOwnIndependentCopy() {
        String db = "mig_two_admins";
        JdbcTemplate jdbc = v25Database(db);
        String first = addUser(jdbc, "ADMIN");
        String second = addUser(jdbc, "ADMIN");
        migrateToV26(db);

        for (String adminId : List.of(first, second)) {
            assertThat(jdbc.queryForObject("SELECT count(*) FROM user_preferences WHERE user_id = ?",
                    Integer.class, adminId)).isEqualTo(1);
            assertThat(jdbc.queryForObject("SELECT count(*) FROM notification_preferences WHERE user_id = ?",
                    Integer.class, adminId)).isEqualTo(18);
        }
        assertThat(jdbc.queryForObject("SELECT count(DISTINCT id) FROM notification_preferences",
                Integer.class)).isEqualTo(18 * 3);
    }
}
