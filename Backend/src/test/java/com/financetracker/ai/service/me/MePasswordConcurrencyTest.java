package com.financetracker.ai.service.me;

import static org.assertj.core.api.Assertions.assertThat;

import com.financetracker.ai.dto.me.ChangePasswordRequest;
import com.financetracker.ai.exception.ApiException;
import com.financetracker.ai.repository.jpa.UserRepository;
import com.financetracker.ai.repository.jpa.UserSecurityEventRepository;
import com.financetracker.ai.service.LoginAttemptService;
import com.financetracker.ai.test.support.PostgreSQLTestSupport;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;

/** Real-database regressions for the password-change write path, throttle and security-event retention. */
@SpringBootTest(properties = {
    "app.ai.provider=none",
    "app.token-encryption.key=unit-test-token-key-material-32chars!",
    "app.document-password.key=unit-test-doc-key-material-32chars!!!"
})
class MePasswordConcurrencyTest extends PostgreSQLTestSupport {

  private static final String CURRENT = "Current123";

  @Autowired private UserRepository users;
  @Autowired private LoginAttemptService attempts;
  @Autowired private MeSessionService sessions;
  @Autowired private UserSecurityEventService events;
  @Autowired private UserSecurityEventRepository eventRepository;
  @Autowired private JdbcTemplate jdbc;

  private final BCryptPasswordEncoder bcrypt = new BCryptPasswordEncoder(4);

  private String newUser() {
    String id = UUID.randomUUID().toString();
    jdbc.update("INSERT INTO users (id, name, email, password_hash, role) VALUES (?, ?, ?, ?, 'ADMIN')",
        id, "Before", id + "@example.test", bcrypt.encode(CURRENT));
    return id;
  }

  private static ChangePasswordRequest wrong() {
    return new ChangePasswordRequest("Wrong12345", "Brand9New", "Brand9New");
  }

  /** Encoder that lets a test run a concurrent write while the service is busy hashing. */
  private PasswordEncoder encoderWithHook(Runnable duringEncode) {
    return new PasswordEncoder() {
      @Override public String encode(CharSequence raw) {
        duringEncode.run();
        return bcrypt.encode(raw);
      }
      @Override public boolean matches(CharSequence raw, String encoded) {
        return bcrypt.matches(raw, encoded);
      }
    };
  }

  @Test
  void concurrentRoleAndNameChangesSurviveThePasswordWrite() {
    String id = newUser();
    PasswordEncoder encoder = encoderWithHook(() -> jdbc.update(
        "UPDATE users SET role = 'USER', name = 'Renamed Elsewhere' WHERE id = ?", id));
    MePasswordService service = new MePasswordService(users, encoder, attempts, sessions, events);

    service.change(id, "no-session", new ChangePasswordRequest(CURRENT, "Brand9New", "Brand9New"));

    assertThat(jdbc.queryForObject("SELECT role FROM users WHERE id = ?", String.class, id)).isEqualTo("USER");
    assertThat(jdbc.queryForObject("SELECT name FROM users WHERE id = ?", String.class, id))
        .isEqualTo("Renamed Elsewhere");
    String stored = jdbc.queryForObject("SELECT password_hash FROM users WHERE id = ?", String.class, id);
    assertThat(bcrypt.matches("Brand9New", stored)).isTrue();
  }

  @Test
  void parallelWrongAttemptsYieldAtMostFiveBadRequestsThenTooManyRequests() throws Exception {
    String id = newUser();
    MePasswordService service = new MePasswordService(users, bcrypt, attempts, sessions, events);
    int threads = 12;
    CountDownLatch start = new CountDownLatch(1);
    ExecutorService pool = Executors.newFixedThreadPool(threads);
    List<Integer> statuses = new ArrayList<>();
    try {
      List<Callable<Integer>> calls = new ArrayList<>();
      for (int i = 0; i < threads; i++) {
        calls.add(() -> {
          start.await();
          AtomicReference<Integer> status = new AtomicReference<>(204);
          try {
            service.change(id, "s", wrong());
          } catch (ApiException e) {
            status.set(e.getHttpStatus().value());
          }
          return status.get();
        });
      }
      List<Future<Integer>> futures = new ArrayList<>();
      for (Callable<Integer> c : calls) {
        futures.add(pool.submit(c));
      }
      start.countDown();
      for (Future<Integer> f : futures) {
        statuses.add(f.get());
      }
    } finally {
      pool.shutdownNow();
    }
    assertThat(statuses).filteredOn(s -> s == HttpStatus.BAD_REQUEST.value()).hasSize(5);
    assertThat(statuses).filteredOn(s -> s == HttpStatus.TOO_MANY_REQUESTS.value()).hasSize(threads - 5);
  }

  @Test
  void throttleIsPerUserAndAWrongThenCorrectAttemptResetsTheBudget() {
    String blocked = newUser();
    String other = newUser();
    MePasswordService service = new MePasswordService(users, bcrypt, attempts, sessions, events);
    for (int i = 0; i < 5; i++) {
      try {
        service.change(blocked, "s", wrong());
      } catch (ApiException expected) {
        assertThat(expected.getHttpStatus()).isEqualTo(HttpStatus.BAD_REQUEST);
      }
    }
    try {
      service.change(blocked, "s", wrong());
    } catch (ApiException e) {
      assertThat(e.getHttpStatus()).isEqualTo(HttpStatus.TOO_MANY_REQUESTS);
    }
    // A different user is unaffected, and a correct current password clears that user's counter.
    service.change(other, "s", new ChangePasswordRequest(CURRENT, "Brand9New", "Brand9New"));
    assertThat(attempts.registerAttempt("pwd-change:" + other)).isTrue();
  }

  @Test
  void eventsOlderThanRetentionAreTrimmedForThatUserOnly() {
    String a = newUser();
    String b = newUser();
    LocalDateTime old = LocalDateTime.now().minusDays(UserSecurityEventService.RETENTION_DAYS + 1);
    LocalDateTime recent = LocalDateTime.now().minusDays(UserSecurityEventService.RETENTION_DAYS - 1);
    for (String user : List.of(a, b)) {
      jdbc.update("INSERT INTO user_security_events (id, user_id, event_type, outcome, created_at)"
          + " VALUES (?, ?, 'LOGIN_SUCCESS', 'SUCCESS', ?)", UUID.randomUUID().toString(), user, old);
    }
    jdbc.update("INSERT INTO user_security_events (id, user_id, event_type, outcome, created_at)"
        + " VALUES (?, ?, 'LOGIN_SUCCESS', 'SUCCESS', ?)", UUID.randomUUID().toString(), a, recent);

    events.record(a, UserSecurityEventService.LOGOUT, UserSecurityEventService.SUCCESS);

    assertThat(eventRepository.findByUserIdOrderByCreatedAtDesc(a,
        org.springframework.data.domain.PageRequest.of(0, 50))).hasSize(2)
        .allSatisfy(e -> assertThat(e.getCreatedAt()).isAfter(old.plusDays(1)));
    assertThat(jdbc.queryForObject("SELECT count(*) FROM user_security_events WHERE user_id = ?",
        Integer.class, b)).isEqualTo(1);
  }
}
