package com.financetracker.ai.dto.me;

import com.financetracker.ai.domain.entity.NotificationPreference;
import java.math.BigDecimal;
import java.time.LocalDateTime;

/** One alert rule of the caller. Row ids and owner ids are intentionally not exposed. */
public record NotificationPreferenceDto(
    String alertKey,
    String category,
    String label,
    String description,
    boolean enabled,
    BigDecimal thresholdValue,
    String frequency,
    boolean inAppEnabled,
    boolean emailEnabled,
    String quietHoursStart,
    String quietHoursEnd,
    LocalDateTime updatedAt
) {
  public static NotificationPreferenceDto of(NotificationPreference n) {
    return new NotificationPreferenceDto(n.getAlertKey(), n.getCategory(), n.getLabel(), n.getDescription(),
        n.isEnabled(), n.getThresholdValue(), n.getFrequency(), n.isInAppEnabled(), n.isEmailEnabled(),
        n.getQuietHoursStart(), n.getQuietHoursEnd(), n.getUpdatedAt());
  }
}
