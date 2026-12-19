package com.financetracker.ai.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.financetracker.ai.domain.entity.User;
import com.financetracker.ai.dto.AuthResponse;
import com.financetracker.ai.dto.LoginRequest;
import com.financetracker.ai.dto.RegisterRequest;
import com.financetracker.ai.exception.ApiException;
import com.financetracker.ai.repository.jpa.UserRepository;
import com.financetracker.ai.service.me.UserSecurityEventService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;

@ExtendWith(MockitoExtension.class)
class AuthServiceTest {

  @Mock private UserRepository userRepository;
  @Mock private UserSecurityEventService securityEvents;

  private final BCryptPasswordEncoder encoder = new BCryptPasswordEncoder(4);
  private AuthService authService;

  @BeforeEach
  void setUp() {
    authService = new AuthService(userRepository, encoder, securityEvents);
  }

  private static RegisterRequest register(String name, String email, String password, String confirm) {
    return new RegisterRequest(name, email, password, confirm);
  }

  private User storedUser(String email, String rawPassword, String role) {
    User u = new User();
    u.setName("John Doe");
    u.setEmail(email);
    u.setPasswordHash(encoder.encode(rawPassword));
    u.setRole(role);
    return u;
  }

  @Test
  void registerCreatesUserRoleWithHashedPassword() {
    when(userRepository.existsByEmailNormalized("john@example.com")).thenReturn(false);
    when(userRepository.saveAndFlush(any(User.class))).thenAnswer(inv -> inv.getArgument(0));

    AuthResponse response = authService.register(
        register(" John Doe ", "John@Example.com", "Secret123", "Secret123"));

    assertThat(response.name()).isEqualTo("John Doe");
    assertThat(response.email()).isEqualTo("john@example.com");
    assertThat(response.role()).isEqualTo("USER");
  }

  @Test
  void registerRejectsDuplicateEmail() {
    when(userRepository.existsByEmailNormalized("john@example.com")).thenReturn(true);

    assertThatThrownBy(() -> authService.register(register("John", "john@example.com", "Secret123", "Secret123")))
        .isInstanceOf(ApiException.class)
        .extracting("httpStatus").isEqualTo(HttpStatus.CONFLICT);
  }

  @Test
  void registerRejectsWeakPasswords() {
    assertThatThrownBy(() -> authService.register(register("John", "j@example.com", "short1", "short1")))
        .isInstanceOf(ApiException.class);
    assertThatThrownBy(() -> authService.register(register("John", "j@example.com", "allletters", "allletters")))
        .isInstanceOf(ApiException.class);
    assertThatThrownBy(() -> authService.register(register("John", "j@example.com", "12345678", "12345678")))
        .isInstanceOf(ApiException.class);
  }

  @Test
  void registerRejectsMismatchedConfirmation() {
    assertThatThrownBy(() -> authService.register(register("John", "j@example.com", "Secret123", "Secret124")))
        .isInstanceOf(ApiException.class)
        .extracting("httpStatus").isEqualTo(HttpStatus.BAD_REQUEST);
  }

  @Test
  void registerRejectsBlankName() {
    assertThatThrownBy(() -> authService.register(register("   ", "j@example.com", "Secret123", "Secret123")))
        .isInstanceOf(ApiException.class);
  }

  @Test
  void loginSucceedsWithCorrectPassword() {
    User stored = storedUser("john@example.com", "Secret123", "USER");
    when(userRepository.findByEmailNormalized("john@example.com")).thenReturn(java.util.Optional.of(stored));

    AuthResponse response = authService.login(new LoginRequest("John@Example.com", "Secret123"));

    assertThat(response.role()).isEqualTo("USER");
    assertThat(stored.getLastLoginAt()).isNotNull();
    verify(userRepository).updateLastLoginAt(stored.getId(), stored.getLastLoginAt());
    verify(userRepository, org.mockito.Mockito.never()).save(any(User.class));
    verify(securityEvents).record(stored.getId(), "LOGIN_SUCCESS", "SUCCESS");
  }

  @Test
  void loginRejectsWrongPasswordWithGenericMessage() {
    User stored = storedUser("john@example.com", "Secret123", "USER");
    when(userRepository.findByEmailNormalized("john@example.com")).thenReturn(java.util.Optional.of(stored));

    assertThatThrownBy(() -> authService.login(new LoginRequest("john@example.com", "WrongPass9")))
        .isInstanceOf(ApiException.class)
        .hasMessage("Invalid email or password");
    verify(securityEvents).record(stored.getId(), "LOGIN_FAILED", "FAILURE");
  }

  @Test
  void loginRejectsUnknownEmailWithSameGenericMessage() {
    when(userRepository.findByEmailNormalized("ghost@example.com")).thenReturn(java.util.Optional.empty());

    assertThatThrownBy(() -> authService.login(new LoginRequest("ghost@example.com", "Secret123")))
        .isInstanceOf(ApiException.class)
        .hasMessage("Invalid email or password");
    // Unknown emails are never recorded, so the history cannot be used to probe which emails exist.
    verify(securityEvents, never()).record(anyString(), anyString(), anyString());
  }
}
