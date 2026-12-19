package com.financetracker.ai.service;

import com.financetracker.ai.domain.entity.User;
import com.financetracker.ai.dto.AdminUserResponse;
import com.financetracker.ai.exception.ApiException;
import com.financetracker.ai.repository.jpa.UserRepository;
import com.financetracker.ai.service.me.UserSecurityEventService;
import java.util.List;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

@Service
public class AdminUserService {

  private static final Logger log = LoggerFactory.getLogger(AdminUserService.class);

  private final UserRepository userRepository;
  private final UserSecurityEventService securityEvents;
  private final TransactionTemplate writeTx;

  public AdminUserService(UserRepository userRepository, UserSecurityEventService securityEvents,
      PlatformTransactionManager txManager) {
    this.userRepository = userRepository;
    this.securityEvents = securityEvents;
    this.writeTx = new TransactionTemplate(txManager);
  }

  @Transactional(readOnly = true)
  public List<AdminUserResponse> listUsers() {
    return userRepository.findAll().stream().map(AdminUserResponse::of).toList();
  }

  // The role change commits before the event is recorded, so one request never needs two connections.
  public AdminUserResponse changeRole(String actorId, String targetId, String newRole) {
    RoleChange change = writeTx.execute(status -> applyRole(actorId, targetId, newRole));
    if (change.changed()) {
      // Written to the affected user's own history (not the acting admin's).
      securityEvents.record(targetId, UserSecurityEventService.ROLE_CHANGED, UserSecurityEventService.SUCCESS);
      log.info("Role changed: target={} newRole={} by={}", targetId, newRole, actorId);
    }
    return change.user();
  }

  private record RoleChange(AdminUserResponse user, boolean changed) {}

  private RoleChange applyRole(String actorId, String targetId, String newRole) {
    User target = userRepository.findById(targetId)
        .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "User not found"));
    if (newRole.equals(target.getRole())) {
      return new RoleChange(AdminUserResponse.of(target), false);
    }
    if ("USER".equals(newRole) && "ADMIN".equals(target.getRole())
        && userRepository.countByRole("ADMIN") <= 1) {
      throw new ApiException(HttpStatus.CONFLICT, "Cannot demote the last administrator");
    }
    if (actorId.equals(targetId) && "USER".equals(newRole)) {
      throw new ApiException(HttpStatus.CONFLICT, "Administrators cannot remove their own admin role");
    }
    target.setRole(newRole);
    return new RoleChange(AdminUserResponse.of(userRepository.save(target)), true);
  }
}
