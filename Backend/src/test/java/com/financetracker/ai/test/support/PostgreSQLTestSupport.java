package com.financetracker.ai.test.support;

import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.datasource.init.ResourceDatabasePopulator;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.testcontainers.containers.PostgreSQLContainer;

public abstract class PostgreSQLTestSupport {

    private static final PostgreSQLContainer<?> POSTGRES =
            new PostgreSQLContainer<>("postgres:16-alpine")
                    .withDatabaseName("finance_tracker_test")
                    .withUsername("finance_app")
                    .withPassword("finance_app");

    static {
        POSTGRES.start();
        // Migrate the shared container up front so plain JDBC tests see the schema regardless of order.
        org.flywaydb.core.Flyway.configure()
                .dataSource(POSTGRES.getJdbcUrl(), POSTGRES.getUsername(), POSTGRES.getPassword())
                .locations("classpath:db/migration")
                .load()
                .migrate();
        restoreSampleFixtures();
    }

    /** V27 deletes the unused V2 sample rows; many tests use them as fixtures. */
    private static void restoreSampleFixtures() {
        new ResourceDatabasePopulator(new ClassPathResource("fixtures/sample_household.sql"))
                .execute(new DriverManagerDataSource(
                        POSTGRES.getJdbcUrl(), POSTGRES.getUsername(), POSTGRES.getPassword()));
    }

    @DynamicPropertySource
    static void postgresProperties(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", POSTGRES::getJdbcUrl);
        registry.add("spring.datasource.username", POSTGRES::getUsername);
        registry.add("spring.datasource.password", POSTGRES::getPassword);
        registry.add("spring.datasource.driver-class-name", () -> "org.postgresql.Driver");
        // The default bootstrap admin would claim the shared fixtures before the fixture user can.
        registry.add("app.bootstrap-admin.email", () -> "");
        // MockMvc supplies its own MockHttpSession; the JDBC session store is covered by the browser E2E suite.
        registry.add("spring.autoconfigure.exclude",
                () -> "org.springframework.boot.autoconfigure.session.SessionAutoConfiguration");
    }

    public static JdbcTemplate jdbcTemplate() {
        DriverManagerDataSource dataSource = new DriverManagerDataSource(
                POSTGRES.getJdbcUrl(), POSTGRES.getUsername(), POSTGRES.getPassword());
        dataSource.setDriverClassName("org.postgresql.Driver");
        return new JdbcTemplate(dataSource);
    }
}
