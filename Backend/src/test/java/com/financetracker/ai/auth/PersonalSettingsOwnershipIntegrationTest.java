package com.financetracker.ai.auth;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

import com.fasterxml.jackson.databind.JsonNode;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;

/** Two ordinary users and an ADMIN each own their personal data: reads and writes never cross accounts. */
@SpringBootTest
@AutoConfigureMockMvc
class PersonalSettingsOwnershipIntegrationTest extends PersonalSettingsOwnershipSupport {

  @Test
  void bobNeverSeesAlicesValuesAndStartsFromDefaults() throws Exception {
    Actor alice = newActor();
    Actor bob = newActor();
    String aliceName = "Alice-" + UUID.randomUUID();
    saveDistinctiveData(alice, aliceName);
    // Alice is also active in her feed.
    assertThat(code(postJson("/api/v1/auth/login", Map.of("email", alice.email(), "password", "Nope12345"), null)))
        .isEqualTo(401);

    assertPristineDefaults(bob, aliceName);
    for (String url : ME_GET_PATHS) {
      String body = text(fetch(url, bob.session()));
      assertThat(body).as("Bob's %s", url)
          .doesNotContain(aliceName, alice.email(), alice.id(), THRESHOLD, "America/New_York", "USD", "LINE");
    }
    JsonNode bobActivity = fetchData("/api/v1/me/security-activity", bob.session());
    assertThat(eventTypes(bobActivity)).doesNotContain("PROFILE_UPDATED", "LOGIN_FAILED");
    assertThat(eventIds(bobActivity)).doesNotContainAnyElementsOf(
        eventIds(fetchData("/api/v1/me/security-activity", alice.session())));

    // Alice still sees exactly what she saved.
    JsonNode alicePrefs = fetchData("/api/v1/me/preferences", alice.session());
    assertThat(alicePrefs.get("theme").asText()).isEqualTo("dark");
    assertThat(alicePrefs.get("defaultCurrency").asText()).isEqualTo("USD");
    assertThat(alice.id()).isNotEqualTo(bob.id());
  }

  @Test
  void bobsWritesNeverChangeAlice() throws Exception {
    Actor alice = newActor();
    Actor bob = newActor();
    String aliceName = "Alice-" + UUID.randomUUID();
    saveDistinctiveData(alice, aliceName);
    JsonNode profileBefore = fetchData("/api/v1/me/profile", alice.session());
    JsonNode prefsBefore = fetchData("/api/v1/me/preferences", alice.session());
    JsonNode alertsBefore = fetchData("/api/v1/me/notification-preferences", alice.session());

    assertThat(code(patchMe("profile", bob.session(), Map.of("name", "Bob Renamed")))).isEqualTo(200);
    assertThat(code(patchMe("preferences", bob.session(),
        Map.of("theme", "light", "defaultCurrency", "EUR", "decimalPrecision", 0)))).isEqualTo(200);
    assertThat(code(patchMe("notification-preferences/LARGE_TRANSACTION", bob.session(),
        Map.of("enabled", true, "thresholdValue", 1, "frequency", "DAILY")))).isEqualTo(200);
    assertThat(code(call(post("/api/v1/me/preferences/reset"), bob.session(), Map.of()))).isEqualTo(200);

    assertThat(fetchData("/api/v1/me/profile", alice.session())).isEqualTo(profileBefore);
    assertThat(fetchData("/api/v1/me/preferences", alice.session())).isEqualTo(prefsBefore);
    assertThat(fetchData("/api/v1/me/notification-preferences", alice.session())).isEqualTo(alertsBefore);
    assertThat(fetchData("/api/v1/me/profile", alice.session()).get("name").asText()).isEqualTo(aliceName);
    assertThat(jdbc.queryForObject("SELECT count(*) FROM user_preferences WHERE user_id IN (?, ?)",
        Integer.class, alice.id(), bob.id())).isEqualTo(2);
  }

  @Test
  void adminHasSeparatePersonalDataAndPreferencesDifferFromAUsers() throws Exception {
    Actor alice = newActor();
    Actor admin = newAdmin();
    saveDistinctiveData(alice, "Alice-" + UUID.randomUUID());
    JsonNode alicePrefsBefore = fetchData("/api/v1/me/preferences", alice.session());
    JsonNode aliceAlertsBefore = fetchData("/api/v1/me/notification-preferences", alice.session());

    assertThat(code(patchMe("preferences", admin.session(), Map.of("theme", "light", "defaultCurrency", "EUR"))))
        .isEqualTo(200);
    assertThat(code(patchMe("notification-preferences/SECURITY_EVENT", admin.session(), Map.of("enabled", false))))
        .isEqualTo(200);

    JsonNode adminPrefs = fetchData("/api/v1/me/preferences", admin.session());
    assertThat(adminPrefs.get("theme").asText()).isEqualTo("light");
    assertThat(adminPrefs).isNotEqualTo(fetchData("/api/v1/me/preferences", alice.session()));
    assertThat(fetchData("/api/v1/me/preferences", alice.session())).isEqualTo(alicePrefsBefore);
    assertThat(fetchData("/api/v1/me/notification-preferences", alice.session())).isEqualTo(aliceAlertsBefore);
    assertThat(fetchData("/api/v1/me/profile", admin.session()).get("email").asText()).isEqualTo(admin.email());
    assertThat(fetchData("/api/v1/me/profile", admin.session()).get("role").asText()).isEqualTo("ADMIN");
    assertThat(text(fetch("/api/v1/me/profile", alice.session()))).doesNotContain(admin.email(), admin.id());
    assertThat(jdbc.queryForObject("SELECT count(DISTINCT user_id) FROM user_preferences WHERE user_id IN (?, ?)",
        Integer.class, alice.id(), admin.id())).isEqualTo(2);
  }

  @Test
  void preferencesPersistAcrossLogoutAndAnotherUserLoginShowsOwnValues() throws Exception {
    Actor alice = newActor();
    Actor bob = newActor();
    String aliceName = "Alice-" + UUID.randomUUID();
    saveDistinctiveData(alice, aliceName);
    JsonNode prefsBefore = fetchData("/api/v1/me/preferences", alice.session());
    JsonNode alertsBefore = fetchData("/api/v1/me/notification-preferences", alice.session());

    assertThat(code(call(post("/api/v1/auth/logout"), alice.session(), null))).isEqualTo(204);
    assertThat(code(mvc.perform(get("/api/v1/me/preferences")).andReturn())).isEqualTo(401);

    var again = login(alice.email(), PASSWORD);
    assertThat(fetchData("/api/v1/me/preferences", again)).isEqualTo(prefsBefore);
    assertThat(fetchData("/api/v1/me/notification-preferences", again)).isEqualTo(alertsBefore);
    assertThat(fetchData("/api/v1/me/profile", again).get("name").asText()).isEqualTo(aliceName);

    // The same browser slot now belongs to Bob: nothing of Alice's carries over.
    var bobAgain = login(bob.email(), PASSWORD);
    assertPristineDefaults(new Actor(bob.email(), bob.id(), bobAgain), aliceName);
    assertThat(fetchData("/api/v1/me/profile", bobAgain).get("id").asText()).isEqualTo(bob.id());
  }

  @Test
  void userDoesNotInheritTheLegacyDefaultRowOrTheTemplateCatalogueEdits() throws Exception {
    Map<String, Object> legacy = jdbc.queryForMap(
        "SELECT theme, default_currency, timezone FROM user_preferences WHERE id = 'DEFAULT'");
    jdbc.update("UPDATE user_preferences SET theme = 'dark', default_currency = 'JPY', timezone = 'Asia/Tokyo'"
        + " WHERE id = 'DEFAULT'");
    try {
      Actor user = newActor();
      JsonNode prefs = fetchData("/api/v1/me/preferences", user.session());
      assertThat(prefs.get("theme").asText()).isEqualTo("system");
      assertThat(prefs.get("defaultCurrency").asText()).isEqualTo("INR");
      assertThat(prefs.get("timezone").asText()).isEqualTo("Asia/Kolkata");
      assertThat(jdbc.queryForObject("SELECT theme FROM user_preferences WHERE user_id = ?", String.class,
          user.id())).isEqualTo("system");
      // Using the personal endpoints never touches the legacy row.
      assertThat(code(patchMe("preferences", user.session(), Map.of("theme", "light")))).isEqualTo(200);
      assertThat(jdbc.queryForObject("SELECT theme FROM user_preferences WHERE id = 'DEFAULT'", String.class))
          .isEqualTo("dark");
      assertThat(jdbc.queryForObject("SELECT count(*) FROM user_preferences WHERE id = 'DEFAULT' AND user_id IS NULL",
          Integer.class)).isEqualTo(1);
    } finally {
      jdbc.update("UPDATE user_preferences SET theme = ?, default_currency = ?, timezone = ? WHERE id = 'DEFAULT'",
          legacy.get("theme"), legacy.get("default_currency"), legacy.get("timezone"));
    }
  }

  @Test
  void patchWithoutAnyBodyFieldsOrMalformedJsonChangesNothingAndNeverLeaksAnother() throws Exception {
    Actor alice = newActor();
    Actor bob = newActor();
    saveDistinctiveData(alice, "Alice-" + UUID.randomUUID());
    JsonNode bobBefore = fetchData("/api/v1/me/preferences", bob.session());
    assertThat(code(patchMe("preferences", bob.session(), Map.of()))).isEqualTo(200);
    assertThat(fetchData("/api/v1/me/preferences", bob.session()).get("theme").asText())
        .isEqualTo(bobBefore.get("theme").asText());
    var malformed = call(patch("/api/v1/me/preferences").contentType("application/json").content("{not json"),
        bob.session(), null);
    assertThat(code(malformed)).isEqualTo(400);
    assertThat(text(malformed)).doesNotContain("USD", alice.id());
  }
}
