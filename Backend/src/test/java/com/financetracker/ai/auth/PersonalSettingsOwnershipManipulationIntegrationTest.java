package com.financetracker.ai.auth;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;

import com.fasterxml.jackson.databind.JsonNode;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;

/** Client-supplied identity (body fields, query params, path ids) can never redirect a call to another account. */
@SpringBootTest
@AutoConfigureMockMvc
class PersonalSettingsOwnershipManipulationIntegrationTest extends PersonalSettingsOwnershipSupport {

  private static Map<String, Object> withForgedIdentity(Map<String, Object> real, Actor victim) {
    Map<String, Object> body = new LinkedHashMap<>(real);
    body.put("userId", victim.id());
    body.put("user_id", victim.id());
    body.put("id", victim.id());
    body.put("ownerUserId", victim.id());
    body.put("role", "ADMIN");
    body.put("email", "evil-" + UUID.randomUUID() + "@example.test");
    body.put("passwordHash", "$2a$12$forged");
    body.put("password_hash", "$2a$12$forged");
    return body;
  }

  private Map<String, Object> userRow(String id) {
    return jdbc.queryForMap("SELECT name, email, role, password_hash FROM users WHERE id = ?", id);
  }

  @Test
  void forgedIdentityFieldsInBodiesHaveNoEffectOnAnyAccount() throws Exception {
    Actor alice = newActor();
    Actor bob = newActor();
    saveDistinctiveData(alice, "Alice-" + UUID.randomUUID());
    Map<String, Object> aliceRow = userRow(alice.id());
    Map<String, Object> bobRow = userRow(bob.id());
    JsonNode alicePrefs = settledPreferences(alice);
    JsonNode aliceAlerts = fetchData("/api/v1/me/notification-preferences", alice.session());
    int aliceAlertRows = jdbc.queryForObject(
        "SELECT count(*) FROM notification_preferences WHERE user_id = ?", Integer.class, alice.id());

    assertThat(code(patchMe("profile", bob.session(), withForgedIdentity(Map.of("name", "Bob Only"), alice))))
        .isEqualTo(200);
    assertThat(code(patchMe("preferences", bob.session(), withForgedIdentity(Map.of("theme", "light"), alice))))
        .isEqualTo(200);
    assertThat(code(patchMe("notification-preferences/LARGE_TRANSACTION", bob.session(),
        withForgedIdentity(Map.of("enabled", false), alice)))).isEqualTo(200);

    // Bob's own data changed, but only the allowed fields.
    Map<String, Object> bobAfter = userRow(bob.id());
    assertThat(bobAfter.get("name")).isEqualTo("Bob Only");
    assertThat(bobAfter.get("role")).isEqualTo("USER");
    assertThat(bobAfter.get("email")).isEqualTo(bobRow.get("email"));
    assertThat(bobAfter.get("password_hash")).isEqualTo(bobRow.get("password_hash"));
    assertThat(fetchData("/api/v1/me/preferences", bob.session()).get("theme").asText()).isEqualTo("light");
    assertThat(fetchData("/api/v1/me/profile", bob.session()).get("id").asText()).isEqualTo(bob.id());
    assertThat(jdbc.queryForObject("SELECT count(*) FROM users WHERE role = 'ADMIN' AND id = ?", Integer.class,
        bob.id())).isZero();

    // Alice's rows and responses are bit-for-bit what they were.
    assertThat(userRow(alice.id())).isEqualTo(aliceRow);
    assertThat(fetchData("/api/v1/me/preferences", alice.session())).isEqualTo(alicePrefs);
    assertThat(fetchData("/api/v1/me/notification-preferences", alice.session())).isEqualTo(aliceAlerts);
    assertThat(jdbc.queryForObject("SELECT count(*) FROM notification_preferences WHERE user_id = ?",
        Integer.class, alice.id())).isEqualTo(aliceAlertRows);
    assertThat(jdbc.queryForObject("SELECT count(*) FROM user_preferences WHERE user_id = ?", Integer.class,
        alice.id())).isEqualTo(1);
    assertThat(jdbc.queryForObject("SELECT count(*) FROM user_preferences WHERE user_id = ?", Integer.class,
        bob.id())).isEqualTo(1);
  }

  @Test
  void forgedIdentityFieldsCannotPromoteAUserOrAdminToAnotherRole() throws Exception {
    Actor user = newActor();
    Actor admin = newAdmin();
    patchMe("profile", user.session(), withForgedIdentity(Map.of("name", "Climber"), admin));
    patchMe("preferences", user.session(), withForgedIdentity(Map.of("theme", "dark"), admin));
    assertThat(userRow(user.id()).get("role")).isEqualTo("USER");
    assertThat(userRow(admin.id()).get("role")).isEqualTo("ADMIN");
    assertThat(code(fetch("/api/v1/settings-center/overview", user.session()))).isEqualTo(403);
    assertThat(code(fetch("/api/v1/admin/users", user.session()))).isEqualTo(403);
    patchMe("profile", admin.session(), withForgedIdentity(Map.of("name", "Admin Renamed"), user));
    assertThat(userRow(admin.id()).get("role")).isEqualTo("ADMIN");
    assertThat(userRow(user.id()).get("name")).isEqualTo("Climber");
  }

  @Test
  void queryParametersNamingAnotherUserAreIgnoredOnEveryGet() throws Exception {
    Actor alice = newActor();
    Actor bob = newActor();
    saveDistinctiveData(alice, "Alice-" + UUID.randomUUID());
    patchMe("profile", bob.session(), Map.of("name", "Bob Baseline"));
    settledPreferences(bob);
    String forged = "?userId=" + alice.id() + "&user=" + alice.email() + "&user_id=" + alice.id()
        + "&ownerUserId=" + alice.id() + "&id=" + alice.id() + "&email=" + alice.email();
    for (String url : List.of("/api/v1/me/profile", "/api/v1/me/preferences", "/api/v1/me/notification-preferences",
        "/api/v1/me/sessions")) {
      JsonNode baseline = fetchData(url, bob.session());
      assertThat(fetchData(url + forged, bob.session())).as(url).isEqualTo(baseline);
    }
    JsonNode baseline = fetchData("/api/v1/me/security-activity", bob.session());
    assertThat(fetchData("/api/v1/me/security-activity" + forged + "&limit=50", bob.session())).isEqualTo(baseline);
    assertThat(text(fetch("/api/v1/me/profile" + forged, bob.session()))).doesNotContain(alice.email(), "Alice-");
    // The same holds for writes carrying a forged query string.
    assertThat(code(call(patch("/api/v1/me/profile" + forged), bob.session(), Map.of("name", "Bob Query"))))
        .isEqualTo(200);
    assertThat(fetchData("/api/v1/me/profile", alice.session()).get("name").asText()).startsWith("Alice-");
    assertThat(userRow(bob.id()).get("name")).isEqualTo("Bob Query");
  }

  @Test
  void sessionHandlesOfOtherUsersAndGuessesAreNotFoundAndNeverDeleteAnything() throws Exception {
    Actor alice = newActor();
    Actor bob = newActor();
    int sessionRowsBefore = jdbc.queryForObject("SELECT count(*) FROM spring_session", Integer.class);
    for (String guess : List.of("0".repeat(32), alice.id(), alice.session().getId(), alice.email(), "deadbeef",
        "a".repeat(200))) {
      assertThat(code(call(delete("/api/v1/me/sessions/" + guess), bob.session(), null)))
          .as("revoking by %s", guess.length() > 40 ? "long guess" : guess).isEqualTo(404);
    }
    assertThat(jdbc.queryForObject("SELECT count(*) FROM spring_session", Integer.class))
        .isEqualTo(sessionRowsBefore);
    // Alice's session is intact and Bob's feed carries no revocation.
    assertThat(code(fetch("/api/v1/me/profile", alice.session()))).isEqualTo(200);
    assertThat(eventTypes(fetchData("/api/v1/me/security-activity", bob.session()))).doesNotContain("SESSION_REVOKED");
  }

  @Test
  void aUserCannotSeeOrPatchSystemAlertsButTheAdminCan() throws Exception {
    Actor user = newActor();
    Actor admin = newAdmin();
    JsonNode userAlerts = fetchData("/api/v1/me/notification-preferences", user.session());
    assertThat(userAlerts).hasSize(11);
    userAlerts.forEach(n -> assertThat(n.get("category").asText()).isEqualTo("FINANCIAL"));
    JsonNode adminAlerts = fetchData("/api/v1/me/notification-preferences", admin.session());
    assertThat(adminAlerts).hasSize(18);
    assertThat(alert(adminAlerts, "SECURITY_EVENT").get("category").asText()).isEqualTo("SYSTEM");

    for (String key : List.of("SECURITY_EVENT", "GMAIL_TOKEN_EXPIRED", "BACKUP_REQUIRED", "NOT_A_KEY",
        "large_transaction", "NP01")) {
      assertThat(code(patchMe("notification-preferences/" + key, user.session(), Map.of("enabled", false))))
          .as("user patching %s", key).isEqualTo(404);
    }
    assertThat(jdbc.queryForObject("SELECT count(*) FROM notification_preferences WHERE user_id = ? AND category = 'SYSTEM'",
        Integer.class, user.id())).isZero();

    assertThat(code(patchMe("notification-preferences/SECURITY_EVENT", admin.session(), Map.of("enabled", false))))
        .isEqualTo(200);
    assertThat(alert(fetchData("/api/v1/me/notification-preferences", admin.session()), "SECURITY_EVENT")
        .get("enabled").asBoolean()).isFalse();
    assertThat(code(patchMe("notification-preferences/SECURITY_EVENT", user.session(), Map.of("enabled", true))))
        .isEqualTo(404);
    // The shared template catalogue is never the target of a personal edit.
    assertThat(jdbc.queryForObject("SELECT enabled FROM notification_preferences WHERE user_id IS NULL"
        + " AND alert_key = 'SECURITY_EVENT'", Boolean.class)).isTrue();
  }

  @Test
  void aDemotedAdminLosesSystemAlertsAndAUserKeepsNoLeftoverAccess() throws Exception {
    Actor admin = newAdmin();
    assertThat(fetchData("/api/v1/me/notification-preferences", admin.session())).hasSize(18);
    assertThat(code(patchMe("notification-preferences/GMAIL_SYNC_FAILED", admin.session(), Map.of("enabled", false))))
        .isEqualTo(200);
    jdbc.update("UPDATE users SET role = 'USER' WHERE id = ?", admin.id());
    JsonNode afterDemotion = fetchData("/api/v1/me/notification-preferences", admin.session());
    assertThat(afterDemotion).hasSize(11);
    assertThat(code(patchMe("notification-preferences/GMAIL_SYNC_FAILED", admin.session(), Map.of("enabled", true))))
        .isEqualTo(404);
    assertThat(code(fetch("/api/v1/settings-center/overview", admin.session()))).isEqualTo(403);
    assertThat(jdbc.queryForObject("SELECT enabled FROM notification_preferences WHERE user_id = ?"
        + " AND alert_key = 'GMAIL_SYNC_FAILED'", Boolean.class, admin.id())).isFalse();
  }

  @Test
  void invalidOrForgedPatchesAreRejectedAtomicallyAndLeaveTheCallerUnchanged() throws Exception {
    Actor bob = newActor();
    JsonNode before = settledPreferences(bob);
    assertThat(code(patchMe("preferences", bob.session(), Map.of("theme", "dark", "decimalPrecision", 99))))
        .isEqualTo(400);
    assertThat(code(patchMe("preferences", bob.session(), Map.of("theme", "dark", "timezone", "Mars/Base"))))
        .isEqualTo(400);
    assertThat(code(patchMe("preferences", bob.session(), Map.of("defaultLandingPage", "//evil.example")))).isEqualTo(400);
    assertThat(code(patchMe("preferences", bob.session(), Map.of("defaultLandingPage", "https://evil.example"))))
        .isEqualTo(400);
    assertThat(code(patchMe("notification-preferences/LARGE_TRANSACTION", bob.session(),
        Map.of("enabled", false, "thresholdValue", -5)))).isEqualTo(400);
    assertThat(fetchData("/api/v1/me/preferences", bob.session())).isEqualTo(before);
    assertThat(alert(fetchData("/api/v1/me/notification-preferences", bob.session()), "LARGE_TRANSACTION")
        .get("enabled").asBoolean()).isTrue();
    assertThat(code(call(get("/api/v1/me/profile"), bob.session(), null))).isEqualTo(200);
  }
}
