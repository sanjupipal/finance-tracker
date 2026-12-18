package com.financetracker.ai.controller.api;

import com.financetracker.ai.config.CurrentUser;
import com.financetracker.ai.dto.me.PreferencesDto;
import com.financetracker.ai.dto.me.PreferencesPatch;
import com.financetracker.ai.service.me.MePreferencesService;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** The caller's own display and regional preferences. */
@RestController
@RequestMapping("/api/v1/me/preferences")
public class MePreferencesController {

  private final MePreferencesService preferencesService;

  public MePreferencesController(MePreferencesService preferencesService) {
    this.preferencesService = preferencesService;
  }

  @GetMapping
  public PreferencesDto get() {
    return preferencesService.get(CurrentUser.requireUserId());
  }

  @PatchMapping
  public PreferencesDto patch(@Valid @RequestBody PreferencesPatch patch) {
    return preferencesService.patch(CurrentUser.requireUserId(), patch);
  }

  @PostMapping("/reset")
  public PreferencesDto reset() {
    return preferencesService.reset(CurrentUser.requireUserId());
  }
}
