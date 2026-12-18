package com.financetracker.ai.service.me;

import com.financetracker.ai.domain.entity.User;
import com.financetracker.ai.dto.me.ProfileDto;
import com.financetracker.ai.exception.ApiException;
import com.financetracker.ai.repository.jpa.UserRepository;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** The caller's own profile. Email and role are read-only here by design. */
@Service
public class MeProfileService {

  static final int MAX_NAME_LENGTH = 100;

  private final UserRepository userRepository;
  private final UserSecurityEventService events;

  public MeProfileService(UserRepository userRepository, UserSecurityEventService events) {
    this.userRepository = userRepository;
    this.events = events;
  }

  @Transactional(readOnly = true)
  public ProfileDto get(String userId) {
    return ProfileDto.of(load(userId));
  }

  @Transactional
  public ProfileDto updateName(String userId, String rawName) {
    String name = rawName == null ? "" : rawName.trim();
    if (name.isEmpty() || name.length() > MAX_NAME_LENGTH) {
      throw new ApiException(HttpStatus.BAD_REQUEST, "Name must be 1-100 characters");
    }
    User user = load(userId);
    user.setName(name);
    User saved = userRepository.save(user);
    events.record(userId, UserSecurityEventService.PROFILE_UPDATED, UserSecurityEventService.SUCCESS);
    return ProfileDto.of(saved);
  }

  private User load(String userId) {
    return userRepository.findById(userId)
        .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Profile not found"));
  }
}
