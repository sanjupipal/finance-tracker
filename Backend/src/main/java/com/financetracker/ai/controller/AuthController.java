package com.financetracker.ai.controller.api;

import com.financetracker.ai.config.AuthPrincipal;
import com.financetracker.ai.config.CurrentUser;
import com.financetracker.ai.dto.AuthResponse;
import com.financetracker.ai.dto.LoginRequest;
import com.financetracker.ai.dto.MeResponse;
import com.financetracker.ai.dto.RegisterRequest;
import com.financetracker.ai.exception.ApiException;
import com.financetracker.ai.service.AuthService;
import com.financetracker.ai.service.LoginAttemptService;
import com.financetracker.ai.service.me.UserSecurityEventService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import java.util.List;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContext;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.context.HttpSessionSecurityContextRepository;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.bind.annotation.ResponseStatus;

/**
 * Registration, session login/logout and session restoration.
 * Login establishes a server-side HttpSession (JSESSIONID, HttpOnly); no token is
 * returned to JavaScript.
 */
@RestController
@RequestMapping("/api/v1/auth")
public class AuthController {

  private static final String SESSION_COOKIE = "JSESSIONID";

  private final AuthService authService;
  private final LoginAttemptService loginAttempts;
  private final UserSecurityEventService securityEvents;
  private final HttpSessionSecurityContextRepository securityContextRepository =
      new HttpSessionSecurityContextRepository();

  public AuthController(AuthService authService, LoginAttemptService loginAttempts,
      UserSecurityEventService securityEvents) {
    this.authService = authService;
    this.loginAttempts = loginAttempts;
    this.securityEvents = securityEvents;
  }

  @PostMapping("/register")
  @ResponseStatus(HttpStatus.CREATED)
  public AuthResponse register(@Valid @RequestBody RegisterRequest request) {
    return authService.register(request);
  }

  @PostMapping("/login")
  public AuthResponse login(@Valid @RequestBody LoginRequest request,
      HttpServletRequest httpRequest, HttpServletResponse httpResponse) {
    String key = request.email().trim().toLowerCase();
    if (loginAttempts.isBlocked(key)) {
      throw new ApiException(HttpStatus.TOO_MANY_REQUESTS,
          "Too many failed login attempts. Try again later.");
    }
    AuthResponse response;
    try {
      response = authService.login(request);
    } catch (ApiException ex) {
      if (ex.getHttpStatus() == HttpStatus.UNAUTHORIZED) {
        loginAttempts.recordFailure(key);
      }
      throw ex;
    }
    loginAttempts.reset(key);

    // Session fixation defence: rotate the ID when an existing session is upgraded.
    if (httpRequest.getSession(false) != null) {
      httpRequest.changeSessionId();
    }
    AuthPrincipal principal = new AuthPrincipal(response.id(), response.email(), response.role());
    SecurityContext context = SecurityContextHolder.createEmptyContext();
    context.setAuthentication(new UsernamePasswordAuthenticationToken(
        principal, null, List.of(new SimpleGrantedAuthority("ROLE_" + response.role()))));
    SecurityContextHolder.setContext(context);
    securityContextRepository.saveContext(context, httpRequest, httpResponse);
    return response;
  }

  @GetMapping("/me")
  public MeResponse getCurrentUser() {
    return authService.currentUser(CurrentUser.requireUserId());
  }

  @PostMapping("/logout")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  public void logout(HttpServletRequest httpRequest, HttpServletResponse httpResponse) {
    securityEvents.record(CurrentUser.requireUserId(), UserSecurityEventService.LOGOUT,
        UserSecurityEventService.SUCCESS);
    var session = httpRequest.getSession(false);
    if (session != null) {
      session.invalidate();
    }
    SecurityContextHolder.clearContext();
    httpResponse.addHeader(HttpHeaders.SET_COOKIE,
        SESSION_COOKIE + "=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax");
  }
}
