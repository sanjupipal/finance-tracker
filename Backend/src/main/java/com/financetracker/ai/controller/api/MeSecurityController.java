package com.financetracker.ai.controller.api;

import com.financetracker.ai.config.CurrentUser;
import com.financetracker.ai.dto.me.ChangePasswordRequest;
import com.financetracker.ai.dto.me.SecurityActivityDto;
import com.financetracker.ai.dto.me.SessionDto;
import com.financetracker.ai.service.me.MePasswordService;
import com.financetracker.ai.service.me.MeSessionService;
import com.financetracker.ai.service.me.UserSecurityEventService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpSession;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** The caller's own password, security history and sessions. */
@RestController
@RequestMapping("/api/v1/me")
public class MeSecurityController {

  private final MePasswordService passwordService;
  private final MeSessionService sessionService;
  private final UserSecurityEventService eventService;

  public MeSecurityController(MePasswordService passwordService, MeSessionService sessionService,
      UserSecurityEventService eventService) {
    this.passwordService = passwordService;
    this.sessionService = sessionService;
    this.eventService = eventService;
  }

  @PostMapping("/password/change")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  public void changePassword(@Valid @RequestBody ChangePasswordRequest request, HttpServletRequest http) {
    passwordService.change(CurrentUser.requireUserId(), currentSessionId(http), request);
  }

  @GetMapping("/security-activity")
  public List<SecurityActivityDto> securityActivity(
      @RequestParam(defaultValue = "" + UserSecurityEventService.DEFAULT_LIMIT)
      @Min(1) @Max(UserSecurityEventService.MAX_LIMIT) int limit) {
    return eventService.list(CurrentUser.requireUserId(), limit);
  }

  @GetMapping("/sessions")
  public List<SessionDto> sessions(HttpServletRequest http) {
    return sessionService.list(CurrentUser.requireUserId(), currentSessionId(http));
  }

  @DeleteMapping("/sessions/{id}")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  public void revokeSession(@PathVariable("id") String handle, HttpServletRequest http) {
    sessionService.revoke(CurrentUser.requireUserId(), handle, currentSessionId(http));
  }

  private static String currentSessionId(HttpServletRequest http) {
    HttpSession session = http.getSession(false);
    return session == null ? null : session.getId();
  }
}
