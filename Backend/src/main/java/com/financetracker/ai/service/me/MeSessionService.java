package com.financetracker.ai.service.me;

import com.financetracker.ai.dto.me.SessionDto;
import com.financetracker.ai.exception.ApiException;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.Comparator;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.http.HttpStatus;
import org.springframework.session.FindByIndexNameSessionRepository;
import org.springframework.session.Session;
import org.springframework.stereotype.Service;

/**
 * Lists and revokes the caller's own Spring Session JDBC sessions (principal name = user id). The browser
 * only ever sees an opaque handle derived from the session id by SHA-256, so the real id (the cookie
 * value) can neither be read from the API nor be used as an identifier to revoke somebody else's session:
 * handles are resolved exclusively among the sessions of the authenticated caller.
 */
@Service
public class MeSessionService {

  private static final int HANDLE_BYTES = 16;

  private static final Logger log = LoggerFactory.getLogger(MeSessionService.class);

  private final ObjectProvider<FindByIndexNameSessionRepository<? extends Session>> sessionRepository;
  private final UserSecurityEventService events;

  /**
   * The repository is resolved lazily because the JDBC session store is auto-configured only when Spring
   * Session is enabled (always in production; excluded by the MockMvc test support). Without it there is
   * nothing to list or revoke.
   */
  public MeSessionService(ObjectProvider<FindByIndexNameSessionRepository<? extends Session>> sessionRepository,
      UserSecurityEventService events) {
    this.sessionRepository = sessionRepository;
    this.events = events;
  }

  public List<SessionDto> list(String userId, String currentSessionId) {
    return ownSessions(userId).values().stream()
        .sorted(Comparator.comparing(Session::getLastAccessedTime).reversed())
        .map(s -> new SessionDto(handle(s.getId()), s.getCreationTime(), s.getLastAccessedTime(),
            s.getLastAccessedTime().plus(s.getMaxInactiveInterval()), s.getId().equals(currentSessionId)))
        .toList();
  }

  /** Revokes one of the caller's other sessions. 404 if the handle is not one of the caller's sessions. */
  public void revoke(String userId, String sessionHandle, String currentSessionId) {
    Optional<? extends Session> target = ownSessions(userId).values().stream()
        .filter(s -> handlesEqual(handle(s.getId()), sessionHandle)).findFirst();
    if (target.isEmpty()) {
      throw new ApiException(HttpStatus.NOT_FOUND, "Session not found");
    }
    String id = target.get().getId();
    if (id.equals(currentSessionId)) {
      throw new ApiException(HttpStatus.BAD_REQUEST, "The current session cannot be revoked here; sign out instead");
    }
    repository().deleteById(id);
    events.record(userId, UserSecurityEventService.SESSION_REVOKED, UserSecurityEventService.SUCCESS);
  }

  /** Revokes every session of the user except the one making the request. Returns the number revoked. */
  public int revokeOthers(String userId, String currentSessionId) {
    int revoked = 0;
    for (Session s : ownSessions(userId).values()) {
      if (!s.getId().equals(currentSessionId)) {
        repository().deleteById(s.getId());
        revoked++;
      }
    }
    return revoked;
  }

  private Map<String, ? extends Session> ownSessions(String userId) {
    FindByIndexNameSessionRepository<? extends Session> repository = sessionRepository.getIfAvailable();
    if (repository == null) {
      log.warn("No indexed session repository is configured; session management is unavailable");
      return Map.of();
    }
    return repository.findByPrincipalName(userId);
  }

  private FindByIndexNameSessionRepository<? extends Session> repository() {
    return sessionRepository.getObject();
  }

  /** Hex of the first 16 bytes of SHA-256(sessionId): stable, opaque and not reversible to the cookie value. */
  static String handle(String sessionId) {
    try {
      byte[] digest = MessageDigest.getInstance("SHA-256").digest(sessionId.getBytes(StandardCharsets.UTF_8));
      return HexFormat.of().formatHex(digest, 0, HANDLE_BYTES);
    } catch (NoSuchAlgorithmException e) {
      throw new IllegalStateException("SHA-256 is not available", e);
    }
  }

  private static boolean handlesEqual(String expected, String supplied) {
    return supplied != null && MessageDigest.isEqual(
        expected.getBytes(StandardCharsets.UTF_8), supplied.getBytes(StandardCharsets.UTF_8));
  }
}
