package com.financetracker.ai.repository;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import java.util.UUID;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.testcontainers.containers.PostgreSQLContainer;

/**
 * Proves V27 removes only untouched, unreferenced, unowned V2 seed rows. Each test gets its own
 * database so the V26 starting state is exact.
 */
class SeedCleanupMigrationTest {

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

    private static void migrate(String db, String target) {
        Flyway.configure().dataSource(dataSource(db)).locations("classpath:db/migration")
                .target(target).load().migrate();
    }

    private static JdbcTemplate v26Database(String db) {
        admin.execute("CREATE DATABASE " + db);
        migrate(db, "26");
        return new JdbcTemplate(dataSource(db));
    }

    private static List<String> seedRows(JdbcTemplate jdbc) {
        return jdbc.queryForList("SELECT id FROM persons WHERE id IN ('P01','P02') "
                + "UNION ALL SELECT id FROM accounts WHERE id IN ('A01','A02','A03') "
                + "UNION ALL SELECT id FROM goals WHERE id = 'G01' ORDER BY id", String.class);
    }

    private static void addTransaction(JdbcTemplate jdbc, String personId, String accountId) {
        jdbc.update("INSERT INTO transactions (id, tx_date, amount, type, person_id, account_id, source, status) "
                + "VALUES (?, CURRENT_TIMESTAMP, 10, 'EXPENSE', ?, ?, 'MANUAL', 'CONFIRMED')",
                UUID.randomUUID().toString(), personId, accountId);
    }

    @Test
    void untouchedSeedRowsAreRemovedAndCatalogueDataStays() {
        JdbcTemplate jdbc = v26Database("seed_unused");

        migrate("seed_unused", "27");

        assertThat(seedRows(jdbc)).isEmpty();
        assertThat(jdbc.queryForObject("SELECT count(*) FROM categories", Integer.class)).isEqualTo(13);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM merchant_rules", Integer.class)).isEqualTo(4);
    }

    @Test
    void referencedSeedRowsAreKept() {
        JdbcTemplate jdbc = v26Database("seed_used");
        addTransaction(jdbc, "P01", "A01");
        jdbc.update("INSERT INTO bills (id, name, amount, next_due_date, account_id) "
                + "VALUES ('B1', 'Rent', 10, CURRENT_DATE, 'A02')");
        jdbc.update("INSERT INTO credit_cards (id, card_name, bank_name, holder_name, card_network, last4, "
                + "default_payment_account_id, created_at) "
                + "VALUES ('C1', 'Card', 'Bank', 'Someone', 'VISA', '1111', 'A03', CURRENT_TIMESTAMP)");

        migrate("seed_used", "27");

        assertThat(seedRows(jdbc)).containsExactly("A01", "A02", "A03", "P01", "P02");
    }

    @Test
    void membersReferencedWithoutAccountsAreKeptWhileUnusedRowsGo() {
        JdbcTemplate jdbc = v26Database("seed_partial");
        addTransaction(jdbc, "P01", null);
        jdbc.update("INSERT INTO credit_cards (id, card_name, bank_name, holder_name, card_network, last4, "
                + "created_at) VALUES ('C1', 'Card', 'Bank', 'person 2', 'VISA', '1111', CURRENT_TIMESTAMP)");

        migrate("seed_partial", "27");

        assertThat(seedRows(jdbc)).containsExactly("P01", "P02");
    }

    @Test
    void editedSeedRowsAreKept() {
        JdbcTemplate jdbc = v26Database("seed_edited");
        jdbc.update("UPDATE accounts SET current_balance = 0 WHERE id = 'A01'");
        jdbc.update("UPDATE accounts SET updated_at = updated_at + INTERVAL '1 hour' WHERE id = 'A02'");
        jdbc.update("UPDATE accounts SET person_id = NULL WHERE id = 'A03'");
        jdbc.update("UPDATE persons SET monthly_income = 180001 WHERE id = 'P01'");
        jdbc.update("UPDATE persons SET notes = 'mine' WHERE id = 'P02'");
        jdbc.update("UPDATE goals SET current_amount = 460000 WHERE id = 'G01'");

        migrate("seed_edited", "27");

        assertThat(seedRows(jdbc)).containsExactly("A01", "A02", "A03", "G01", "P01", "P02");
    }

    @Test
    void seedRowsAssignedToAUserAreKept() {
        JdbcTemplate jdbc = v26Database("seed_owned");
        jdbc.update("INSERT INTO users (id, name, email, password_hash, role) VALUES ('U1','n','a@b.test','x','ADMIN')");
        for (String table : List.of("persons", "accounts", "goals")) {
            jdbc.update("UPDATE " + table + " SET owner_user_id = 'U1'");
        }

        migrate("seed_owned", "27");

        assertThat(seedRows(jdbc)).containsExactly("A01", "A02", "A03", "G01", "P01", "P02");
    }
}
