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
import org.springframework.transaction.annotation.Transactional;

@Service
public class AdminUserService {

  private static final Logger log = LoggerFactory.getLogger(AdminUserService.class);

  private final UserRepository userRepository;
  private final UserSecurityEventService securityEvents;

  public AdminUserService(UserRepository userRepository, UserSecurityEventService securityEvents) {
    this.userRepository = userRepository;
    this.securityEvents = securityEvents;
  }

  @Transactional(readOnly = true)
  public List<AdminUserResponse> listUsers() {
    return userRepository.findAll().stream().map(AdminUserResponse::of).toList();
  }

  @Transactional
  public AdminUserResponse changeRole(String actorId, String targetId, String newRole) {
    User target = userRepository.findById(targetId)
        .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "User not found"));
    if (newRole.equals(target.getRole())) {
      return AdminUserResponse.of(target);
    }
    if ("USER".equals(newRole) && "ADMIN".equals(target.getRole())
        && userRepository.countByRole("ADMIN") <= 1) {
      throw new ApiException(HttpStatus.CONFLICT, "Cannot demote the last administrator");
    }
    if (actorId.equals(targetId) && "USER".equals(newRole)) {
      throw new ApiException(HttpStatus.CONFLICT, "Administrators cannot remove their own admin role");
    }
    target.setRole(newRole);
    User saved = userRepository.save(target);
    // Written to the affected user's own history (not the acting admin's).
    securityEvents.record(targetId, UserSecurityEventService.ROLE_CHANGED, UserSecurityEventService.SUCCESS);
    log.info("Role changed: target={} newRole={} by={}", targetId, newRole, actorId);
    return AdminUserResponse.of(saved);
  }
}
