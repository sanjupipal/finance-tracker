package com.financetracker.ai.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.Size;
import java.util.List;

public record AndroidImportRequest(
    @Size(max = 100) String deviceId,
    @Size(max = 50) String source,
    @NotEmpty(message = "Messages list cannot be empty")
    List<@Valid AndroidSmsItem> messages
) {}
