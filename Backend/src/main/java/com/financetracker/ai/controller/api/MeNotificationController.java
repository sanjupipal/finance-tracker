package com.financetracker.ai.controller.api;

import com.financetracker.ai.config.CurrentUser;
import com.financetracker.ai.dto.me.NotificationPreferenceDto;
import com.financetracker.ai.dto.me.NotificationPreferencePatch;
import com.financetracker.ai.service.me.MeNotificationService;
import jakarta.validation.Valid;
import java.util.List;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** The caller's own alert rules (SYSTEM alerts are visible to ADMIN only). */
@RestController
@RequestMapping("/api/v1/me/notification-preferences")
public class MeNotificationController {

  private final MeNotificationService notificationService;

  public MeNotificationController(MeNotificationService notificationService) {
    this.notificationService = notificationService;
  }

  @GetMapping
  public List<NotificationPreferenceDto> list() {
    return notificationService.list(CurrentUser.requireUserId());
  }

  @PatchMapping("/{alertKey}")
  public NotificationPreferenceDto update(@PathVariable String alertKey,
      @Valid @RequestBody NotificationPreferencePatch patch) {
    return notificationService.update(CurrentUser.requireUserId(), alertKey, patch);
  }
}
