package com.financetracker.ai.service;

import com.financetracker.ai.domain.entity.User;
import com.financetracker.ai.dto.AuthResponse;
import com.financetracker.ai.dto.LoginRequest;
import com.financetracker.ai.dto.MeResponse;
import com.financetracker.ai.dto.RegisterRequest;
import com.financetracker.ai.exception.ApiException;
import com.financetracker.ai.repository.jpa.UserRepository;
import com.financetracker.ai.service.me.UserSecurityEventService;
import java.util.regex.Pattern;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class AuthService {

  private static final Logger log = LoggerFactory.getLogger(AuthService.class);
  private static final Pattern HAS_LETTER = Pattern.compile("[A-Za-z]");
  private static final Pattern HAS_DIGIT = Pattern.compile("\\d");
  private final UserRepository userRepository;
  private final PasswordEncoder passwordEncoder;
  private final UserSecurityEventService securityEvents;
  /** Real hash of a random value, checked for unknown emails so response timing does not leak existence. */
  private final String dummyHash;

  public AuthService(UserRepository userRepository, PasswordEncoder passwordEncoder,
      UserSecurityEventService securityEvents) {
    this.userRepository = userRepository;
    this.passwordEncoder = passwordEncoder;
    this.securityEvents = securityEvents;
    this.dummyHash = passwordEncoder.encode(java.util.UUID.randomUUID().toString());
  }

  @Transactional
  public AuthResponse register(RegisterRequest request) {
    String name = request.name() == null ? "" : request.name().trim();
    if (name.isEmpty() || name.length() > 100) {
      throw new ApiException(HttpStatus.BAD_REQUEST, "Name must be 1-100 characters");
    }
    if (!request.password().equals(request.confirmPassword())) {
      throw new ApiException(HttpStatus.BAD_REQUEST, "Password confirmation does not match");
    }
    validatePasswordPolicy(request.password());

    String normalizedEmail = request.email().trim().toLowerCase();
    if (userRepository.existsByEmailNormalized(normalizedEmail)) {
      throw new ApiException(HttpStatus.CONFLICT, "Email already registered");
    }

    User user = new User();
    user.setName(name);
    user.setEmail(normalizedEmail);
    user.setPasswordHash(passwordEncoder.encode(request.password()));
    // Public registration always creates USER. ADMIN is granted only by the admin mechanisms.
    user.setRole("USER");

    User savedUser;
    try {
      savedUser = userRepository.saveAndFlush(user);
    } catch (DataIntegrityViolationException race) {
      throw new ApiException(HttpStatus.CONFLICT, "Email already registered");
    }
    log.info("User registered: id={}", savedUser.getId());
    return AuthResponse.of(savedUser, "Registration successful");
  }

  // Not @Transactional: the security event opens its own transaction, so an outer one here would hold a
  // second pool connection (and a password hash check would hold it for no reason).
  public AuthResponse login(LoginRequest request) {
    String normalizedEmail = request.email().trim().toLowerCase();
    User user = userRepository.findByEmailNormalized(normalizedEmail).orElse(null);
    String hash = user != null ? user.getPasswordHash() : dummyHash;
    boolean matches = passwordEncoder.matches(request.password(), hash);
    if (user == null || !matches) {
      log.warn("Failed login attempt");
      if (user != null) {
        // Only for emails that resolve to an account, so the history never reveals which emails exist.
        securityEvents.record(user.getId(), UserSecurityEventService.LOGIN_FAILED,
            UserSecurityEventService.FAILURE);
      }
      throw new ApiException(HttpStatus.UNAUTHORIZED, "Invalid email or password");
    }
    java.time.LocalDateTime now = java.time.LocalDateTime.now();
    userRepository.updateLastLoginAt(user.getId(), now);
    user.setLastLoginAt(now);
    securityEvents.record(user.getId(), UserSecurityEventService.LOGIN_SUCCESS, UserSecurityEventService.SUCCESS);
    log.info("User logged in: id={}", user.getId());
    return AuthResponse.of(user, "Login successful");
  }

  @Transactional(readOnly = true)
  public MeResponse currentUser(String userId) {
    User user = userRepository.findById(userId)
        .orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED, "Session is no longer valid"));
    return MeResponse.of(user);
  }

  /** Minimum 8 characters with at least one letter and one digit; rejects whitespace-only. */
  public static void validatePasswordPolicy(String password) {
    if (password == null || password.length() < 8 || password.length() > 128) {
      throw new ApiException(HttpStatus.BAD_REQUEST, "Password must be 8-128 characters");
    }
    if (!HAS_LETTER.matcher(password).find() || !HAS_DIGIT.matcher(password).find()) {
      throw new ApiException(HttpStatus.BAD_REQUEST, "Password must contain a letter and a digit");
    }
  }
}
