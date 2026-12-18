package com.financetracker.ai.dto.me;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/** Only the display name is editable; email and role are not accepted here. */
public record UpdateProfileRequest(
    @NotBlank(message = "Name is required") @Size(max = 100, message = "Name must be at most 100 characters")
    String name
) {}
