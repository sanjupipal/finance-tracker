package com.financetracker.ai.service.me;

import com.financetracker.ai.domain.entity.UserSecurityEvent;
import com.financetracker.ai.dto.me.SecurityActivityDto;
import com.financetracker.ai.repository.jpa.UserSecurityEventRepository;
import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Per-user security history (login, password, session and role events). Entries carry no IP address,
 * user agent or secret. Recording runs in its own transaction and never throws, so an audit failure
 * cannot break a login, a logout or a failed-login response, and a rolled-back caller keeps its entry.
 */
@Service
public class UserSecurityEventService {

  public static final String LOGIN_SUCCESS = "LOGIN_SUCCESS";
  public static final String LOGIN_FAILED = "LOGIN_FAILED";
  public static final String LOGOUT = "LOGOUT";
  public static final String PASSWORD_CHANGED = "PASSWORD_CHANGED";
  public static final String PASSWORD_CHANGE_FAILED = "PASSWORD_CHANGE_FAILED";
  public static final String PROFILE_UPDATED = "PROFILE_UPDATED";
  public static final String SESSION_REVOKED = "SESSION_REVOKED";
  public static final String ROLE_CHANGED = "ROLE_CHANGED";

  public static final String SUCCESS = "SUCCESS";
  public static final String FAILURE = "FAILURE";

  public static final int RETENTION_DAYS = 90;
  public static final int DEFAULT_LIMIT = 50;
  public static final int MAX_LIMIT = 100;

  private static final Logger log = LoggerFactory.getLogger(UserSecurityEventService.class);

  private final UserSecurityEventRepository repository;
  private final TransactionTemplate requiresNew;

  public UserSecurityEventService(UserSecurityEventRepository repository, PlatformTransactionManager txManager) {
    this.repository = repository;
    this.requiresNew = new TransactionTemplate(txManager);
    this.requiresNew.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
  }

  /** Best-effort write; failures are logged without user data and swallowed. */
  public void record(String userId, String eventType, String outcome) {
    if (userId == null || userId.isBlank()) {
      return;
    }
    try {
      requiresNew.executeWithoutResult(status -> repository.save(
          new UserSecurityEvent(UUID.randomUUID().toString(), userId, eventType, outcome)));
    } catch (RuntimeException e) {
      log.warn("Unable to persist user security event {}: {}", eventType, e.getClass().getSimpleName());
      return;
    }
    purgeExpired(userId);
  }

  /**
   * Opportunistic retention (the app has no scheduler): each write trims that user's entries older than
   * {@value #RETENTION_DAYS} days via the (user_id, created_at) index. Best-effort and kept apart from the
   * insert so a failed trim can never lose the event just recorded.
   */
  private void purgeExpired(String userId) {
    try {
      // Own transaction: never join (or clear) the caller's persistence context.
      requiresNew.executeWithoutResult(status ->
          repository.deleteByUserIdOlderThan(userId, LocalDateTime.now().minusDays(RETENTION_DAYS)));
    } catch (RuntimeException e) {
      log.warn("Unable to trim old user security events: {}", e.getClass().getSimpleName());
    }
  }

  /** Newest first; {@code limit} is bounded to 1..{@value #MAX_LIMIT}. */
  public List<SecurityActivityDto> list(String userId, int limit) {
    int size = Math.max(1, Math.min(MAX_LIMIT, limit));
    return repository.findByUserIdOrderByCreatedAtDesc(userId, PageRequest.of(0, size)).stream()
        .map(SecurityActivityDto::of).toList();
  }
}
