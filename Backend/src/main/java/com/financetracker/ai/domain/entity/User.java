package com.financetracker.ai.domain.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;
import java.time.LocalDateTime;
import java.util.UUID;

@Entity
@Table(name = "users", uniqueConstraints = {
    @UniqueConstraint(name = "uk_users_email", columnNames = {"email"})
})
public class User extends BaseEntity {

  @Column(name = "name", length = 100, nullable = false)
  private String name;

  @Column(name = "email", length = 255, nullable = false)
  private String email;

  @Column(name = "password_hash", length = 255, nullable = false)
  private String passwordHash;

  @Column(name = "role", nullable = false)
  private String role = "USER";

  @Column(name = "last_login_at")
  private LocalDateTime lastLoginAt;

  public User() {
    setId(UUID.randomUUID().toString());
  }

  public String getName() {
    return name;
  }

  public void setName(String name) {
    this.name = name;
  }

  public String getEmail() {
    return email;
  }

  public void setEmail(String email) {
    this.email = email;
  }

  public String getPasswordHash() {
    return passwordHash;
  }

  public void setPasswordHash(String passwordHash) {
    this.passwordHash = passwordHash;
  }

  public String getRole() {
    return role;
  }

  public void setRole(String role) {
    this.role = role;
  }

  public LocalDateTime getLastLoginAt() {
    return lastLoginAt;
  }

  public void setLastLoginAt(LocalDateTime lastLoginAt) {
    this.lastLoginAt = lastLoginAt;
  }

  @Override
  public LocalDateTime getCreatedAt() {
    return super.getCreatedAt();
  }

  @Override
  public LocalDateTime getUpdatedAt() {
    return super.getUpdatedAt();
  }
}