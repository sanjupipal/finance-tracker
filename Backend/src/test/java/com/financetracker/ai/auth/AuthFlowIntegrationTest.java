package com.financetracker.ai.auth;

import jakarta.servlet.http.Cookie;
import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.test.web.servlet.MvcResult;

@SpringBootTest
@AutoConfigureMockMvc
class AuthFlowIntegrationTest extends AuthIntegrationSupport {

  // ---------- registration ----------

  @Test
  void registrationCreatesUserRoleAndNeverReturnsPasswordMaterial() throws Exception {
    String email = uniqueEmail();
    MvcResult r = register(email, PASSWORD, PASSWORD);
    assertThat(r.getResponse().getStatus()).isEqualTo(201);
    String body = r.getResponse().getContentAsString();
    assertThat(body).doesNotContain("passwordHash", "password_hash", PASSWORD);
    assertThat(jdbc.queryForObject("SELECT role FROM users WHERE email = ?", String.class, email)).isEqualTo("USER");
    String stored = jdbc.queryForObject("SELECT password_hash FROM users WHERE email = ?", String.class, email);
    assertThat(stored).startsWith("$2").isNotEqualTo(PASSWORD);
  }

  @Test
  void registrationIgnoresClientSuppliedRoleSoSelfAdminIsImpossible() throws Exception {
    String email = uniqueEmail();
    MvcResult r = mvc.perform(get("/api/v1/health")).andReturn(); // ensure cookie flow works
    Cookie xsrf = r.getResponse().getCookie("XSRF-TOKEN");
    MvcResult reg = mvc.perform(post("/api/v1/auth/register")
        .contentType(MediaType.APPLICATION_JSON)
        .cookie(xsrf).header("X-XSRF-TOKEN", xsrf.getValue())
        .content("{\"name\":\"Mallory\",\"email\":\"" + email + "\",\"password\":\"" + PASSWORD
            + "\",\"confirmPassword\":\"" + PASSWORD + "\",\"role\":\"ADMIN\"}"))
        .andReturn();
    assertThat(reg.getResponse().getStatus()).isEqualTo(201);
    assertThat(jdbc.queryForObject("SELECT role FROM users WHERE email = ?", String.class, email)).isEqualTo("USER");
  }

  @Test
  void duplicateEmailIsConflict() throws Exception {
    String email = uniqueEmail();
    assertThat(register(email, PASSWORD, PASSWORD).getResponse().getStatus()).isEqualTo(201);
    assertThat(register(email.toUpperCase(), PASSWORD, PASSWORD).getResponse().getStatus()).isEqualTo(409);
  }

  @Test
  void invalidEmailWeakPasswordMismatchAndMissingFieldsAreRejected() throws Exception {
    assertThat(register("not-an-email", PASSWORD, PASSWORD).getResponse().getStatus()).isEqualTo(400);
    assertThat(register(uniqueEmail(), "short1", "short1").getResponse().getStatus()).isEqualTo(400);
    assertThat(register(uniqueEmail(), "allletters", "allletters").getResponse().getStatus()).isEqualTo(400);
    assertThat(register(uniqueEmail(), PASSWORD, "Different9").getResponse().getStatus()).isEqualTo(400);
    MvcResult missing = postJson("/api/v1/auth/register", Map.of("email", uniqueEmail()), null);
    assertThat(missing.getResponse().getStatus()).isEqualTo(400);
  }

  // ---------- login, session, logout ----------

  @Test
  void loginEstablishesHttpOnlySessionAndRestoresAcrossRequests() throws Exception {
    String email = uniqueEmail();
    register(email, PASSWORD, PASSWORD);
    MvcResult login = postJson("/api/v1/auth/login", Map.of("email", email, "password", PASSWORD), null);
    assertThat(login.getResponse().getStatus()).isEqualTo(200);
    assertThat(login.getResponse().getContentAsString()).doesNotContain("passwordHash", "token");
    MockHttpSession session = (MockHttpSession) login.getRequest().getSession(false);
    assertThat(session).isNotNull();

    // Same session on repeated requests simulates browser refresh.
    for (int i = 0; i < 2; i++) {
      mvc.perform(get("/api/v1/auth/me").session(session))
          .andExpect(status().isOk())
          .andExpect(jsonPath("$.data.email").value(email));
    }
  }

  @Test
  void loginWithWrongPasswordOrUnknownUserReturnsSameUnauthorized() throws Exception {
    String email = uniqueEmail();
    register(email, PASSWORD, PASSWORD);
    MvcResult wrong = postJson("/api/v1/auth/login", Map.of("email", email, "password", "WrongPass9"), null);
    MvcResult unknown = postJson("/api/v1/auth/login",
        Map.of("email", uniqueEmail(), "password", "WrongPass9"), null);
    assertThat(wrong.getResponse().getStatus()).isEqualTo(401);
    assertThat(unknown.getResponse().getStatus()).isEqualTo(401);
    // Same status, message and error code; the timestamp differs and is ignored.
    var wrongBody = json.readTree(wrong.getResponse().getContentAsString());
    var unknownBody = json.readTree(unknown.getResponse().getContentAsString());
    assertThat(wrongBody.get("message").asText()).isEqualTo(unknownBody.get("message").asText());
    assertThat(wrongBody.get("error").get("code").asText()).isEqualTo(unknownBody.get("error").get("code").asText());
  }

  @Test
  void loginWithMissingCredentialsIsBadRequest() throws Exception {
    assertThat(postJson("/api/v1/auth/login", Map.of("email", uniqueEmail()), null)
        .getResponse().getStatus()).isEqualTo(400);
    assertThat(postJson("/api/v1/auth/login", Map.of("password", PASSWORD), null)
        .getResponse().getStatus()).isEqualTo(400);
  }

  @Test
  void repeatedFailuresLockOutLoginForTheAccount() throws Exception {
    String email = uniqueEmail();
    register(email, PASSWORD, PASSWORD);
    for (int i = 0; i < 5; i++) {
      assertThat(postJson("/api/v1/auth/login", Map.of("email", email, "password", "WrongPass9"), null)
          .getResponse().getStatus()).isEqualTo(401);
    }
    MvcResult locked = postJson("/api/v1/auth/login", Map.of("email", email, "password", PASSWORD), null);
    assertThat(locked.getResponse().getStatus()).isEqualTo(429);
  }

  @Test
  void protectedEndpointsRejectAnonymousAndForgedSessions() throws Exception {
    mvc.perform(get("/api/v1/auth/me")).andExpect(status().isUnauthorized());
    mvc.perform(get("/api/v1/transactions")).andExpect(status().isUnauthorized());
    mvc.perform(get("/api/v1/dashboard/summary")).andExpect(status().isUnauthorized());
    MockHttpSession forged = new MockHttpSession();
    mvc.perform(get("/api/v1/transactions").session(forged)).andExpect(status().isUnauthorized());
  }

  @Test
  void logoutInvalidatesSessionForAllFurtherRequests() throws Exception {
    String email = uniqueEmail();
    MockHttpSession session = newUserSession(email);
    mvc.perform(get("/api/v1/auth/me").session(session)).andExpect(status().isOk());

    MvcResult logout = postJson("/api/v1/auth/logout", Map.of(), session);
    assertThat(logout.getResponse().getStatus()).isEqualTo(204);
    assertThat(logout.getResponse().getHeader("Set-Cookie")).contains("Max-Age=0");

    mvc.perform(get("/api/v1/auth/me").session(session)).andExpect(status().isUnauthorized());
    mvc.perform(get("/api/v1/transactions").session(session)).andExpect(status().isUnauthorized());
  }

  @Test
  void sessionCannotBeUsedWithoutCsrfTokenForStateChanges() throws Exception {
    String email = uniqueEmail();
    MockHttpSession session = newUserSession(email);
    MvcResult noToken = mvc.perform(post("/api/v1/transactions")
        .session(session)
        .contentType(MediaType.APPLICATION_JSON)
        .content("{\"amount\":10,\"type\":\"EXPENSE\"}")).andReturn();
    assertThat(noToken.getResponse().getStatus()).isEqualTo(403);
  }

  // ---------- authorization ----------

  @Test
  void usersAreForbiddenFromAdminEndpointsAndAdminFeatures() throws Exception {
    MockHttpSession user = newUserSession(uniqueEmail());
    mvc.perform(get("/api/v1/admin/users").session(user)).andExpect(status().isForbidden());
    mvc.perform(get("/api/v1/settings-center/diagnostics").session(user)).andExpect(status().isForbidden());
    mvc.perform(get("/api/v1/statements").session(user)).andExpect(status().isForbidden());
  }

  @Test
  void adminCanListUsersWithoutPasswordHashes() throws Exception {
    String adminEmail = uniqueEmail();
    MockHttpSession session = newUserSession(adminEmail);
    promoteToAdmin(adminEmail);
    // Role is re-read from the database on each request, so the same session is now an admin.
    MvcResult list = mvc.perform(get("/api/v1/admin/users").session(session))
        .andExpect(status().isOk())
        .andReturn();
    assertThat(list.getResponse().getContentAsString()).contains(adminEmail)
        .doesNotContain("passwordHash", "password_hash", "$2a$", "$2b$");
  }

  @Test
  void roleDemotionTakesEffectOnExistingSessionAndLastAdminIsProtected() throws Exception {
    String adminEmail = uniqueEmail();
    MockHttpSession adminSession = newUserSession(adminEmail);
    promoteToAdmin(adminEmail);
    String adminId = userIdByEmail(adminEmail);

    String targetEmail = uniqueEmail();
    MockHttpSession target = newUserSession(targetEmail);
    String targetId = userIdByEmail(targetEmail);
    mvc.perform(get("/api/v1/admin/users").session(target)).andExpect(status().isForbidden());

    assertThat(patchRole(adminSession, targetId, "ADMIN").getResponse().getStatus()).isEqualTo(200);
    mvc.perform(get("/api/v1/admin/users").session(target)).andExpect(status().isOk());

    assertThat(patchRole(adminSession, targetId, "USER").getResponse().getStatus()).isEqualTo(200);
    mvc.perform(get("/api/v1/admin/users").session(target)).andExpect(status().isForbidden());

    // An administrator cannot remove their own admin role.
    assertThat(patchRole(adminSession, adminId, "USER").getResponse().getStatus()).isEqualTo(409);
  }

  @Test
  void proxiedSameOriginRequestsPassCorsButForeignOriginsDoNot() throws Exception {
    String body = "{\"email\":\"nobody@example.test\",\"password\":\"WrongPass123\"}";
    Cookie xsrf = xsrfCookie();
    // Browser at https://app.example.test talks to nginx, which forwards the public host and protocol.
    mvc.perform(post("/api/v1/auth/login").cookie(xsrf).header("X-XSRF-TOKEN", xsrf.getValue())
            .header("Origin", "https://app.example.test")
            .header("X-Forwarded-Host", "app.example.test")
            .header("X-Forwarded-Proto", "https")
            .contentType(MediaType.APPLICATION_JSON).content(body))
        .andExpect(status().isUnauthorized());
    // A different site is never treated as same-origin, whatever it claims.
    mvc.perform(post("/api/v1/auth/login").cookie(xsrf).header("X-XSRF-TOKEN", xsrf.getValue())
            .header("Origin", "https://evil.example")
            .header("X-Forwarded-Host", "app.example.test")
            .header("X-Forwarded-Proto", "https")
            .contentType(MediaType.APPLICATION_JSON).content(body))
        .andExpect(status().isForbidden());
  }

  @Test
  void healthEndpointIsPublicForGetAndHead() throws Exception {
    mvc.perform(get("/api/v1/health")).andExpect(status().isOk());
    mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.head("/api/v1/health"))
        .andExpect(status().isOk());
  }

  @Test
  void adminOnlyScopesStayHiddenFromUsersEvenWithValidSession() throws Exception {
    MockHttpSession user = newUserSession(uniqueEmail());
    mvc.perform(get("/api/v1/mailbox/status").session(user)).andExpect(status().isForbidden());
    mvc.perform(get("/api/v1/settings/bank-passwords/status").session(user)).andExpect(status().isForbidden());
    mvc.perform(get("/api/v1/chat/conversations/x/messages").session(user)).andExpect(status().isForbidden());
  }
}
