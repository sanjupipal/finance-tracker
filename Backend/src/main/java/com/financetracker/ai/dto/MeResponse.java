package com.financetracker.ai.dto;

import com.financetracker.ai.domain.entity.User;

public record MeResponse(
  String id,
  String name,
  String email,
  String role
) {
  public static MeResponse of(User user) {
    return new MeResponse(user.getId(), user.getName(), user.getEmail(), user.getRole());
  }
}