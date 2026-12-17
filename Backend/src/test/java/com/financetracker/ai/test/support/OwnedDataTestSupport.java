package com.financetracker.ai.test.support;

import com.financetracker.ai.config.AuthPrincipal;
import com.financetracker.ai.service.BootstrapAdminService;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContext;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors;
import org.springframework.test.web.servlet.request.RequestPostProcessor;

/**
 * Runs each test as a fixed USER account that owns all rows created during the test,
 * including seed rows, which are claimed the same way BootstrapAdminService claims legacy rows.
 * Ownership-specific tests create their own users.
 */
public abstract class OwnedDataTestSupport extends PostgreSQLTestSupport {

  public static final String TEST_USER_EMAIL = "fixture-owner@example.test";

  private static JdbcTemplate fixtureJdbc;
  private static volatile String fixtureUserId;

  /** Identifier of the fixture account that owns all seed and test-created rows. */
  protected String testUserId;

  @BeforeEach
  void authenticateFixtureUser() {
    if (fixtureJdbc == null) {
      fixtureJdbc = jdbcTemplate();
    }
    String id = fixtureJdbc.query("SELECT id FROM users WHERE email = ?",
        rs -> rs.next() ? rs.getString(1) : null, TEST_USER_EMAIL);
    if (id == null) {
      id = UUID.randomUUID().toString();
      fixtureJdbc.update("INSERT INTO users (id, name, email, password_hash, role) VALUES (?, ?, ?, ?, ?)",
          id, "Fixture Owner", TEST_USER_EMAIL, "not-a-real-hash", "ADMIN");
    }
    testUserId = id;
    fixtureUserId = id;
    for (String table : BootstrapAdminService.OWNED_TABLES) {
      fixtureJdbc.update("UPDATE " + table + " SET owner_user_id = ? WHERE owner_user_id IS NULL", id);
    }
    runAs(id, "ADMIN");
  }

  @AfterEach
  void clearAuthentication() {
    SecurityContextHolder.clearContext();
  }

  /**
   * Fixture principal for MockMvc requests. The fixture account is an ADMIN so that tests of
   * admin-only features and owner-scoped features both run against the same seed data.
   */
  public static RequestPostProcessor asFixtureUser() {
    return SecurityMockMvcRequestPostProcessors.authentication(new UsernamePasswordAuthenticationToken(
        new AuthPrincipal(fixtureUserId, TEST_USER_EMAIL, "ADMIN"), null,
        List.of(new SimpleGrantedAuthority("ROLE_ADMIN"))));
  }

  /** Assigns rows inserted by raw SQL during a test to the fixture account. */
  protected void claimUnownedRows() {
    for (String table : BootstrapAdminService.OWNED_TABLES) {
      fixtureJdbc.update("UPDATE " + table + " SET owner_user_id = ? WHERE owner_user_id IS NULL", testUserId);
    }
  }

  /** Installs an authenticated principal in the security context for direct service calls. */
  public static void runAs(String userId, String role) {
    SecurityContext context = SecurityContextHolder.createEmptyContext();
    context.setAuthentication(new UsernamePasswordAuthenticationToken(
        new AuthPrincipal(userId, userId + "@example.test", role), null,
        List.of(new SimpleGrantedAuthority("ROLE_" + role))));
    SecurityContextHolder.setContext(context);
  }
}
