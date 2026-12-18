package com.financetracker.ai.service.me;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.inOrder;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.financetracker.ai.domain.entity.User;
import com.financetracker.ai.dto.me.ChangePasswordRequest;
import com.financetracker.ai.exception.ApiException;
import com.financetracker.ai.repository.jpa.UserRepository;
import com.financetracker.ai.service.LoginAttemptService;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InOrder;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;

@ExtendWith(MockitoExtension.class)
class MePasswordServiceTest {

  private static final String CURRENT = "Current123";

  @Mock private UserRepository users;
  @Mock private LoginAttemptService attempts;
  @Mock private MeSessionService sessions;
  @Mock private UserSecurityEventService events;

  private final BCryptPasswordEncoder encoder = new BCryptPasswordEncoder(4);
  private MePasswordService service;
  private User user;

  @BeforeEach
  void setUp() {
    service = new MePasswordService(users, encoder, attempts, sessions, events);
    user = new User();
    user.setName("Pat");
    user.setEmail("pat@example.test");
    user.setPasswordHash(encoder.encode(CURRENT));
    user.setRole("USER");
  }

  private void found() {
    when(attempts.registerAttempt("pwd-change:" + user.getId())).thenReturn(true);
    when(users.findById(user.getId())).thenReturn(Optional.of(user));
  }

  private void assertStatus(Runnable call, HttpStatus expected) {
    assertThatThrownBy(call::run).isInstanceOf(ApiException.class)
        .extracting("httpStatus").isEqualTo(expected);
  }

  @Test
  void wrongCurrentPasswordIs400NeverUnauthorizedAndIsThrottledAndRecorded() {
    found();
    ChangePasswordRequest req = new ChangePasswordRequest("Wrong12345", "Another123", "Another123");

    assertStatus(() -> service.change(user.getId(), "s1", req), HttpStatus.BAD_REQUEST);

    verify(attempts).registerAttempt("pwd-change:" + user.getId());
    verify(attempts, never()).recordFailure(anyString());
    verify(attempts, never()).reset(anyString());
    verify(events).record(user.getId(), "PASSWORD_CHANGE_FAILED", "FAILURE");
    verify(users, never()).updatePasswordHash(anyString(), anyString(), any());
    verify(sessions, never()).revokeOthers(anyString(), anyString());
  }

  @Test
  void wrongCurrentPasswordMessageIsExact() {
    found();
    assertThatThrownBy(() -> service.change(user.getId(), "s1",
        new ChangePasswordRequest("Wrong12345", "Another123", "Another123")))
        .hasMessage("Current password is incorrect.");
  }

  @Test
  void blockedUserGets429BeforeAnyPasswordCheck() {
    when(attempts.registerAttempt("pwd-change:" + user.getId())).thenReturn(false);

    assertStatus(() -> service.change(user.getId(), "s1",
        new ChangePasswordRequest(CURRENT, "Another123", "Another123")), HttpStatus.TOO_MANY_REQUESTS);

    verify(users, never()).findById(anyString());
    verify(users, never()).updatePasswordHash(anyString(), anyString(), any());
  }

  @Test
  void confirmationMismatchPolicyAndReuseAreRejectedWithoutSaving() {
    found();
    assertStatus(() -> service.change(user.getId(), "s1",
        new ChangePasswordRequest(CURRENT, "Another123", "Another124")), HttpStatus.BAD_REQUEST);
    assertStatus(() -> service.change(user.getId(), "s1",
        new ChangePasswordRequest(CURRENT, "short1", "short1")), HttpStatus.BAD_REQUEST);
    assertStatus(() -> service.change(user.getId(), "s1",
        new ChangePasswordRequest(CURRENT, "allletters", "allletters")), HttpStatus.BAD_REQUEST);
    assertThatThrownBy(() -> service.change(user.getId(), "s1",
        new ChangePasswordRequest(CURRENT, CURRENT, CURRENT)))
        .isInstanceOf(ApiException.class).hasMessageContaining("different");

    verify(users, never()).updatePasswordHash(anyString(), anyString(), any());
  }

  @Test
  void successWritesOnlyTheHashRevokesOtherSessionsClearsThrottleAndRecordsEventBeforeRevocation() {
    found();
    when(users.updatePasswordHash(anyString(), anyString(), any())).thenReturn(1);
    when(sessions.revokeOthers(user.getId(), "current-session")).thenReturn(2);

    service.change(user.getId(), "current-session", new ChangePasswordRequest(CURRENT, "Brand9New", "Brand9New"));

    ArgumentCaptor<String> hash = ArgumentCaptor.forClass(String.class);
    verify(users).updatePasswordHash(eq(user.getId()), hash.capture(), any());
    assertThat(encoder.matches("Brand9New", hash.getValue())).isTrue();
    verify(users, never()).save(any());
    verify(attempts).reset("pwd-change:" + user.getId());
    InOrder order = inOrder(events, sessions);
    order.verify(events).record(user.getId(), "PASSWORD_CHANGED", "SUCCESS");
    order.verify(sessions).revokeOthers(user.getId(), "current-session");
  }

  @Test
  void sessionRevocationFailureStillSucceedsBecauseThePasswordAlreadyChanged() {
    found();
    when(users.updatePasswordHash(anyString(), anyString(), any())).thenReturn(1);
    when(sessions.revokeOthers(anyString(), anyString())).thenThrow(new IllegalStateException("store down"));

    service.change(user.getId(), "s1", new ChangePasswordRequest(CURRENT, "Brand9New", "Brand9New"));

    verify(events).record(user.getId(), "PASSWORD_CHANGED", "SUCCESS");
  }

  @Test
  void requestToStringNeverContainsPasswords() {
    assertThat(new ChangePasswordRequest("secretOne1", "secretTwo2", "secretTwo2").toString())
        .doesNotContain("secretOne1", "secretTwo2");
  }
}
