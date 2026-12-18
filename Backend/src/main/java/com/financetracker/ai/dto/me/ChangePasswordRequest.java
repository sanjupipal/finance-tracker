package com.financetracker.ai.dto.me;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/** Passwords are deliberately excluded from toString so they can never reach a log line. */
public record ChangePasswordRequest(
    @NotBlank(message = "Current password is required") @Size(max = 128) String currentPassword,
    @NotBlank(message = "New password is required") @Size(max = 128) String newPassword,
    @NotBlank(message = "Password confirmation is required") @Size(max = 128) String confirmPassword
) {
  @Override
  public String toString() {
    return "ChangePasswordRequest[redacted]";
  }
}
