package com.financetracker.ai.service;

import com.financetracker.ai.domain.entity.User;
import com.financetracker.ai.repository.jpa.UserRepository;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Creates or promotes the bootstrap administrator from environment configuration and
 * assigns legacy (pre-ownership) finance rows to that account. Idempotent: safe on every
 * start. The password is read only from APP_BOOTSTRAP_ADMIN_PASSWORD and never logged.
 */
@Component
public class BootstrapAdminService implements ApplicationRunner {

  private static final Logger log = LoggerFactory.getLogger(BootstrapAdminService.class);

  /** Finance tables that gained owner_user_id in V22. */
  public static final List<String> OWNED_TABLES = List.of(
      "accounts", "persons", "transactions", "budgets", "goals", "investments", "bills", "credit_cards");

  private final UserRepository userRepository;
  private final PasswordEncoder passwordEncoder;
  private final JdbcTemplate jdbc;
  private final TransactionTemplate tx;
  private final String email;
  private final String password;
  private final String name;
  private final boolean reset;

  public BootstrapAdminService(UserRepository userRepository, PasswordEncoder passwordEncoder,
      JdbcTemplate jdbc, TransactionTemplate tx,
      @Value("${app.bootstrap-admin.email:}") String email,
      @Value("${app.bootstrap-admin.password:}") String password,
      @Value("${app.bootstrap-admin.name:Administrator}") String name,
      @Value("${app.bootstrap-admin.password-file:}") String passwordFile,
      @Value("${app.bootstrap-admin.reset:false}") boolean reset) {
    this.userRepository = userRepository;
    this.passwordEncoder = passwordEncoder;
    this.jdbc = jdbc;
    this.tx = tx;
    this.email = email == null ? "" : email.trim().toLowerCase();
    this.password = resolvePassword(password, passwordFile);
    this.reset = reset;
    this.name = name == null || name.isBlank() ? "Administrator" : name.trim();
  }

  /** The password comes from the environment, or from a mounted secret file when no value is set. */
  private static String resolvePassword(String direct, String file) {
    if (direct != null && !direct.isEmpty()) return direct;
    if (file == null || file.isBlank()) return "";
    try {
      return Files.readString(Path.of(file.trim()), StandardCharsets.UTF_8).strip();
    } catch (IOException e) {
      // The path is safe to log; the contents never are.
      log.error("Bootstrap administrator password file could not be read: {}", file.trim());
      return "";
    }
  }

  @Override
  public void run(ApplicationArguments args) {
    if (email.isEmpty()) {
      log.warn("No bootstrap administrator configured (APP_BOOTSTRAP_ADMIN_EMAIL). "
          + "Legacy finance rows stay unassigned and are not visible to users.");
      return;
    }
    if (password.isEmpty()) {
      log.error("APP_BOOTSTRAP_ADMIN_EMAIL is set but APP_BOOTSTRAP_ADMIN_PASSWORD is empty; skipping bootstrap.");
      return;
    }
    tx.executeWithoutResult(status -> bootstrap());
  }

  void bootstrap() {
    User admin = userRepository.findByEmailNormalized(email).orElse(null);
    if (admin == null) {
      AuthService.validatePasswordPolicy(password);
      admin = new User();
      admin.setName(name);
      admin.setEmail(email);
      admin.setPasswordHash(passwordEncoder.encode(password));
      admin.setRole("ADMIN");
      admin = userRepository.saveAndFlush(admin);
      log.info("Bootstrap administrator created: id={}", admin.getId());
    } else if (passwordEncoder.matches(password, admin.getPasswordHash())) {
      if (!"ADMIN".equals(admin.getRole())) {
        admin.setRole("ADMIN");
        userRepository.saveAndFlush(admin);
        log.info("Existing user promoted to ADMIN by bootstrap configuration: id={}", admin.getId());
      }
    } else if (reset) {
      // Explicit recovery: the operator set APP_BOOTSTRAP_ADMIN_RESET=true for this start.
      AuthService.validatePasswordPolicy(password);
      admin.setPasswordHash(passwordEncoder.encode(password));
      admin.setRole("ADMIN");
      userRepository.saveAndFlush(admin);
      log.warn("Bootstrap administrator password reset by operator request: id={}. "
          + "Unset APP_BOOTSTRAP_ADMIN_RESET now.", admin.getId());
    } else {
      // An existing account with this email was not created by bootstrap. Never promote it or hand it
      // legacy data without proof of the configured password, or anyone who registered the email
      // first would become ADMIN.
      log.warn("Bootstrap skipped: an account with the configured email exists and its password does not "
          + "match. Set APP_BOOTSTRAP_ADMIN_RESET=true for one start to reset it.");
      return;
    }

    for (String table : OWNED_TABLES) {
      int moved = jdbc.update(
          "UPDATE " + table + " SET owner_user_id = ? WHERE owner_user_id IS NULL", admin.getId());
      if (moved > 0) {
        log.info("Assigned {} legacy row(s) in {} to bootstrap administrator", moved, table);
      }
    }
  }
}
