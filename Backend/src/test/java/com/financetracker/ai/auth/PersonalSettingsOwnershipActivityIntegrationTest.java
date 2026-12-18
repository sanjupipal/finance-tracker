package com.financetracker.ai.auth;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;

import com.fasterxml.jackson.databind.JsonNode;
import java.util.HashSet;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;

/** The per-user security activity feed is private to its owner, bounded and free of identifying details. */
@SpringBootTest
@AutoConfigureMockMvc
class PersonalSettingsOwnershipActivityIntegrationTest extends PersonalSettingsOwnershipSupport {

  private int eventCount() {
    return jdbc.queryForObject("SELECT count(*) FROM user_security_events", Integer.class);
  }

  @Test
  void aLoginSuccessAndFailureOfAliceNeverAppearInBobsFeed() throws Exception {
    Actor alice = newActor();
    Actor bob = newActor();
    postJson("/api/v1/auth/login", Map.of("email", alice.email(), "password", "WrongPass9"), null);
    postJson("/api/v1/auth/login", Map.of("email", alice.email().toUpperCase(), "password", "WrongPass9"), null);
    login(alice.email(), PASSWORD);

    JsonNode aliceFeed = fetchData("/api/v1/me/security-activity", alice.session());
    JsonNode bobFeed = fetchData("/api/v1/me/security-activity", bob.session());
    assertThat(eventTypes(aliceFeed)).contains("LOGIN_SUCCESS", "LOGIN_FAILED");
    assertThat(aliceFeed.findValues("eventType").stream().filter(n -> "LOGIN_FAILED".equals(n.asText())).count())
        .isEqualTo(2);
    assertThat(eventTypes(bobFeed)).containsExactly("LOGIN_SUCCESS");
    assertThat(bobFeed).hasSize(1);
    assertThat(eventIds(bobFeed)).doesNotContainAnyElementsOf(eventIds(aliceFeed));
    for (String id : eventIds(bobFeed)) {
      assertThat(jdbc.queryForObject("SELECT user_id FROM user_security_events WHERE id = ?", String.class, id))
          .isEqualTo(bob.id());
    }
    for (String id : eventIds(aliceFeed)) {
      assertThat(jdbc.queryForObject("SELECT user_id FROM user_security_events WHERE id = ?", String.class, id))
          .isEqualTo(alice.id());
    }
    assertThat(text(fetch("/api/v1/me/security-activity", bob.session()))).doesNotContain(alice.id(), alice.email());
  }

  @Test
  void aFailedLoginForAnUnknownEmailCreatesNoEventForAnyone() throws Exception {
    Actor alice = newActor();
    int before = eventCount();
    for (int i = 0; i < 3; i++) {
      assertThat(code(postJson("/api/v1/auth/login",
          Map.of("email", "ghost-" + UUID.randomUUID() + "@example.test", "password", "WrongPass9"), null)))
          .isEqualTo(401);
    }
    assertThat(eventCount()).isEqualTo(before);
    assertThat(eventTypes(fetchData("/api/v1/me/security-activity", alice.session())))
        .doesNotContain("LOGIN_FAILED");
    // A real account is recorded, which proves the previous assertion is meaningful.
    postJson("/api/v1/auth/login", Map.of("email", alice.email(), "password", "WrongPass9"), null);
    assertThat(eventCount()).isEqualTo(before + 1);
  }

  @Test
  void limitIsBoundedTo1Through100AndDefaultsTo50() throws Exception {
    Actor alice = newActor();
    for (int i = 0; i < 120; i++) {
      jdbc.update("INSERT INTO user_security_events (id, user_id, event_type, outcome, created_at)"
          + " VALUES (?, ?, 'LOGIN_FAILED', 'FAILURE', now() - (? * interval '1 second'))",
          UUID.randomUUID().toString(), alice.id(), i + 1);
    }
    for (String bad : new String[] {"0", "101", "-1", "1000", "abc", "1.5"}) {
      assertThat(code(fetch("/api/v1/me/security-activity?limit=" + bad, alice.session())))
          .as("limit=%s", bad).isEqualTo(400);
    }
    assertThat(fetchData("/api/v1/me/security-activity", alice.session())).hasSize(50);
    assertThat(fetchData("/api/v1/me/security-activity?limit=1", alice.session())).hasSize(1);
    assertThat(fetchData("/api/v1/me/security-activity?limit=100", alice.session())).hasSize(100);
    JsonNode newestFirst = fetchData("/api/v1/me/security-activity?limit=100", alice.session());
    String previous = null;
    for (JsonNode e : newestFirst) {
      String at = e.get("createdAt").asText();
      if (previous != null) {
        assertThat(at.compareTo(previous)).as("newest first").isLessThanOrEqualTo(0);
      }
      previous = at;
    }
  }

  @Test
  void eventsExposeOnlyIdTypeOutcomeAndTimestamp() throws Exception {
    Actor alice = newActor();
    JsonNode feed = fetchData("/api/v1/me/security-activity", alice.session());
    assertThat(feed).isNotEmpty();
    for (JsonNode event : feed) {
      Set<String> fields = new HashSet<>();
      event.fieldNames().forEachRemaining(fields::add);
      assertThat(fields).containsExactlyInAnyOrder("id", "eventType", "outcome", "createdAt");
    }
    assertThat(text(mvc.perform(get("/api/v1/me/security-activity").session(alice.session())).andReturn()))
        .doesNotContainIgnoringCase("ipAddress").doesNotContainIgnoringCase("userAgent")
        .doesNotContain(alice.id(), alice.email(), PASSWORD);
  }
}
