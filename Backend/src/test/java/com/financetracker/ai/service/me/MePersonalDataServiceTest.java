package com.financetracker.ai.service.me;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.financetracker.ai.dto.me.NotificationPreferenceDto;
import com.financetracker.ai.dto.me.PreferencesDto;
import com.financetracker.ai.exception.ApiException;
import com.financetracker.ai.test.support.PostgreSQLTestSupport;
import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;

/** Lazy per-user creation, role filtering, isolation and idempotency of personal preferences/alerts. */
@SpringBootTest(properties = {
    "app.ai.provider=none",
    "app.token-encryption.key=unit-test-token-key-material-32chars!",
    "app.document-password.key=unit-test-doc-key-material-32chars!!!"
})
class MePersonalDataServiceTest extends PostgreSQLTestSupport {

  @Autowired private MePreferencesService preferences;
  @Autowired private MeNotificationService notifications;
  @Autowired private JdbcTemplate jdbc;

  private String newUser(String role) {
    String id = UUID.randomUUID().toString();
    jdbc.update("INSERT INTO users (id, name, email, password_hash, role) VALUES (?, ?, ?, ?, ?)",
        id, "Person " + role, id + "@example.test", "not-a-real-hash", role);
    return id;
  }

  private static List<String> keys(List<NotificationPreferenceDto> list) {
    return list.stream().map(NotificationPreferenceDto::alertKey).toList();
  }

  @Test
  void firstReadCreatesCallerRowFromEntityDefaultsNotFromAnotherUser() {
    String admin = newUser("ADMIN");
    String user = newUser("USER");
    preferences.patch(admin, PatchFactory.prefs(Map.of("theme", "dark", "defaultCurrency", "USD")));

    PreferencesDto fresh = preferences.get(user);

    assertThat(fresh.theme()).isEqualTo("system");
    assertThat(fresh.defaultCurrency()).isEqualTo("INR");
    assertThat(jdbc.queryForObject("SELECT count(*) FROM user_preferences WHERE user_id = ?", Integer.class, user))
        .isEqualTo(1);
    assertThat(preferences.get(admin).theme()).isEqualTo("dark");
  }

  @Test
  void patchPersistsAndIsIsolatedPerUserAndResetOnlyAffectsCaller() {
    String a = newUser("USER");
    String b = newUser("USER");
    preferences.patch(a, PatchFactory.prefs(Map.of("theme", "dark", "decimalPrecision", 0)));
    preferences.patch(b, PatchFactory.prefs(Map.of("theme", "light")));

    assertThat(preferences.get(a).theme()).isEqualTo("dark");
    assertThat(preferences.get(a).decimalPrecision()).isZero();
    assertThat(preferences.get(b).theme()).isEqualTo("light");

    preferences.reset(a);
    assertThat(preferences.get(a).theme()).isEqualTo("system");
    assertThat(preferences.get(b).theme()).isEqualTo("light");
  }

  @Test
  void invalidTimezoneIsRejectedAndNothingIsStored() {
    String a = newUser("USER");
    assertThatThrownBy(() -> preferences.patch(a,
        PatchFactory.prefs(Map.of("theme", "dark", "timezone", "Nowhere/Land"))))
        .isInstanceOf(ApiException.class).extracting("httpStatus").isEqualTo(HttpStatus.BAD_REQUEST);
    assertThat(preferences.get(a).theme()).isEqualTo("system");
  }

  @Test
  void concurrentFirstReadsDoNotFailAndCreateExactlyOneRow() throws Exception {
    String user = newUser("USER");
    ExecutorService pool = Executors.newFixedThreadPool(6);
    try {
      List<Callable<Object>> calls = new ArrayList<>();
      for (int i = 0; i < 6; i++) {
        calls.add(() -> {
          preferences.get(user);
          return notifications.list(user).size();
        });
      }
      for (Future<Object> f : pool.invokeAll(calls)) {
        assertThat(f.get()).isEqualTo(11);
      }
    } finally {
      pool.shutdownNow();
    }
    assertThat(jdbc.queryForObject("SELECT count(*) FROM user_preferences WHERE user_id = ?", Integer.class, user))
        .isEqualTo(1);
    assertThat(jdbc.queryForObject("SELECT count(*) FROM notification_preferences WHERE user_id = ?",
        Integer.class, user)).isEqualTo(11);
  }

  @Test
  void userSeesOnlyFinancialAlertsAndAdminSeesSystemToo() {
    List<NotificationPreferenceDto> forUser = notifications.list(newUser("USER"));
    List<NotificationPreferenceDto> forAdmin = notifications.list(newUser("ADMIN"));

    assertThat(forUser).hasSize(11).allMatch(n -> "FINANCIAL".equals(n.category()));
    assertThat(forAdmin).hasSize(18);
    assertThat(forAdmin).filteredOn(n -> "SYSTEM".equals(n.category())).hasSize(7);
  }

  @Test
  void userCannotSeeOrEditSystemAlertsAndUnknownKeysAre404() {
    String user = newUser("USER");
    notifications.list(user);
    for (String key : List.of("GMAIL_TOKEN_EXPIRED", "SECURITY_EVENT", "NO_SUCH_KEY")) {
      assertThatThrownBy(() -> notifications.update(user, key,
          PatchFactory.notif(Map.of("enabled", false))))
          .isInstanceOf(ApiException.class).extracting("httpStatus").isEqualTo(HttpStatus.NOT_FOUND);
    }
    assertThat(jdbc.queryForObject(
        "SELECT count(*) FROM notification_preferences WHERE user_id = ? AND category = 'SYSTEM'",
        Integer.class, user)).isZero();
  }

  @Test
  void demotedAdminStopsSeeingSystemAlertsButKeepsFinancialSettings() {
    String admin = newUser("ADMIN");
    assertThat(notifications.list(admin)).hasSize(18);
    notifications.update(admin, "LARGE_TRANSACTION", PatchFactory.notif(Map.of("enabled", false)));

    jdbc.update("UPDATE users SET role = 'USER' WHERE id = ?", admin);

    List<NotificationPreferenceDto> after = notifications.list(admin);
    assertThat(after).hasSize(11).allMatch(n -> "FINANCIAL".equals(n.category()));
    assertThat(after).filteredOn(n -> "LARGE_TRANSACTION".equals(n.alertKey()))
        .singleElement().satisfies(n -> assertThat(n.enabled()).isFalse());
    assertThatThrownBy(() -> notifications.update(admin, "SECURITY_EVENT",
        PatchFactory.notif(Map.of("enabled", false)))).isInstanceOf(ApiException.class);
  }

  @Test
  void updatesAreIsolatedPerUserAndLazyCreationIsIdempotent() {
    String a = newUser("USER");
    String b = newUser("USER");
    notifications.update(a, "LARGE_TRANSACTION", PatchFactory.notif(Map.of(
        "enabled", false, "thresholdValue", new BigDecimal("40000.50"), "frequency", "WEEKLY",
        "quietHoursStart", "22:00", "quietHoursEnd", "07:00")));
    notifications.list(a);
    notifications.list(a);

    NotificationPreferenceDto mine = notifications.list(a).stream()
        .filter(n -> n.alertKey().equals("LARGE_TRANSACTION")).findFirst().orElseThrow();
    NotificationPreferenceDto theirs = notifications.list(b).stream()
        .filter(n -> n.alertKey().equals("LARGE_TRANSACTION")).findFirst().orElseThrow();
    assertThat(mine.enabled()).isFalse();
    assertThat(mine.thresholdValue()).isEqualByComparingTo("40000.50");
    assertThat(mine.frequency()).isEqualTo("WEEKLY");
    assertThat(mine.quietHoursStart()).isEqualTo("22:00");
    assertThat(theirs.enabled()).isTrue();
    assertThat(theirs.thresholdValue()).isEqualByComparingTo("25000.00");
    assertThat(jdbc.queryForObject("SELECT count(*) FROM notification_preferences WHERE user_id = ?",
        Integer.class, a)).isEqualTo(11);

    // The template catalogue is never modified by a user's edits.
    assertThat(jdbc.queryForObject(
        "SELECT enabled FROM notification_preferences WHERE user_id IS NULL AND alert_key = 'LARGE_TRANSACTION'",
        Boolean.class)).isTrue();

    notifications.update(a, "LARGE_TRANSACTION", PatchFactory.notif(Map.of("quietHoursStart", "")));
    assertThat(notifications.list(a).stream().filter(n -> n.alertKey().equals("LARGE_TRANSACTION"))
        .findFirst().orElseThrow().quietHoursStart()).isNull();
  }

  @Test
  void thresholdOnAnAlertWithoutThresholdIsRejected() {
    String user = newUser("USER");
    assertThatThrownBy(() -> notifications.update(user, "INCOME_RECEIVED",
        PatchFactory.notif(Map.of("thresholdValue", 10))))
        .isInstanceOf(ApiException.class).extracting("httpStatus").isEqualTo(HttpStatus.BAD_REQUEST);
  }
}
