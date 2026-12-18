package com.financetracker.ai.service.me;

import com.financetracker.ai.domain.entity.User;
import com.financetracker.ai.dto.me.ChangePasswordRequest;
import com.financetracker.ai.exception.ApiException;
import com.financetracker.ai.repository.jpa.UserRepository;
import com.financetracker.ai.service.AuthService;
import com.financetracker.ai.service.LoginAttemptService;
import java.time.LocalDateTime;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;

/**
 * Self-service password change. Deliberately not transactional at method level: the throttle counter and
 * the failure event must survive the {@link ApiException} thrown for a wrong password, and the final save
 * is its own short transaction. Passwords are never logged.
 *
 * <p>A wrong current password is HTTP 400, never 401: the SPA treats a 401 on a non-auth URL as an expired
 * session and would sign the user out.</p>
 */
@Service
public class MePasswordService {

  static final String THROTTLE_PREFIX = "pwd-change:";

  private static final Logger log = LoggerFactory.getLogger(MePasswordService.class);

  private final UserRepository userRepository;
  private final PasswordEncoder passwordEncoder;
  private final LoginAttemptService attempts;
  private final MeSessionService sessions;
  private final UserSecurityEventService events;

  public MePasswordService(UserRepository userRepository, PasswordEncoder passwordEncoder,
      LoginAttemptService attempts, MeSessionService sessions, UserSecurityEventService events) {
    this.userRepository = userRepository;
    this.passwordEncoder = passwordEncoder;
    this.attempts = attempts;
    this.sessions = sessions;
    this.events = events;
  }

  public void change(String userId, String currentSessionId, ChangePasswordRequest request) {
    String key = THROTTLE_PREFIX + userId;
    // Count the attempt before the slow BCrypt check so parallel requests cannot all slip past the limit.
    if (!attempts.registerAttempt(key)) {
      throw new ApiException(HttpStatus.TOO_MANY_REQUESTS,
          "Too many failed attempts. Try again later.");
    }
    User user = userRepository.findById(userId)
        .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Account not found"));
    if (!passwordEncoder.matches(request.currentPassword(), user.getPasswordHash())) {
      events.record(userId, UserSecurityEventService.PASSWORD_CHANGE_FAILED, UserSecurityEventService.FAILURE);
      throw new ApiException(HttpStatus.BAD_REQUEST, "Current password is incorrect.");
    }
    attempts.reset(key);
    if (!request.newPassword().equals(request.confirmPassword())) {
      throw new ApiException(HttpStatus.BAD_REQUEST, "Password confirmation does not match");
    }
    AuthService.validatePasswordPolicy(request.newPassword());
    if (passwordEncoder.matches(request.newPassword(), user.getPasswordHash())) {
      throw new ApiException(HttpStatus.BAD_REQUEST, "New password must be different from the current password");
    }
    String newHash = passwordEncoder.encode(request.newPassword());
    if (userRepository.updatePasswordHash(userId, newHash, LocalDateTime.now()) != 1) {
      throw new ApiException(HttpStatus.NOT_FOUND, "Account not found");
    }
    events.record(userId, UserSecurityEventService.PASSWORD_CHANGED, UserSecurityEventService.SUCCESS);
    try {
      int revoked = sessions.revokeOthers(userId, currentSessionId);
      log.info("Password changed: userId={} otherSessionsRevoked={}", userId, revoked);
    } catch (RuntimeException e) {
      // The password did change; report success but make the incomplete revocation visible to operators.
      log.error("Password changed but revoking other sessions failed: userId={} cause={}",
          userId, e.getClass().getSimpleName());
    }
  }
}
