package com.financetracker.ai.config;

import com.financetracker.ai.repository.jpa.UserRepository;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.util.List;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContext;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.filter.OncePerRequestFilter;

/**
 * Re-checks every authenticated session against the database. A role change takes effect on
 * the next request, and a deleted account loses its session without waiting for expiry.
 */
public class SessionPrincipalRefreshFilter extends OncePerRequestFilter {

  private final UserRepository userRepository;

  public SessionPrincipalRefreshFilter(UserRepository userRepository) {
    this.userRepository = userRepository;
  }

  @Override
  protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response,
      FilterChain chain) throws ServletException, IOException {
    Authentication auth = SecurityContextHolder.getContext().getAuthentication();
    if (auth != null && auth.getPrincipal() instanceof AuthPrincipal principal) {
      var current = userRepository.findById(principal.userId()).orElse(null);
      if (current == null) {
        SecurityContextHolder.clearContext();
      } else if (!current.getRole().equals(principal.role())) {
        AuthPrincipal refreshed = new AuthPrincipal(current.getId(), current.getEmail(), current.getRole());
        SecurityContext context = SecurityContextHolder.createEmptyContext();
        context.setAuthentication(new UsernamePasswordAuthenticationToken(
            refreshed, null, List.of(new SimpleGrantedAuthority("ROLE_" + current.getRole()))));
        SecurityContextHolder.setContext(context);
      }
    }
    chain.doFilter(request, response);
  }
}
