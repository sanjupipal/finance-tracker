package com.financetracker.ai.dto;

import com.financetracker.ai.domain.entity.User;

public record AuthResponse(
  String id,
  String name,
  String email,
  String role,
  String message
) {
  public static AuthResponse of(User user, String message) {
    return new AuthResponse(user.getId(), user.getName(), user.getEmail(), user.getRole(), message);
  }
}