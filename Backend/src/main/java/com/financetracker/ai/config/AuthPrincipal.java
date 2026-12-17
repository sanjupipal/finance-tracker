package com.financetracker.ai.config;

/**
 * Authenticated principal stored in the HTTP session. Holds only identity fields;
 * password material never leaves the database layer.
 */
public record AuthPrincipal(String userId, String email, String role) implements java.io.Serializable {
  private static final long serialVersionUID = 1L;

  public boolean isAdmin() {
    return "ADMIN".equals(role);
  }

  /**
   * Spring Security uses the principal's string form as the authentication name, which Spring Session
   * stores in a 100-character column and which can end up in logs. Expose only the opaque user id.
   */
  @Override
  public String toString() {
    return userId;
  }
}
