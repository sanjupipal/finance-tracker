package com.financetracker.ai.auth;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.financetracker.ai.test.support.PostgreSQLTestSupport;
import jakarta.servlet.http.Cookie;
import java.util.Map;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

/** Shared HTTP helpers for authentication journeys: CSRF, sessions, registration and role changes. */
public abstract class AuthIntegrationSupport extends PostgreSQLTestSupport {

  protected static final String PASSWORD = "Secret123";

  @Autowired protected MockMvc mvc;
  @Autowired protected ObjectMapper json;
  @Autowired protected JdbcTemplate jdbc;


  protected static String uniqueEmail() {
    return "user-" + UUID.randomUUID() + "@example.test";
  }

  protected Cookie xsrfCookie() throws Exception {
    MvcResult r = mvc.perform(get("/api/v1/health")).andReturn();
    Cookie c = r.getResponse().getCookie("XSRF-TOKEN");
    assertThat(c).as("XSRF-TOKEN cookie issued on GET").isNotNull();
    return c;
  }

  protected MvcResult postJson(String url, Object body, MockHttpSession session) throws Exception {
    Cookie xsrf = xsrfCookie();
    MockHttpServletRequestBuilder req = post(url)
        .contentType(MediaType.APPLICATION_JSON)
        .cookie(xsrf)
        .header("X-XSRF-TOKEN", xsrf.getValue())
        .content(json.writeValueAsString(body));
    if (session != null) req.session(session);
    return mvc.perform(req).andReturn();
  }

  protected MvcResult register(String email, String password, String confirm) throws Exception {
    return postJson("/api/v1/auth/register",
        Map.of("name", "Test Person", "email", email, "password", password, "confirmPassword", confirm), null);
  }

  /** Registers and logs in a fresh USER, returning its authenticated session. */
  protected MockHttpSession newUserSession(String email) throws Exception {
    assertThat(register(email, PASSWORD, PASSWORD).getResponse().getStatus()).isEqualTo(201);
    MvcResult login = postJson("/api/v1/auth/login", Map.of("email", email, "password", PASSWORD), null);
    assertThat(login.getResponse().getStatus()).isEqualTo(200);
    return (MockHttpSession) login.getRequest().getSession(false);
  }

  protected String userIdByEmail(String email) {
    return jdbc.queryForObject("SELECT id FROM users WHERE email = ?", String.class, email);
  }

  protected void promoteToAdmin(String email) {
    jdbc.update("UPDATE users SET role = 'ADMIN' WHERE email = ?", email);
  }

  protected MvcResult createExpense(MockHttpSession session, String merchant) throws Exception {
    return postJson("/api/v1/transactions",
        Map.of("amount", 250.00, "type", "EXPENSE", "merchant", merchant, "notes", "e2e"), session);
  }

  protected MvcResult patchRole(MockHttpSession session, String userId, String role) throws Exception {
    Cookie xsrf = xsrfCookie();
    return mvc.perform(patch("/api/v1/admin/users/" + userId + "/role")
        .session(session)
        .cookie(xsrf).header("X-XSRF-TOKEN", xsrf.getValue())
        .contentType(MediaType.APPLICATION_JSON)
        .content("{\"role\":\"" + role + "\"}")).andReturn();
  }
}
