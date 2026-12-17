package com.financetracker.ai.config;

import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import com.financetracker.ai.exception.ApiException;

/**
 * Resolves the authenticated user for the current request. Fails closed: when no
 * authenticated principal is present, data access must not proceed.
 */
public final class CurrentUser {

  private CurrentUser() {}

  public static AuthPrincipal require() {
    Authentication auth = SecurityContextHolder.getContext().getAuthentication();
    if (auth == null || !(auth.getPrincipal() instanceof AuthPrincipal principal)) {
      throw new ApiException(HttpStatus.UNAUTHORIZED, "Authentication required");
    }
    return principal;
  }

  /** Owner id used for ownership-scoped queries and inserts. */
  public static String requireUserId() {
    return require().userId();
  }
}
