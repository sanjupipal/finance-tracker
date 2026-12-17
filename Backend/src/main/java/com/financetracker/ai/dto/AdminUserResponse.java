package com.financetracker.ai.dto;

import com.financetracker.ai.domain.entity.User;
import java.time.LocalDateTime;

/** Admin view of an account. Never includes password material. */
public record AdminUserResponse(
  String id,
  String name,
  String email,
  String role,
  LocalDateTime createdAt,
  LocalDateTime lastLoginAt
) {
  public static AdminUserResponse of(User user) {
    return new AdminUserResponse(user.getId(), user.getName(), user.getEmail(), user.getRole(),
        user.getCreatedAt(), user.getLastLoginAt());
  }
}
