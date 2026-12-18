package com.financetracker.ai.service;

import java.time.Duration;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.ResultSetExtractor;
import org.springframework.stereotype.Service;

/**
 * Brute-force throttle keyed by normalized email, stored in PostgreSQL so every application
 * instance shares the same counters. Locks a key after MAX_FAILURES within WINDOW; counters
 * reset on success or when the window expires. Time comes from the database clock so instance
 * clock skew cannot extend or shorten a lockout.
 *
 * <p>The key deliberately excludes the client address: behind nginx every request arrives from
 * the proxy's address, so an address-based key would lock out all users at once.
 */
@Service
public class LoginAttemptService {

  static final int MAX_FAILURES = 5;
  static final Duration WINDOW = Duration.ofMinutes(15);

  private final JdbcTemplate jdbc;

  public LoginAttemptService(JdbcTemplate jdbc) {
    this.jdbc = jdbc;
  }

  public boolean isBlocked(String key) {
    Integer failures = jdbc.query(
        "SELECT failure_count FROM login_attempts WHERE throttle_key = ?"
            + " AND window_start > now() - (? * interval '1 second')",
        rs -> rs.next() ? rs.getInt(1) : null,
        key, WINDOW.toSeconds());
    return failures != null && failures >= MAX_FAILURES;
  }

  /**
   * Atomically counts one attempt against {@code key} and reports whether it is still within the allowed
   * budget. The increment happens before any slow credential check, so parallel requests cannot all pass
   * a stale "not blocked" read. Callers {@link #reset} the key when the credential turns out to be right.
   */
  public boolean registerAttempt(String key) {
    // The WHERE clause makes the upsert a no-op (no row returned) once the budget is spent, so blocked
    // requests neither extend the lockout nor inflate the counter. The row lock serialises racers.
    Boolean allowed = jdbc.query(
        "INSERT INTO login_attempts (throttle_key, failure_count, window_start) VALUES (?, 1, now())"
            + " ON CONFLICT (throttle_key) DO UPDATE SET"
            + " failure_count = CASE WHEN login_attempts.window_start > now() - (? * interval '1 second')"
            + "   THEN login_attempts.failure_count + 1 ELSE 1 END,"
            + " window_start = CASE WHEN login_attempts.window_start > now() - (? * interval '1 second')"
            + "   THEN login_attempts.window_start ELSE now() END"
            + " WHERE login_attempts.failure_count < ?"
            + "   OR login_attempts.window_start <= now() - (? * interval '1 second')"
            + " RETURNING failure_count",
        (ResultSetExtractor<Boolean>) rs -> rs.next(),
        key, WINDOW.toSeconds(), WINDOW.toSeconds(), MAX_FAILURES, WINDOW.toSeconds());
    return Boolean.TRUE.equals(allowed);
  }

  public void recordFailure(String key) {
    jdbc.update(
        "INSERT INTO login_attempts (throttle_key, failure_count, window_start) VALUES (?, 1, now())"
            + " ON CONFLICT (throttle_key) DO UPDATE SET"
            + " failure_count = CASE WHEN login_attempts.window_start > now() - (? * interval '1 second')"
            + "   THEN login_attempts.failure_count + 1 ELSE 1 END,"
            + " window_start = CASE WHEN login_attempts.window_start > now() - (? * interval '1 second')"
            + "   THEN login_attempts.window_start ELSE now() END",
        key, WINDOW.toSeconds(), WINDOW.toSeconds());
    // Opportunistic cleanup keeps the table bounded; expired rows are never read as blocked.
    jdbc.update("DELETE FROM login_attempts WHERE window_start < now() - interval '1 day'");
  }

  public void reset(String key) {
    jdbc.update("DELETE FROM login_attempts WHERE throttle_key = ?", key);
  }
}
