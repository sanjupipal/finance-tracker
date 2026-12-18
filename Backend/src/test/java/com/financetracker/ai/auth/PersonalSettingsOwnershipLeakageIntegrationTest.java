package com.financetracker.ai.auth;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.web.servlet.MvcResult;

/** No /me response, success or error, reveals credentials, session identifiers or other accounts. */
@SpringBootTest
@AutoConfigureMockMvc
class PersonalSettingsOwnershipLeakageIntegrationTest extends PersonalSettingsOwnershipSupport {

  @Test
  void noMeResponseLeaksSecretsSessionIdsOrOtherAccountsAndEveryOneIsNoStore() throws Exception {
    Actor alice = newActor();
    Actor bob = newActor();
    Actor admin = newAdmin();
    saveDistinctiveData(alice, "Alice-" + UUID.randomUUID());
    String aliceHash = jdbc.queryForObject("SELECT password_hash FROM users WHERE id = ?", String.class, alice.id());

    List<MvcResult> results = new ArrayList<>();
    for (String url : ME_GET_PATHS) {
      results.add(fetch(url, alice.session()));
    }
    results.add(patchMe("profile", alice.session(), Map.of("name", "Alice Again")));
    results.add(patchMe("preferences", alice.session(), Map.of("theme", "light")));
    results.add(patchMe("notification-preferences/LARGE_EXPENSE", alice.session(), Map.of("enabled", false)));
    results.add(call(post("/api/v1/me/preferences/reset"), alice.session(), Map.of()));
    // Error and failure responses are held to the same standard.
    results.add(patchMe("preferences", alice.session(), Map.of("theme", "neon")));
    results.add(patchMe("notification-preferences/NOPE", alice.session(), Map.of("enabled", false)));
    results.add(call(delete("/api/v1/me/sessions/" + "0".repeat(32)), alice.session(), null));
    results.add(call(post("/api/v1/me/password/change"), alice.session(),
        Map.of("currentPassword", "Wrong12345", "newPassword", NEW_PASSWORD, "confirmPassword", NEW_PASSWORD)));
    results.add(patchMe("profile", alice.session(), Map.of("name", " ")));
    results.add(mvc.perform(get("/api/v1/me/profile")).andReturn());

    List<String> forbidden = List.of("passwordHash", "password_hash", "$2a$", "$2b$", "JSESSIONID", "Wrong12345",
        NEW_PASSWORD, PASSWORD, aliceHash, bob.id(), bob.email(), admin.id(),
        admin.email());
    for (MvcResult result : results) {
      String where = result.getRequest().getMethod() + " " + result.getRequest().getRequestURI();
      assertThat(text(result)).as(where).doesNotContain(forbidden.toArray(String[]::new));
      assertThat(result.getResponse().getHeader("Cache-Control")).as("Cache-Control of " + where)
          .contains("no-store");
      assertThat(String.valueOf(result.getResponse().getHeader("Set-Cookie"))).as(where).doesNotContain("JSESSIONID");
    }
  }

  @Test
  void profileRevealsOnlyTheCallersOwnIdentityFields() throws Exception {
    Actor alice = newActor();
    newActor();
    var profile = fetchData("/api/v1/me/profile", alice.session());
    List<String> fields = new ArrayList<>();
    profile.fieldNames().forEachRemaining(fields::add);
    assertThat(fields).containsExactlyInAnyOrder("id", "name", "email", "role", "status", "createdAt",
        "lastLoginAt");
    assertThat(profile.get("id").asText()).isEqualTo(alice.id());
    assertThat(profile.get("email").asText()).isEqualTo(alice.email());
    List<String> prefFields = new ArrayList<>();
    fetchData("/api/v1/me/preferences", alice.session()).fieldNames().forEachRemaining(prefFields::add);
    assertThat(prefFields).doesNotContain("id", "userId", "user_id", "email", "displayName", "avatarUrl");
    fetchData("/api/v1/me/notification-preferences", alice.session()).forEach(n -> {
      List<String> keys = new ArrayList<>();
      n.fieldNames().forEachRemaining(keys::add);
      assertThat(keys).doesNotContain("id", "userId", "user_id");
    });
  }
}
