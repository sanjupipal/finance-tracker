package com.financetracker.ai.service.me;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.financetracker.ai.domain.entity.UserPreference;
import com.financetracker.ai.dto.me.PreferencesPatch;
import com.financetracker.ai.exception.ApiException;
import jakarta.validation.Validation;
import jakarta.validation.Validator;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.MethodSource;
import org.springframework.http.HttpStatus;

class PreferencesValidationTest {

  private static final Validator VALIDATOR = Validation.buildDefaultValidatorFactory().getValidator();

  static List<Map<String, Object>> invalidPatches() {
    return List.of(
        Map.of("theme", "neon"),
        Map.of("theme", "DARK"),
        Map.of("layoutDensity", "huge"),
        Map.of("dateFormat", "YYYY/MM/DD"),
        Map.of("currencyDisplayStyle", "NAME"),
        Map.of("decimalPrecision", 5),
        Map.of("decimalPrecision", -1),
        Map.of("financialYearStartMonth", 0),
        Map.of("financialYearStartMonth", 13),
        Map.of("monthlyReportingStartDay", 29),
        Map.of("monthlyReportingStartDay", 0),
        Map.of("country", "in"),
        Map.of("country", "IND"),
        Map.of("defaultTxDateRange", "7D"),
        Map.of("chartStyle", "PIE"),
        Map.of("defaultLandingPage", "//evil.example"),
        Map.of("defaultLandingPage", "https://evil.example"),
        Map.of("defaultLandingPage", "ledger"),
        Map.of("defaultLandingPage", "/\\evil"),
        Map.of("defaultCurrency", "usd"),
        Map.of("timeFormat", "36H"));
  }

  @ParameterizedTest
  @MethodSource("invalidPatches")
  void rejectsInvalidValuesInsteadOfClamping(Map<String, Object> fields) {
    PreferencesPatch patch = PatchFactory.prefs(fields);
    assertThat(VALIDATOR.validate(patch)).as("bean validation of %s", fields).isNotEmpty();
  }

  @Test
  void acceptsEverythingTheCurrentUiOffers() {
    PreferencesPatch patch = PatchFactory.prefs(Map.ofEntries(
        Map.entry("theme", "system"), Map.entry("layoutDensity", "compact"),
        Map.entry("dateFormat", "MM/DD/YYYY"), Map.entry("defaultCurrency", "EUR"),
        Map.entry("currencyDisplayStyle", "CODE"), Map.entry("decimalPrecision", 3),
        Map.entry("financialYearStartMonth", 7), Map.entry("monthlyReportingStartDay", 28),
        Map.entry("country", "SG"), Map.entry("timezone", "America/New_York"),
        Map.entry("defaultTxDateRange", "FY"), Map.entry("chartStyle", "AREA"),
        Map.entry("defaultLandingPage", "/ledger")));
    assertThat(VALIDATOR.validate(patch)).isEmpty();
    PreferencesMapper.validate(patch);
  }

  @Test
  void rejectsUnknownTimezoneAndNonIsoCurrency() {
    assertThatThrownBy(() -> PreferencesMapper.validate(PatchFactory.prefs(Map.of("timezone", "Mars/Olympus"))))
        .isInstanceOf(ApiException.class).extracting("httpStatus").isEqualTo(HttpStatus.BAD_REQUEST);
    assertThatThrownBy(() -> PreferencesMapper.validate(PatchFactory.prefs(Map.of("timezone", "+05:00"))))
        .isInstanceOf(ApiException.class);
    assertThatThrownBy(() -> PreferencesMapper.validate(PatchFactory.prefs(Map.of("defaultCurrency", "ZZZ"))))
        .isInstanceOf(ApiException.class).extracting("httpStatus").isEqualTo(HttpStatus.BAD_REQUEST);
  }

  @Test
  void rejectedPatchChangesNothing() {
    UserPreference row = UserPreference.forUser("u1");
    assertThatThrownBy(() -> PreferencesMapper.apply(
        PatchFactory.prefs(Map.of("theme", "dark", "timezone", "Mars/Olympus")), row))
        .isInstanceOf(ApiException.class);
    assertThat(row.getTheme()).isEqualTo("system");
  }

  @Test
  void partialPatchOnlyTouchesSuppliedFieldsAndIgnoresIdentityFields() {
    UserPreference row = UserPreference.forUser("owner-1");
    String originalId = row.getId();
    PreferencesPatch patch = PatchFactory.prefs(Map.of(
        "theme", "dark", "highContrast", true,
        "userId", "attacker", "id", "DEFAULT", "role", "ADMIN", "email", "x@evil.test"));

    PreferencesMapper.apply(patch, row);

    assertThat(row.getTheme()).isEqualTo("dark");
    assertThat(row.isHighContrast()).isTrue();
    assertThat(row.getDefaultCurrency()).isEqualTo("INR");
    assertThat(row.getUserId()).isEqualTo("owner-1");
    assertThat(row.getId()).isEqualTo(originalId);
  }

  @Test
  void stateCanBeClearedWithEmptyString() {
    UserPreference row = UserPreference.forUser("u1");
    PreferencesMapper.apply(PatchFactory.prefs(Map.of("state", "Karnataka")), row);
    assertThat(row.getState()).isEqualTo("Karnataka");
    PreferencesMapper.apply(PatchFactory.prefs(Map.of("state", "")), row);
    assertThat(row.getState()).isNull();
  }

  @Test
  void resetRestoresEntityDefaultsAndKeepsIdentity() {
    UserPreference row = UserPreference.forUser("u1");
    PreferencesMapper.apply(PatchFactory.prefs(Map.of("theme", "dark", "decimalPrecision", 0,
        "defaultCurrency", "USD", "reducedMotion", true)), row);
    PreferencesMapper.resetToDefaults(row);
    assertThat(row.getTheme()).isEqualTo("system");
    assertThat(row.getDecimalPrecision()).isEqualTo(2);
    assertThat(row.getDefaultCurrency()).isEqualTo("INR");
    assertThat(row.isReducedMotion()).isFalse();
    assertThat(row.getUserId()).isEqualTo("u1");
  }
}
