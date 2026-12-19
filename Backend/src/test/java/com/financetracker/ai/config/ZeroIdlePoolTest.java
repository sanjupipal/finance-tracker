package com.financetracker.ai.config;

import static org.assertj.core.api.Assertions.assertThat;

import com.financetracker.ai.test.support.PostgreSQLTestSupport;
import com.zaxxer.hikari.HikariDataSource;
import com.zaxxer.hikari.HikariPoolMXBean;
import java.sql.Connection;
import java.sql.Statement;
import java.util.concurrent.TimeUnit;
import javax.sql.DataSource;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.context.SpringBootTest;

/**
 * Verifies the zero-idle pool contract against the real Spring-configured Hikari pool.
 * Uses the shared Testcontainers PostgreSQL. Never touches a production database.
 */
@SpringBootTest(properties = {
        "DB_POOL_IDLE_TIMEOUT_MS=10000",
        "spring.datasource.hikari.idle-timeout=10000"
})
class ZeroIdlePoolTest extends PostgreSQLTestSupport {

    @Autowired
    DataSource dataSource;

    @Value("${spring.datasource.hikari.minimum-idle}")
    int minimumIdle;

    @Value("${spring.datasource.hikari.maximum-pool-size}")
    int maximumPoolSize;

    @Test
    void defaultsAreZeroIdleAndSmallPool() {
        assertThat(minimumIdle).isZero();
        assertThat(maximumPoolSize).isEqualTo(3);
    }

    @Test
    void idleConnectionsAreReleasedAndPoolReturnsToZero() throws Exception {
        HikariDataSource hikari = (HikariDataSource) dataSource;
        HikariPoolMXBean pool = hikari.getHikariPoolMXBean();

        try (Connection c = dataSource.getConnection(); Statement st = c.createStatement()) {
            st.execute("SELECT 1");
        }
        // Hikari rejects idle-timeout below 10 s (it silently reverts to 600 s), so the test uses 10 s.
        // Hikari evicts idle connections on its housekeeping thread, so allow a generous window.
        long deadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(60);
        while (pool.getTotalConnections() > 0 && System.nanoTime() < deadline) {
            Thread.sleep(250);
        }
        assertThat(pool.getTotalConnections()).as("total connections after idle timeout").isZero();
        assertThat(pool.getIdleConnections()).isZero();
    }

    @Test
    void connectionsAreCreatedOnDemandAndReused() throws Exception {
        HikariDataSource hikari = (HikariDataSource) dataSource;
        HikariPoolMXBean pool = hikari.getHikariPoolMXBean();
        for (int i = 0; i < 5; i++) {
            try (Connection c = dataSource.getConnection(); Statement st = c.createStatement()) {
                st.execute("SELECT 1");
            }
        }
        // Sequential use reuses a single connection rather than opening five.
        assertThat(pool.getTotalConnections()).isLessThanOrEqualTo(1);
    }
}
