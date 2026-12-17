package com.financetracker.ai.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.financetracker.ai.domain.entity.User;
import com.financetracker.ai.repository.jpa.UserRepository;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Optional;
import java.util.function.Consumer;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.transaction.support.TransactionTemplate;

class BootstrapAdminServiceTest {

  private static final String EMAIL = "admin@example.test";
  private static final String CONFIGURED = "Configured1Pass";

  private final PasswordEncoder encoder = new BCryptPasswordEncoder(4);
  private UserRepository users;
  private JdbcTemplate jdbc;
  private TransactionTemplate tx;

  @BeforeEach
  @SuppressWarnings("unchecked")
  void setUp() {
    users = mock(UserRepository.class);
    jdbc = mock(JdbcTemplate.class);
    tx = mock(TransactionTemplate.class);
    doAnswer(inv -> {
      ((Consumer<Object>) inv.getArgument(0)).accept(null);
      return null;
    }).when(tx).executeWithoutResult(any());
    when(users.saveAndFlush(any(User.class))).thenAnswer(inv -> {
      User u = inv.getArgument(0);
      if (u.getId() == null) u.setId("generated-id");
      return u;
    });
  }

  private BootstrapAdminService service(String password, String file, boolean reset) {
    return new BootstrapAdminService(users, encoder, jdbc, tx, EMAIL, password, "Admin", file, reset);
  }

  private User existing(String rawPassword, String role) {
    User u = new User();
    u.setId("existing-id");
    u.setEmail(EMAIL);
    u.setName("Someone");
    u.setPasswordHash(encoder.encode(rawPassword));
    u.setRole(role);
    when(users.findByEmailNormalized(EMAIL)).thenReturn(Optional.of(u));
    return u;
  }

  @Test
  void preRegisteredAccountWithDifferentPasswordIsNotPromotedAndClaimsNothing() {
    User squatter = existing("AttackerChosen1", "USER");

    service(CONFIGURED, "", false).run(null);

    assertThat(squatter.getRole()).isEqualTo("USER");
    assertThat(encoder.matches("AttackerChosen1", squatter.getPasswordHash())).isTrue();
    verify(users, never()).saveAndFlush(any());
    verify(jdbc, never()).update(anyString(), any(Object[].class));
  }

  @Test
  void matchingPasswordPromotesExistingAccount() {
    User user = existing(CONFIGURED, "USER");

    service(CONFIGURED, "", false).run(null);

    assertThat(user.getRole()).isEqualTo("ADMIN");
  }

  @Test
  void explicitResetReplacesPasswordAndRestoresAdmin() {
    User admin = existing("ForgottenOld1", "ADMIN");

    service(CONFIGURED, "", true).run(null);

    assertThat(encoder.matches(CONFIGURED, admin.getPasswordHash())).isTrue();
    assertThat(admin.getRole()).isEqualTo("ADMIN");
  }

  @Test
  void passwordCanComeFromAMountedSecretFile() throws Exception {
    Path secret = Files.createTempFile("bootstrap-pw", ".txt");
    try {
      Files.writeString(secret, CONFIGURED + "\n");
      when(users.findByEmailNormalized(EMAIL)).thenReturn(Optional.empty());

      service("", secret.toString(), false).run(null);

      verify(users).saveAndFlush(any(User.class));
    } finally {
      Files.deleteIfExists(secret);
    }
  }

  @Test
  void missingPasswordSkipsBootstrapEntirely() {
    service("", "", false).run(null);

    verify(users, never()).saveAndFlush(any());
  }
}
