package com.financetracker.ai.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record AndroidSmsItem(
    @Size(max = 100) String sender,
    @NotBlank(message = "Message body is required")
    @Size(max = 2000, message = "Message body is too long")
    String body,
    String timestamp
) {}
