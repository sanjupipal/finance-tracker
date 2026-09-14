package com.financetracker.ai.service;

import static org.assertj.core.api.Assertions.assertThat;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.financetracker.ai.repository.ReferenceRepository;
import java.util.Map;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.jdbc.AutoConfigureTestDatabase;
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.TestPropertySource;

@DataJpaTest
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
@TestPropertySource(properties = {
        "spring.datasource.url=jdbc:sqlite::memory:?cache=shared",
        "spring.datasource.driver-class-name=org.sqlite.JDBC"
})
class ExportServiceTest {

    @Autowired private JdbcTemplate jdbc;
    private ExportService service;

    @BeforeEach
    void setUp() {
        service = new ExportService(jdbc, new ObjectMapper(), new ReferenceRepository(jdbc));
    }

    private String row(String id, String amount, String type, String status,
            String category, String person, String account) {
        return """
            {"id":"%s","tx_date":"2026-09-13 10:00:00","amount":%s,"currency":"INR",\
            "type":"%s","merchant":"M","category_id":%s,"person_id":%s,"account_id":%s,\
            "source":"MANUAL","confidence":1.0,"status":"%s","notes":null}"""
            .formatted(id, amount, type, q(category), q(person), q(account), status);
    }

    private static String q(String v) {
        return v == null ? "null" : "\"" + v + "\"";
    }

    @Test
    void importsValidRowAndSkipsInvalidOnes() throws Exception {
        String json = "{\"transactions\":[" + String.join(",",
            row("T-IMP-1", "100.00", "EXPENSE", "CONFIRMED", "W02", "P01", "A01"),
            row("T-IMP-2", "-5", "EXPENSE", "CONFIRMED", null, null, null),
            row("T-IMP-3", "50", "BOGUS", "CONFIRMED", null, null, null),
            row("T-IMP-4", "50", "EXPENSE", "CONFIRMED", "NOPE", null, null)) + "]}";

        var result = service.importAll(json);

        assertThat(result.imported()).isEqualTo(1);
        assertThat(result.skipped()).isEqualTo(3);
    }

    @Test
    void reimportIsIdempotent() throws Exception {
        String json = "{\"transactions\":[" + row("T-IMP-5", "75.00", "INCOME", "CONFIRMED", "INC01", "P01", null) + "]}";

        assertThat(service.importAll(json).imported()).isEqualTo(1);
        var second = service.importAll(json);
        assertThat(second.imported()).isZero();
        assertThat(second.skipped()).isEqualTo(1);
    }

    @Test
    void isValidRowChecksReferences() {
        assertThat(service.isValidRow(Map.of("id", "x", "tx_date", "2026-09-13 10:00:00",
            "amount", 10, "type", "EXPENSE"))).isTrue();
        assertThat(service.isValidRow(Map.of("id", "x", "tx_date", "2026-09-13 10:00:00",
            "amount", 10, "type", "EXPENSE", "person_id", "GHOST"))).isFalse();
    }
}
