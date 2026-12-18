package com.financetracker.ai.controller.api;

import com.financetracker.ai.config.CurrentUser;
import com.financetracker.ai.dto.me.ProfileDto;
import com.financetracker.ai.dto.me.UpdateProfileRequest;
import com.financetracker.ai.service.me.MeProfileService;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** The caller's own profile. Identity comes only from the session, never from path, query or body. */
@RestController
@RequestMapping("/api/v1/me/profile")
public class MeProfileController {

  private final MeProfileService profileService;

  public MeProfileController(MeProfileService profileService) {
    this.profileService = profileService;
  }

  @GetMapping
  public ProfileDto get() {
    return profileService.get(CurrentUser.requireUserId());
  }

  @PatchMapping
  public ProfileDto update(@Valid @RequestBody UpdateProfileRequest request) {
    return profileService.updateName(CurrentUser.requireUserId(), request.name());
  }
}
