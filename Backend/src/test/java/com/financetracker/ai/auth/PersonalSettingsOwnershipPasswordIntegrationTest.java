package com.financetracker.ai.auth;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

import ch.qos.logback.classic.Logger;
import ch.qos.logback.classic.spi.ILoggingEvent;
import ch.qos.logback.core.read.ListAppender;
import com.fasterxml.jackson.databind.JsonNode;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.slf4j.LoggerFactory;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.test.web.servlet.MvcResult;

/** HTTP-level behaviour of POST /api/v1/me/password/change: status codes, throttling and audit trail. */
@SpringBootTest
@AutoConfigureMockMvc
class PersonalSettingsOwnershipPasswordIntegrationTest extends PersonalSettingsOwnershipSupport {

  private MvcResult change(MockHttpSession session, String current, String next, String confirm) throws Exception {
    return call(post("/api/v1/me/password/change"), session,
        Map.of("currentPassword", current, "newPassword", next, "confirmPassword", confirm));
  }

  private String hashOf(Actor actor) {
    return jdbc.queryForObject("SELECT password_hash FROM users WHERE id = ?", String.class, actor.id());
  }

  @Test
  void wrongCurrentPasswordIs400NeverUnauthorizedAndTheSessionStaysValid() throws Exception {
    Actor alice = newActor();
    String hash = hashOf(alice);
    for (int i = 0; i < 3; i++) {
      MvcResult wrong = change(alice.session(), "Wrong12345", NEW_PASSWORD, NEW_PASSWORD);
      assertThat(code(wrong)).isEqualTo(400);
      assertThat(text(wrong)).contains("Current password is incorrect.").doesNotContain("Wrong12345", NEW_PASSWORD);
      assertThat(code(fetch("/api/v1/me/profile", alice.session()))).isEqualTo(200);
      assertThat(code(fetch("/api/v1/auth/me", alice.session()))).isEqualTo(200);
    }
    assertThat(hashOf(alice)).isEqualTo(hash);
    assertThat(code(postJson("/api/v1/auth/login", Map.of("email", alice.email(), "password", PASSWORD), null)))
        .isEqualTo(200);
  }

  @Test
  void invalidNewPasswordsAreRejectedWith400AndNothingChanges() throws Exception {
    Actor alice = newActor();
    String hash = hashOf(alice);
    Map<String, String[]> cases = Map.of(
        "confirmation mismatch", new String[] {NEW_PASSWORD, "Brand9Different"},
        "too short", new String[] {"Ab1", "Ab1"},
        "no digit", new String[] {"OnlyLettersHere", "OnlyLettersHere"},
        "no letter", new String[] {"1234567890", "1234567890"},
        "same as current", new String[] {PASSWORD, PASSWORD},
        "over 128 chars", new String[] {"A1" + "b".repeat(130), "A1" + "b".repeat(130)});
    cases.forEach((label, pair) -> {
      try {
        MvcResult result = change(alice.session(), PASSWORD, pair[0], pair[1]);
        assertThat(code(result)).as(label).isEqualTo(400);
        assertThat(text(result)).as(label).doesNotContain(PASSWORD, NEW_PASSWORD, "Brand9Different");
      } catch (Exception e) {
        throw new AssertionError(label, e);
      }
    });
    assertThat(code(call(post("/api/v1/me/password/change"), alice.session(),
        Map.of("currentPassword", PASSWORD)))).isEqualTo(400);
    assertThat(code(call(post("/api/v1/me/password/change"), alice.session(),
        Map.of("currentPassword", "", "newPassword", NEW_PASSWORD, "confirmPassword", NEW_PASSWORD)))).isEqualTo(400);
    assertThat(hashOf(alice)).isEqualTo(hash);
    assertThat(eventTypes(fetchData("/api/v1/me/security-activity", alice.session())))
        .doesNotContain("PASSWORD_CHANGED");
    // Validation failures after a correct current password are not brute-force attempts.
    assertThat(jdbc.queryForObject("SELECT count(*) FROM login_attempts WHERE throttle_key = ?", Integer.class,
        "pwd-change:" + alice.id())).isZero();
  }

  @Test
  void repeatedWrongAttemptsAreThrottledWith429AndOnlyForThatUser() throws Exception {
    Actor alice = newActor();
    Actor bob = newActor();
    for (int i = 0; i < 5; i++) {
      assertThat(code(change(alice.session(), "Wrong12345", NEW_PASSWORD, NEW_PASSWORD))).isEqualTo(400);
    }
    assertThat(code(change(alice.session(), "Wrong12345", NEW_PASSWORD, NEW_PASSWORD))).isEqualTo(429);
    // Locked out even with the right password, and the hash is untouched.
    String hash = hashOf(alice);
    assertThat(code(change(alice.session(), PASSWORD, NEW_PASSWORD, NEW_PASSWORD))).isEqualTo(429);
    assertThat(hashOf(alice)).isEqualTo(hash);
    // The session is not signed out by throttling, and logging in is a separate counter.
    assertThat(code(fetch("/api/v1/me/profile", alice.session()))).isEqualTo(200);
    assertThat(code(postJson("/api/v1/auth/login", Map.of("email", alice.email(), "password", PASSWORD), null)))
        .isEqualTo(200);

    // Bob is unaffected: a wrong attempt is a plain 400, a right one succeeds.
    assertThat(code(change(bob.session(), "Wrong12345", NEW_PASSWORD, NEW_PASSWORD))).isEqualTo(400);
    assertThat(code(change(bob.session(), PASSWORD, NEW_PASSWORD, NEW_PASSWORD))).isEqualTo(204);
    assertThat(jdbc.queryForObject("SELECT failure_count FROM login_attempts WHERE throttle_key = ?", Integer.class,
        "pwd-change:" + alice.id())).isEqualTo(5);
    assertThat(jdbc.queryForList("SELECT 1 FROM login_attempts WHERE throttle_key = ?", "pwd-change:" + bob.id()))
        .isEmpty();
  }

  @Test
  void successReturns204SwapsCredentialsResetsThrottleAndNeverLogsOrEchoesPasswords() throws Exception {
    Actor alice = newActor();
    String oldHash = hashOf(alice);
    change(alice.session(), "Wrong12345", NEW_PASSWORD, NEW_PASSWORD);
    assertThat(jdbc.queryForObject("SELECT failure_count FROM login_attempts WHERE throttle_key = ?", Integer.class,
        "pwd-change:" + alice.id())).isEqualTo(1);

    Logger root = (Logger) LoggerFactory.getLogger(Logger.ROOT_LOGGER_NAME);
    ListAppender<ILoggingEvent> logs = new ListAppender<>();
    logs.start();
    root.addAppender(logs);
    MvcResult ok;
    try {
      ok = change(alice.session(), PASSWORD, NEW_PASSWORD, NEW_PASSWORD);
    } finally {
      root.detachAppender(logs);
    }
    assertThat(code(ok)).isEqualTo(204);
    assertThat(text(ok)).isEmpty();
    assertThat(ok.getResponse().getHeaderNames()).allSatisfy(h ->
        assertThat(String.join(",", ok.getResponse().getHeaders(h))).doesNotContain(PASSWORD, NEW_PASSWORD));
    assertThat(List.copyOf(logs.list)).allSatisfy(e -> {
      assertThat(e.getFormattedMessage()).doesNotContain(PASSWORD, NEW_PASSWORD, "Wrong12345");
      assertThat(String.valueOf(e.getThrowableProxy())).doesNotContain(PASSWORD, NEW_PASSWORD);
    });

    String newHash = hashOf(alice);
    assertThat(newHash).isNotEqualTo(oldHash).startsWith("$2").doesNotContain(NEW_PASSWORD);
    assertThat(jdbc.queryForList("SELECT 1 FROM login_attempts WHERE throttle_key = ?", "pwd-change:" + alice.id()))
        .isEmpty();
    // The caller stays signed in; old credentials die, new ones work.
    assertThat(code(fetch("/api/v1/me/profile", alice.session()))).isEqualTo(200);
    assertThat(code(postJson("/api/v1/auth/login", Map.of("email", alice.email(), "password", PASSWORD), null)))
        .isEqualTo(401);
    MockHttpSession fresh = login(alice.email(), NEW_PASSWORD);
    assertThat(code(fetch("/api/v1/me/profile", fresh))).isEqualTo(200);
  }

  @Test
  void passwordEventsLandOnlyInTheActorsOwnActivityFeed() throws Exception {
    Actor alice = newActor();
    Actor bob = newActor();
    change(alice.session(), "Wrong12345", NEW_PASSWORD, NEW_PASSWORD);
    JsonNode afterFailure = fetchData("/api/v1/me/security-activity", alice.session());
    assertThat(eventTypes(afterFailure)).contains("PASSWORD_CHANGE_FAILED").doesNotContain("PASSWORD_CHANGED");
    assertThat(afterFailure.get(0).get("eventType").asText()).isEqualTo("PASSWORD_CHANGE_FAILED");
    assertThat(afterFailure.get(0).get("outcome").asText()).isEqualTo("FAILURE");

    assertThat(code(change(alice.session(), PASSWORD, NEW_PASSWORD, NEW_PASSWORD))).isEqualTo(204);
    JsonNode afterSuccess = fetchData("/api/v1/me/security-activity", alice.session());
    assertThat(afterSuccess.get(0).get("eventType").asText()).isEqualTo("PASSWORD_CHANGED");
    assertThat(afterSuccess.get(0).get("outcome").asText()).isEqualTo("SUCCESS");
    assertThat(eventTypes(afterSuccess)).contains("PASSWORD_CHANGE_FAILED", "PASSWORD_CHANGED");

    JsonNode bobFeed = fetchData("/api/v1/me/security-activity", bob.session());
    assertThat(eventTypes(bobFeed)).doesNotContain("PASSWORD_CHANGED", "PASSWORD_CHANGE_FAILED");
    assertThat(eventIds(bobFeed)).doesNotContainAnyElementsOf(eventIds(afterSuccess));
    assertThat(jdbc.queryForObject("SELECT count(*) FROM user_security_events WHERE user_id = ? AND event_type"
        + " IN ('PASSWORD_CHANGED','PASSWORD_CHANGE_FAILED')", Integer.class, bob.id())).isZero();
    assertThat(text(mvc.perform(get("/api/v1/me/security-activity").session(alice.session())).andReturn()))
        .doesNotContain(PASSWORD, NEW_PASSWORD, "$2a$", bob.id(), bob.email());
  }
}
