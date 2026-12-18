package com.financetracker.ai.auth;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.JsonNode;
import jakarta.servlet.http.Cookie;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

/** One happy path (plus the key failure modes) for each /api/v1/me endpoint group; ownership attacks live elsewhere. */
@SpringBootTest
@AutoConfigureMockMvc
class MeEndpointsHappyPathTest extends AuthIntegrationSupport {

  private MvcResult send(MockHttpServletRequestBuilder req, MockHttpSession session, Object body) throws Exception {
    Cookie xsrf = xsrfCookie();
    req.session(session).cookie(xsrf).header("X-XSRF-TOKEN", xsrf.getValue());
    if (body != null) {
      req.contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(body));
    }
    return mvc.perform(req).andReturn();
  }

  private JsonNode data(MvcResult result) throws Exception {
    return json.readTree(result.getResponse().getContentAsString()).get("data");
  }

  @Test
  void profileIsReadableAndOnlyTheNameIsEditable() throws Exception {
    String email = uniqueEmail();
    MockHttpSession session = newUserSession(email);

    MvcResult read = mvc.perform(get("/api/v1/me/profile").session(session))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.data.email").value(email))
        .andExpect(jsonPath("$.data.role").value("USER"))
        .andExpect(jsonPath("$.data.status").value("ACTIVE"))
        .andReturn();
    assertThat(read.getResponse().getHeader("Cache-Control")).contains("no-store");
    assertThat(read.getResponse().getContentAsString()).doesNotContain("passwordHash", "password_hash", "$2");

    MvcResult update = send(patch("/api/v1/me/profile"), session,
        Map.of("name", "  New Name  ", "role", "ADMIN", "email", "evil@example.test"));
    assertThat(update.getResponse().getStatus()).isEqualTo(200);
    assertThat(data(update).get("name").asText()).isEqualTo("New Name");
    assertThat(data(update).get("role").asText()).isEqualTo("USER");
    assertThat(data(update).get("email").asText()).isEqualTo(email);
    assertThat(jdbc.queryForObject("SELECT role FROM users WHERE email = ?", String.class, email)).isEqualTo("USER");

    assertThat(send(patch("/api/v1/me/profile"), session, Map.of("name", "   ")).getResponse().getStatus())
        .isEqualTo(400);
  }

  @Test
  void preferencesAreCreatedFromDefaultsPatchedValidatedAndReset() throws Exception {
    MockHttpSession session = newUserSession(uniqueEmail());

    mvc.perform(get("/api/v1/me/preferences").session(session))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.data.theme").value("system"))
        .andExpect(jsonPath("$.data.defaultCurrency").value("INR"))
        .andExpect(jsonPath("$.data.id").doesNotExist())
        .andExpect(jsonPath("$.data.userId").doesNotExist());

    MvcResult saved = send(patch("/api/v1/me/preferences"), session,
        Map.of("theme", "dark", "decimalPrecision", 3, "userId", "someone-else"));
    assertThat(saved.getResponse().getStatus()).isEqualTo(200);
    assertThat(data(saved).get("theme").asText()).isEqualTo("dark");

    mvc.perform(get("/api/v1/me/preferences").session(session)).andExpect(jsonPath("$.data.theme").value("dark"));

    assertThat(send(patch("/api/v1/me/preferences"), session, Map.of("theme", "neon")).getResponse().getStatus())
        .isEqualTo(400);
    assertThat(send(patch("/api/v1/me/preferences"), session, Map.of("decimalPrecision", 9))
        .getResponse().getStatus()).isEqualTo(400);
    assertThat(send(patch("/api/v1/me/preferences"), session, Map.of("timezone", "Mars/Base"))
        .getResponse().getStatus()).isEqualTo(400);

    MvcResult reset = postJson("/api/v1/me/preferences/reset", Map.of(), session);
    assertThat(reset.getResponse().getStatus()).isEqualTo(200);
    assertThat(data(reset).get("theme").asText()).isEqualTo("system");
  }

  @Test
  void notificationsAreRoleFilteredAndPatchable() throws Exception {
    String email = uniqueEmail();
    MockHttpSession session = newUserSession(email);

    MvcResult list = mvc.perform(get("/api/v1/me/notification-preferences").session(session))
        .andExpect(status().isOk()).andReturn();
    assertThat(data(list)).hasSize(11);
    assertThat(list.getResponse().getContentAsString()).doesNotContain("SECURITY_EVENT", "\"userId\"");

    MvcResult patched = send(patch("/api/v1/me/notification-preferences/LARGE_TRANSACTION"), session,
        Map.of("enabled", false, "frequency", "WEEKLY"));
    assertThat(patched.getResponse().getStatus()).isEqualTo(200);
    assertThat(data(patched).get("enabled").asBoolean()).isFalse();

    assertThat(send(patch("/api/v1/me/notification-preferences/SECURITY_EVENT"), session,
        Map.of("enabled", false)).getResponse().getStatus()).isEqualTo(404);
    assertThat(send(patch("/api/v1/me/notification-preferences/LARGE_TRANSACTION"), session,
        Map.of("frequency", "HOURLY")).getResponse().getStatus()).isEqualTo(400);

    promoteToAdmin(email);
    MvcResult adminList = mvc.perform(get("/api/v1/me/notification-preferences").session(session))
        .andExpect(status().isOk()).andReturn();
    assertThat(data(adminList)).hasSize(18);
  }

  @Test
  void passwordChangeRejectsWrongCurrentWith400AndSucceedsOtherwise() throws Exception {
    String email = uniqueEmail();
    MockHttpSession session = newUserSession(email);

    MvcResult wrong = postJson("/api/v1/me/password/change",
        Map.of("currentPassword", "Wrong12345", "newPassword", "Brand9New", "confirmPassword", "Brand9New"),
        session);
    assertThat(wrong.getResponse().getStatus()).isEqualTo(400);
    assertThat(wrong.getResponse().getContentAsString()).contains("Current password is incorrect.")
        .doesNotContain("Wrong12345", "Brand9New");
    // The session is still valid: a wrong password must never look like an expired session.
    mvc.perform(get("/api/v1/auth/me").session(session)).andExpect(status().isOk());

    MvcResult ok = postJson("/api/v1/me/password/change",
        Map.of("currentPassword", PASSWORD, "newPassword", "Brand9New", "confirmPassword", "Brand9New"), session);
    assertThat(ok.getResponse().getStatus()).isEqualTo(204);
    mvc.perform(get("/api/v1/auth/me").session(session)).andExpect(status().isOk());

    assertThat(postJson("/api/v1/auth/login", Map.of("email", email, "password", PASSWORD), null)
        .getResponse().getStatus()).isEqualTo(401);
    assertThat(postJson("/api/v1/auth/login", Map.of("email", email, "password", "Brand9New"), null)
        .getResponse().getStatus()).isEqualTo(200);
  }

  @Test
  void passwordChangeIsThrottledAfterRepeatedWrongCurrentPasswords() throws Exception {
    MockHttpSession session = newUserSession(uniqueEmail());
    Map<String, String> bad = Map.of("currentPassword", "Wrong12345", "newPassword", "Brand9New",
        "confirmPassword", "Brand9New");
    for (int i = 0; i < 5; i++) {
      assertThat(postJson("/api/v1/me/password/change", bad, session).getResponse().getStatus()).isEqualTo(400);
    }
    assertThat(postJson("/api/v1/me/password/change", bad, session).getResponse().getStatus()).isEqualTo(429);
  }

  @Test
  void securityActivityListsOwnEventsNewestFirstAndValidatesLimit() throws Exception {
    String email = uniqueEmail();
    MockHttpSession session = newUserSession(email);
    send(patch("/api/v1/me/profile"), session, Map.of("name", "Renamed"));
    postJson("/api/v1/me/password/change",
        Map.of("currentPassword", "Wrong12345", "newPassword", "Brand9New", "confirmPassword", "Brand9New"),
        session);

    MvcResult result = mvc.perform(get("/api/v1/me/security-activity").session(session))
        .andExpect(status().isOk()).andReturn();
    JsonNode events = data(result);
    assertThat(events.findValuesAsText("eventType")).contains("LOGIN_SUCCESS", "PROFILE_UPDATED",
        "PASSWORD_CHANGE_FAILED");
    assertThat(events.get(0).get("eventType").asText()).isEqualTo("PASSWORD_CHANGE_FAILED");
    assertThat(result.getResponse().getContentAsString()).doesNotContain("\"userId\"", "ipAddress");

    mvc.perform(get("/api/v1/me/security-activity?limit=1").session(session))
        .andExpect(status().isOk()).andExpect(jsonPath("$.data.length()").value(1));
    mvc.perform(get("/api/v1/me/security-activity?limit=0").session(session)).andExpect(status().isBadRequest());
    mvc.perform(get("/api/v1/me/security-activity?limit=101").session(session)).andExpect(status().isBadRequest());
  }

  @Test
  void loginFailureIsRecordedOnlyForKnownEmailsAndRoleChangeLandsOnTheTargetUser() throws Exception {
    String email = uniqueEmail();
    newUserSession(email);
    String userId = userIdByEmail(email);
    postJson("/api/v1/auth/login", Map.of("email", email, "password", "WrongPass9"), null);
    postJson("/api/v1/auth/login", Map.of("email", uniqueEmail(), "password", "WrongPass9"), null);
    assertThat(jdbc.queryForObject(
        "SELECT count(*) FROM user_security_events WHERE user_id = ? AND event_type = 'LOGIN_FAILED'",
        Integer.class, userId)).isEqualTo(1);
    assertThat(jdbc.queryForObject("SELECT count(*) FROM user_security_events WHERE event_type = 'LOGIN_FAILED'"
        + " AND user_id NOT IN (SELECT id FROM users)", Integer.class)).isZero();

    String adminEmail = uniqueEmail();
    MockHttpSession admin = newUserSession(adminEmail);
    promoteToAdmin(adminEmail);
    assertThat(patchRole(admin, userId, "ADMIN").getResponse().getStatus()).isEqualTo(200);
    assertThat(jdbc.queryForObject(
        "SELECT count(*) FROM user_security_events WHERE user_id = ? AND event_type = 'ROLE_CHANGED'",
        Integer.class, userId)).isEqualTo(1);
    assertThat(jdbc.queryForObject(
        "SELECT count(*) FROM user_security_events WHERE user_id = ? AND event_type = 'ROLE_CHANGED'",
        Integer.class, userIdByEmail(adminEmail))).isZero();
  }

  @Test
  void logoutIsRecorded() throws Exception {
    String email = uniqueEmail();
    MockHttpSession session = newUserSession(email);
    assertThat(postJson("/api/v1/auth/logout", Map.of(), session).getResponse().getStatus()).isEqualTo(204);
    assertThat(jdbc.queryForObject(
        "SELECT count(*) FROM user_security_events WHERE user_id = ? AND event_type = 'LOGOUT'",
        Integer.class, userIdByEmail(email))).isEqualTo(1);
  }

  @Test
  void sessionsEndpointRespondsAndUnknownHandleIsNotFound() throws Exception {
    MockHttpSession session = newUserSession(uniqueEmail());
    mvc.perform(get("/api/v1/me/sessions").session(session))
        .andExpect(status().isOk()).andExpect(jsonPath("$.data").isArray());
    assertThat(send(delete("/api/v1/me/sessions/" + "0".repeat(32)), session, null).getResponse().getStatus())
        .isEqualTo(404);
  }

  @Test
  void accessRulesAnonymousIs401CsrfIsRequiredAndSettingsCenterStaysAdminOnly() throws Exception {
    mvc.perform(get("/api/v1/me/profile")).andExpect(status().isUnauthorized());
    MockHttpSession user = newUserSession(uniqueEmail());
    mvc.perform(patch("/api/v1/me/profile").session(user).contentType(MediaType.APPLICATION_JSON)
        .content("{\"name\":\"x\"}")).andExpect(status().isForbidden());
    mvc.perform(get("/api/v1/settings-center/overview").session(user)).andExpect(status().isForbidden());
    // The removed global endpoints no longer exist for administrators either.
    String adminEmail = uniqueEmail();
    MockHttpSession admin = newUserSession(adminEmail);
    promoteToAdmin(adminEmail);
    mvc.perform(get("/api/v1/settings-center/overview").session(admin)).andExpect(status().isOk());
    assertThat(mvc.perform(get("/api/v1/settings-center/user-preferences").session(admin))
        .andReturn().getResponse().getStatus()).isIn(404, 405);
    assertThat(mvc.perform(get("/api/v1/settings-center/notifications").session(admin))
        .andReturn().getResponse().getStatus()).isIn(404, 405);
  }
}
