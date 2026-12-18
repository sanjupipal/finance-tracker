package com.financetracker.ai.auth;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;

import com.fasterxml.jackson.databind.JsonNode;
import jakarta.servlet.http.Cookie;
import java.math.BigDecimal;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

/** Shared actors and HTTP helpers for the personal-settings ownership suites (/api/v1/me/**). */
public abstract class PersonalSettingsOwnershipSupport extends AuthIntegrationSupport {

  protected static final String NEW_PASSWORD = "Brand9New";
  protected static final String THRESHOLD = "98765.43";
  protected static final List<String> ME_GET_PATHS = List.of(
      "/api/v1/me/profile", "/api/v1/me/preferences", "/api/v1/me/notification-preferences",
      "/api/v1/me/security-activity", "/api/v1/me/sessions");

  /** A registered account plus its authenticated session. */
  protected record Actor(String email, String id, MockHttpSession session) {}

  protected Actor newActor() throws Exception {
    String email = uniqueEmail();
    MockHttpSession session = newUserSession(email);
    return new Actor(email, userIdByEmail(email), session);
  }

  /** A real ADMIN: registered like everyone else, promoted in the database, then logged in afresh. */
  protected Actor newAdmin() throws Exception {
    String email = uniqueEmail();
    newUserSession(email);
    promoteToAdmin(email);
    return new Actor(email, userIdByEmail(email), login(email, PASSWORD));
  }

  protected MockHttpSession login(String email, String password) throws Exception {
    MvcResult result = postJson("/api/v1/auth/login", Map.of("email", email, "password", password), null);
    assertThat(result.getResponse().getStatus()).as("login of %s", email).isEqualTo(200);
    return (MockHttpSession) result.getRequest().getSession(false);
  }

  /** Sends a request with a valid CSRF cookie and header; the session may be null for anonymous calls. */
  protected MvcResult call(MockHttpServletRequestBuilder req, MockHttpSession session, Object body)
      throws Exception {
    Cookie xsrf = xsrfCookie();
    req.cookie(xsrf).header("X-XSRF-TOKEN", xsrf.getValue());
    if (session != null) {
      req.session(session);
    }
    if (body != null) {
      req.contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(body));
    }
    return mvc.perform(req).andReturn();
  }

  protected MvcResult fetch(String url, MockHttpSession session) throws Exception {
    return mvc.perform(get(url).session(session)).andReturn();
  }

  /** GET that must succeed; returns the {@code data} node of the envelope. */
  protected JsonNode fetchData(String url, MockHttpSession session) throws Exception {
    MvcResult result = fetch(url, session);
    assertThat(result.getResponse().getStatus()).as("GET %s", url).isEqualTo(200);
    return data(result);
  }

  protected JsonNode data(MvcResult result) throws Exception {
    return json.readTree(result.getResponse().getContentAsString()).get("data");
  }

  protected static int code(MvcResult result) {
    return result.getResponse().getStatus();
  }

  protected static String text(MvcResult result) throws Exception {
    return result.getResponse().getContentAsString();
  }

  /**
   * Preferences as persisted. The very first read creates the row and echoes the in-memory entity, whose
   * timestamp has nanosecond precision while PostgreSQL keeps microseconds, so the first response is not
   * comparable with later ones; a throwaway read makes the baseline stable.
   */
  protected JsonNode settledPreferences(Actor actor) throws Exception {
    fetchData("/api/v1/me/preferences", actor.session());
    return fetchData("/api/v1/me/preferences", actor.session());
  }

  protected MvcResult patchMe(String path, MockHttpSession session, Object body) throws Exception {
    return call(patch("/api/v1/me/" + path), session, body);
  }

  /** Writes distinctive values to the actor's profile, preferences and one alert rule. */
  protected void saveDistinctiveData(Actor actor, String profileName) throws Exception {
    assertThat(code(patchMe("profile", actor.session(), Map.of("name", profileName)))).isEqualTo(200);
    assertThat(code(patchMe("preferences", actor.session(), Map.ofEntries(
        Map.entry("theme", "dark"), Map.entry("defaultCurrency", "USD"), Map.entry("decimalPrecision", 3),
        Map.entry("timezone", "America/New_York"), Map.entry("dateFormat", "MM/DD/YYYY"),
        Map.entry("chartStyle", "LINE"), Map.entry("firstDayOfWeek", "SUNDAY"), Map.entry("country", "US"),
        Map.entry("defaultLandingPage", "/budgets"), Map.entry("layoutDensity", "compact")))))
        .isEqualTo(200);
    assertThat(code(patchMe("notification-preferences/LARGE_TRANSACTION", actor.session(),
        Map.of("enabled", false, "thresholdValue", new BigDecimal(THRESHOLD), "frequency", "WEEKLY"))))
        .isEqualTo(200);
  }

  /** Asserts the actor still sees untouched defaults (no value leaked from another account). */
  protected void assertPristineDefaults(Actor actor, String foreignName) throws Exception {
    JsonNode prefs = fetchData("/api/v1/me/preferences", actor.session());
    assertThat(prefs.get("theme").asText()).isEqualTo("system");
    assertThat(prefs.get("defaultCurrency").asText()).isEqualTo("INR");
    assertThat(prefs.get("decimalPrecision").asInt()).isEqualTo(2);
    assertThat(prefs.get("timezone").asText()).isEqualTo("Asia/Kolkata");
    assertThat(prefs.get("dateFormat").asText()).isEqualTo("DD/MM/YYYY");
    assertThat(prefs.get("chartStyle").asText()).isEqualTo("BAR");
    assertThat(prefs.get("defaultLandingPage").asText()).isEqualTo("/");
    JsonNode large = alert(fetchData("/api/v1/me/notification-preferences", actor.session()), "LARGE_TRANSACTION");
    assertThat(large.get("enabled").asBoolean()).isTrue();
    assertThat(large.get("thresholdValue").decimalValue()).isEqualByComparingTo("25000");
    assertThat(large.get("frequency").asText()).isEqualTo("IMMEDIATE");
    assertThat(fetchData("/api/v1/me/profile", actor.session()).get("name").asText()).isNotEqualTo(foreignName);
  }

  protected static JsonNode alert(JsonNode list, String key) {
    for (JsonNode n : list) {
      if (key.equals(n.get("alertKey").asText())) {
        return n;
      }
    }
    throw new AssertionError("alert not visible: " + key);
  }

  protected static Set<String> eventIds(JsonNode events) {
    Set<String> ids = new HashSet<>();
    events.forEach(e -> ids.add(e.get("id").asText()));
    return ids;
  }

  protected static Set<String> eventTypes(JsonNode events) {
    Set<String> types = new HashSet<>();
    events.forEach(e -> types.add(e.get("eventType").asText()));
    return types;
  }
}
