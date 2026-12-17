package com.financetracker.ai.service;

import static org.assertj.core.api.Assertions.assertThat;

import com.financetracker.ai.test.support.PostgreSQLTestSupport;
import java.util.UUID;
import org.junit.jupiter.api.Test;

/** The throttle state lives in PostgreSQL, so separate service instances (application nodes) share it. */
class LoginAttemptServiceTest extends PostgreSQLTestSupport {

  @Test
  void failuresRecordedOnOneInstanceBlockAnotherInstance() {
    LoginAttemptService nodeA = new LoginAttemptService(jdbcTemplate());
    LoginAttemptService nodeB = new LoginAttemptService(jdbcTemplate());
    String key = "throttle-" + UUID.randomUUID() + "@example.test";

    for (int i = 0; i < LoginAttemptService.MAX_FAILURES - 1; i++) {
      nodeA.recordFailure(key);
    }
    assertThat(nodeB.isBlocked(key)).isFalse();

    nodeB.recordFailure(key);
    assertThat(nodeA.isBlocked(key)).isTrue();
  }

  @Test
  void successfulLoginResetsTheCounterForEveryNode() {
    LoginAttemptService nodeA = new LoginAttemptService(jdbcTemplate());
    LoginAttemptService nodeB = new LoginAttemptService(jdbcTemplate());
    String key = "throttle-" + UUID.randomUUID() + "@example.test";

    for (int i = 0; i < LoginAttemptService.MAX_FAILURES; i++) {
      nodeA.recordFailure(key);
    }
    assertThat(nodeB.isBlocked(key)).isTrue();

    nodeB.reset(key);
    assertThat(nodeA.isBlocked(key)).isFalse();
  }
}
