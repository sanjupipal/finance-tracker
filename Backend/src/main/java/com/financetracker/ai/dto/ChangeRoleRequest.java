package com.financetracker.ai.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;

public record ChangeRoleRequest(
  @NotBlank(message = "Role is required")
  @Pattern(regexp = "USER|ADMIN", message = "Role must be USER or ADMIN")
  String role
) {}
