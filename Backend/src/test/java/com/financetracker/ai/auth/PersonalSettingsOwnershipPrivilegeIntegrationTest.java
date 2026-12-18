package com.financetracker.ai.auth;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.request;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpMethod;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.test.web.servlet.MvcResult;

/** Role boundaries: USER is locked out of administration, ADMIN keeps everything and also owns personal data. */
@SpringBootTest
@AutoConfigureMockMvc
class PersonalSettingsOwnershipPrivilegeIntegrationTest extends PersonalSettingsOwnershipSupport {

  private static final String SC = "/api/v1/settings-center";

  /** Every route of SettingsCenterController and SettingsDataController, with a placeholder id where needed. */
  private static final List<String> SETTINGS_CENTER = List.of(
      "GET " + SC + "/overview", "GET " + SC + "/household-preferences", "PUT " + SC + "/household-preferences",
      "GET " + SC + "/members", "POST " + SC + "/members", "PUT " + SC + "/members/x",
      "POST " + SC + "/members/x/archive", "POST " + SC + "/members/x/restore", "DELETE " + SC + "/members/x",
      "GET " + SC + "/accounts", "PATCH " + SC + "/accounts/x", "PATCH " + SC + "/cards/x",
      "GET " + SC + "/rules", "POST " + SC + "/rules", "PUT " + SC + "/rules/x", "POST " + SC + "/rules/test",
      "POST " + SC + "/rules/x/reapply", "GET " + SC + "/rules/audit", "GET " + SC + "/rules/x/history",
      "POST " + SC + "/rules/x/rollback/y", "GET " + SC + "/backup/export", "POST " + SC + "/backup/preview",
      "POST " + SC + "/backup/restore", "GET " + SC + "/storage", "POST " + SC + "/storage/purge-attachments",
      "POST " + SC + "/rag/reindex", "POST " + SC + "/rag/clear", "GET " + SC + "/diagnostics",
      "GET " + SC + "/security-events");

  /** The retired global endpoints that were replaced by /api/v1/me/**. */
  private static final List<String> REMOVED_GLOBAL = List.of(
      "GET " + SC + "/user-preferences", "PUT " + SC + "/user-preferences",
      "POST " + SC + "/user-preferences/reset", "GET " + SC + "/notifications",
      "PATCH " + SC + "/notifications/LARGE_TRANSACTION", "PATCH " + SC + "/notifications/SECURITY_EVENT");

  private static final List<String> OTHER_ADMIN_ONLY = List.of(
      "GET /api/v1/settings/bank-passwords", "GET /api/v1/settings/bank-passwords/status",
      "GET /api/v1/settings/bank-passwords/templates", "POST /api/v1/settings/bank-passwords",
      "PATCH /api/v1/settings/bank-passwords/x", "DELETE /api/v1/settings/bank-passwords/x",
      "POST /api/v1/settings/bank-passwords/rotate-keys", "GET /api/v1/admin/users",
      "PATCH /api/v1/admin/users/x/role", "GET /api/v1/mailbox/status", "GET /api/v1/settings/rules",
      "GET /api/v1/settings/export", "GET /api/v1/import/batches", "GET /api/v1/tags");

  private static final List<String> ADMIN_READABLE = List.of(
      "/api/v1/admin/users", SC + "/overview", SC + "/household-preferences", SC + "/members", SC + "/accounts",
      SC + "/rules", SC + "/rules/audit", SC + "/diagnostics", SC + "/security-events",
      SC + "/backup/export", "/api/v1/settings/bank-passwords", "/api/v1/settings/bank-passwords/status",
      "/api/v1/settings/bank-passwords/templates", "/api/v1/mailbox/status", "/api/v1/settings/rules",
      "/api/v1/settings/export", "/api/v1/import/batches", "/api/v1/accounts/overview");

  private MvcResult send(String verbAndPath, MockHttpSession session) throws Exception {
    String[] parts = verbAndPath.split(" ", 2);
    HttpMethod method = HttpMethod.valueOf(parts[0]);
    Object body = method == HttpMethod.GET || method == HttpMethod.DELETE ? null : Map.of();
    return call(request(method, parts[1]), session, body);
  }

  @Test
  void aUserIsForbiddenOnEverySettingsCenterAndOtherAdminEndpoint() throws Exception {
    MockHttpSession user = newActor().session();
    for (String route : SETTINGS_CENTER) {
      assertThat(code(send(route, user))).as("USER %s", route).isEqualTo(403);
    }
    for (String route : OTHER_ADMIN_ONLY) {
      assertThat(code(send(route, user))).as("USER %s", route).isEqualTo(403);
    }
  }

  @Test
  void removedGlobalPreferenceEndpointsAreForbiddenForUsersAndGoneForAdmins() throws Exception {
    MockHttpSession user = newActor().session();
    MockHttpSession admin = newAdmin().session();
    for (String route : REMOVED_GLOBAL) {
      assertThat(code(send(route, user))).as("USER %s", route).isEqualTo(403);
      assertThat(code(send(route, admin))).as("ADMIN %s", route).isIn(404, 405);
    }
  }

  @Test
  void anAdminKeepsEveryAdminEndpointAndAlsoOwnsPersonalSettings() throws Exception {
    Actor admin = newAdmin();
    List<String> failing = new ArrayList<>();
    for (String url : ADMIN_READABLE) {
      int status = code(fetch(url, admin.session()));
      if (status < 200 || status > 299) {
        failing.add(url + " -> " + status);
      }
    }
    assertThat(failing).as("admin GETs that did not return 2xx").isEmpty();
    for (String url : ME_GET_PATHS) {
      assertThat(code(fetch(url, admin.session()))).as("ADMIN GET %s", url).isEqualTo(200);
    }
    assertThat(code(patchMe("profile", admin.session(), Map.of("name", "Admin Self")))).isEqualTo(200);
    assertThat(code(patchMe("preferences", admin.session(), Map.of("theme", "light")))).isEqualTo(200);
    assertThat(code(patchMe("notification-preferences/SECURITY_EVENT", admin.session(), Map.of("enabled", false))))
        .isEqualTo(200);
    assertThat(fetchData("/api/v1/me/profile", admin.session()).get("role").asText()).isEqualTo("ADMIN");
  }

  /** Kept separate: the storage overview currently fails on PostgreSQL for a reason unrelated to authorization. */
  @Test
  void anAdminCanReadTheStorageOverview() throws Exception {
    MvcResult result = fetch(SC + "/storage", newAdmin().session());
    assertThat(code(result)).as("ADMIN GET %s/storage", SC).isBetween(200, 299);
  }

  @Test
  void anAdminCanStillManageUsersAndTheirPersonalDataStaysOutOfTheListing() throws Exception {
    Actor admin = newAdmin();
    Actor user = newActor();
    saveDistinctiveData(user, "Listed-User");
    String listing = text(fetch("/api/v1/admin/users", admin.session()));
    assertThat(listing).contains(user.email()).doesNotContain(THRESHOLD, "America/New_York", "$2a$", "passwordHash",
        "password_hash");
    assertThat(code(patchRoleAs(admin, user.id(), "ADMIN"))).isEqualTo(200);
    assertThat(code(patchRoleAs(admin, user.id(), "USER"))).isEqualTo(200);
  }

  private MvcResult patchRoleAs(Actor admin, String userId, String role) throws Exception {
    return patchRole(admin.session(), userId, role);
  }

  @Test
  void anonymousCallersGet401OnEveryMeEndpoint() throws Exception {
    List<String> routes = List.of(
        "GET /api/v1/me/profile", "PATCH /api/v1/me/profile", "GET /api/v1/me/preferences",
        "PATCH /api/v1/me/preferences", "POST /api/v1/me/preferences/reset",
        "GET /api/v1/me/notification-preferences", "PATCH /api/v1/me/notification-preferences/LARGE_TRANSACTION",
        "POST /api/v1/me/password/change", "GET /api/v1/me/security-activity", "GET /api/v1/me/sessions",
        "DELETE /api/v1/me/sessions/" + "0".repeat(32));
    for (String route : routes) {
      MvcResult result = send(route, null);
      assertThat(code(result)).as("anonymous %s", route).isEqualTo(401);
      assertThat(text(result)).doesNotContain("passwordHash", "$2a$");
    }
  }
}
