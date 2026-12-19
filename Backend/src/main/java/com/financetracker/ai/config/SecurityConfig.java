package com.financetracker.ai.config;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.financetracker.ai.repository.jpa.UserRepository;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.util.Map;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.security.config.Customizer;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.context.SecurityContextHolderFilter;
import org.springframework.security.web.csrf.CsrfFilter;
import org.springframework.security.web.csrf.CookieCsrfTokenRepository;
import org.springframework.security.web.csrf.CsrfTokenRequestAttributeHandler;

/**
 * Session-based authentication (HttpOnly JSESSIONID) with CSRF protection via a
 * readable XSRF-TOKEN cookie (double-submit, SPA pattern).
 *
 * <p>Authorization is default-deny: any /api/v1 route not explicitly listed for USER
 * is ADMIN-only until it has been moved to ownership-scoped access.</p>
 */
@Configuration
@EnableWebSecurity
public class SecurityConfig {

  /** Endpoints where a USER may act, with every query filtered by owner_user_id. */
  static final String[] USER_SCOPED_PATHS = {
    "/api/v1/dashboard/**",
    "/api/v1/inbox/**",
    "/api/v1/duplicates/**",
    "/api/v1/transactions/**",
    "/api/v1/budgets/**",
    "/api/v1/goals/**",
    "/api/v1/investments/**",
    "/api/v1/bills/**",
    "/api/v1/subscriptions/**",
    "/api/v1/credit-cards/**",
    "/api/v1/accounts/**",
    "/api/v1/net-worth",
    "/api/v1/insights",
  };

  @Bean
  public SecurityFilterChain securityFilterChain(HttpSecurity http, ObjectMapper objectMapper,
      UserRepository userRepository) throws Exception {
    http
      // Answer CORS preflight (OPTIONS) before authorization, using the origins from CorsConfig.
      .cors(Customizer.withDefaults())
      .csrf(csrf -> csrf
        .csrfTokenRepository(CookieCsrfTokenRepository.withHttpOnlyFalse())
        .csrfTokenRequestHandler(new CsrfTokenRequestAttributeHandler()))
      .addFilterAfter(new CsrfCookieFilter(), CsrfFilter.class)
      .addFilterAfter(new SessionPrincipalRefreshFilter(userRepository), SecurityContextHolderFilter.class)
      .authorizeHttpRequests(auth -> auth
        .requestMatchers(HttpMethod.GET, "/api/v1/health").permitAll()
        .requestMatchers(HttpMethod.HEAD, "/api/v1/health").permitAll()
        .requestMatchers(HttpMethod.POST, "/api/v1/auth/register", "/api/v1/auth/login").permitAll()
        .requestMatchers("/api/v1/auth/me", "/api/v1/auth/logout").authenticated()
        .requestMatchers("/api/v1/admin/**").hasRole("ADMIN")
        .requestMatchers(HttpMethod.GET, "/api/v1/settings/categories", "/api/v1/settings/persons")
          .hasAnyRole("USER", "ADMIN")
        .requestMatchers(HttpMethod.GET, "/api/v1/settings/accounts").hasAnyRole("USER", "ADMIN")
        .requestMatchers(HttpMethod.POST, "/api/v1/settings/person", "/api/v1/settings/account")
          .hasAnyRole("USER", "ADMIN")
        .requestMatchers(USER_SCOPED_PATHS).hasAnyRole("USER", "ADMIN")
        // Personal settings: every query is keyed by the session's own user id, never by a client value.
        .requestMatchers("/api/v1/me/**").hasAnyRole("USER", "ADMIN")
        .requestMatchers("/api/v1/**", "/assistant/**").hasRole("ADMIN")
        .anyRequest().permitAll()
      )
      .sessionManagement(session -> session
        .sessionCreationPolicy(SessionCreationPolicy.IF_REQUIRED)
        .sessionFixation(fix -> fix.changeSessionId()))
      .exceptionHandling(ex -> ex
        .authenticationEntryPoint((request, response, e) ->
            writeJson(objectMapper, response, HttpServletResponse.SC_UNAUTHORIZED,
                "UNAUTHORIZED", "Authentication required"))
        .accessDeniedHandler((request, response, e) ->
            writeJson(objectMapper, response, HttpServletResponse.SC_FORBIDDEN,
                "FORBIDDEN", "You do not have permission to perform this action")))
      .httpBasic(httpBasic -> httpBasic.disable())
      .formLogin(form -> form.disable())
      .logout(logout -> logout.disable());
    return http.build();
  }

  @Bean
  public PasswordEncoder passwordEncoder() {
    return new BCryptPasswordEncoder(12);
  }

  private static void writeJson(ObjectMapper mapper, HttpServletResponse response, int status,
      String code, String message) throws IOException {
    response.setStatus(status);
    response.setContentType(MediaType.APPLICATION_JSON_VALUE);
    mapper.writeValue(response.getWriter(), Map.of(
        "success", false,
        "message", message,
        "error", Map.of("code", code, "details", java.util.List.of(message))));
  }
}
