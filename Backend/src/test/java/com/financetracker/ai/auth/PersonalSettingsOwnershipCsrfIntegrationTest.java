package com.financetracker.ai.auth;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.request;

import jakarta.servlet.http.Cookie;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

/** Every mutating /me endpoint requires the double-submit CSRF token even for an authenticated session. */
@SpringBootTest
@AutoConfigureMockMvc
class PersonalSettingsOwnershipCsrfIntegrationTest extends PersonalSettingsOwnershipSupport {

  private record Route(HttpMethod method, String path, Object body) {}

  private static final List<Route> MUTATING = List.of(
      new Route(HttpMethod.PATCH, "/api/v1/me/profile", Map.of("name", "Csrf Name")),
      new Route(HttpMethod.PATCH, "/api/v1/me/preferences", Map.of("theme", "dark")),
      new Route(HttpMethod.POST, "/api/v1/me/preferences/reset", Map.of()),
      new Route(HttpMethod.PATCH, "/api/v1/me/notification-preferences/LARGE_TRANSACTION", Map.of("enabled", false)),
      new Route(HttpMethod.POST, "/api/v1/me/password/change", Map.of("currentPassword", PASSWORD,
          "newPassword", NEW_PASSWORD, "confirmPassword", NEW_PASSWORD)),
      new Route(HttpMethod.DELETE, "/api/v1/me/sessions/" + "0".repeat(32), null));

  private MockHttpServletRequestBuilder build(Route route, MockHttpSession session) throws Exception {
    MockHttpServletRequestBuilder req = request(route.method(), route.path()).session(session);
    if (route.body() != null) {
      req.contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(route.body()));
    }
    return req;
  }

  @Test
  void authenticatedMutationsWithoutAnyCsrfMaterialAreForbiddenAndChangeNothing() throws Exception {
    Actor actor = newActor();
    var before = settledPreferences(actor);
    for (Route route : MUTATING) {
      assertThat(code(mvc.perform(build(route, actor.session())).andReturn()))
          .as("no CSRF: %s %s", route.method(), route.path()).isEqualTo(403);
    }
    assertThat(fetchData("/api/v1/me/preferences", actor.session())).isEqualTo(before);
    assertThat(fetchData("/api/v1/me/profile", actor.session()).get("name").asText()).isEqualTo("Test Person");
    // The password is unchanged: the original one still logs in.
    assertThat(code(postJson("/api/v1/auth/login", Map.of("email", actor.email(), "password", PASSWORD), null)))
        .isEqualTo(200);
  }

  @Test
  void aCookieWithoutTheHeaderOrAMismatchedHeaderIsRejected() throws Exception {
    Actor actor = newActor();
    Cookie xsrf = xsrfCookie();
    for (Route route : MUTATING) {
      assertThat(code(mvc.perform(build(route, actor.session()).cookie(xsrf)).andReturn()))
          .as("cookie only: %s %s", route.method(), route.path()).isEqualTo(403);
      assertThat(code(mvc.perform(build(route, actor.session()).cookie(xsrf).header("X-XSRF-TOKEN", "forged-token"))
          .andReturn())).as("forged header: %s %s", route.method(), route.path()).isEqualTo(403);
      assertThat(code(mvc.perform(build(route, actor.session()).header("X-XSRF-TOKEN", xsrf.getValue()))
          .andReturn())).as("header only: %s %s", route.method(), route.path()).isEqualTo(403);
    }
    assertThat(fetchData("/api/v1/me/profile", actor.session()).get("name").asText()).isEqualTo("Test Person");
  }

  @Test
  void withTheTokenEveryMutationIsAccepted() throws Exception {
    Actor actor = newActor();
    assertThat(code(call(request(HttpMethod.PATCH, "/api/v1/me/profile"), actor.session(), Map.of("name", "Csrf Ok"))))
        .isEqualTo(200);
    assertThat(code(call(request(HttpMethod.PATCH, "/api/v1/me/preferences"), actor.session(),
        Map.of("theme", "dark")))).isEqualTo(200);
    assertThat(code(call(request(HttpMethod.POST, "/api/v1/me/preferences/reset"), actor.session(), Map.of())))
        .isEqualTo(200);
    assertThat(code(call(request(HttpMethod.PATCH, "/api/v1/me/notification-preferences/LARGE_TRANSACTION"),
        actor.session(), Map.of("enabled", false)))).isEqualTo(200);
    assertThat(code(call(request(HttpMethod.DELETE, "/api/v1/me/sessions/" + "0".repeat(32)), actor.session(), null)))
        .isEqualTo(404);
    assertThat(code(call(request(HttpMethod.POST, "/api/v1/me/password/change"), actor.session(),
        Map.of("currentPassword", PASSWORD, "newPassword", NEW_PASSWORD, "confirmPassword", NEW_PASSWORD))))
        .isEqualTo(204);
    assertThat(code(postJson("/api/v1/auth/login", Map.of("email", actor.email(), "password", NEW_PASSWORD), null)))
        .isEqualTo(200);
  }

  @Test
  void aMissingCsrfTokenIsForbiddenNotUnauthorized() throws Exception {
    // 403 (not 401) so the SPA does not treat a missing token as a signed-out user.
    Actor actor = newActor();
    var result = mvc.perform(build(MUTATING.get(0), actor.session())).andReturn();
    assertThat(code(result)).isEqualTo(403);
    assertThat(text(result)).doesNotContain("Csrf Name");
  }
}
