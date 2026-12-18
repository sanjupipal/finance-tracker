package com.financetracker.ai.dto.me;

import com.financetracker.ai.domain.entity.UserSecurityEvent;
import java.time.LocalDateTime;

/** One entry of the caller's own security history. No IP address, user agent or secret is stored or exposed. */
public record SecurityActivityDto(String id, String eventType, String outcome, LocalDateTime createdAt) {
  public static SecurityActivityDto of(UserSecurityEvent event) {
    return new SecurityActivityDto(event.getId(), event.getEventType(), event.getOutcome(), event.getCreatedAt());
  }
}
