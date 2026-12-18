package com.financetracker.ai.dto.me;

import com.financetracker.ai.domain.entity.User;
import java.time.LocalDateTime;

/** The caller's own profile. Never carries credentials; email and role are read-only. */
public record ProfileDto(
    String id,
    String name,
    String email,
    String role,
    String status,
    LocalDateTime createdAt,
    LocalDateTime lastLoginAt
) {
  /** Single account state today; kept in the contract so a future suspended state is not a breaking change. */
  public static final String STATUS_ACTIVE = "ACTIVE";

  public static ProfileDto of(User user) {
    return new ProfileDto(user.getId(), user.getName(), user.getEmail(), user.getRole(),
        STATUS_ACTIVE, user.getCreatedAt(), user.getLastLoginAt());
  }
}
