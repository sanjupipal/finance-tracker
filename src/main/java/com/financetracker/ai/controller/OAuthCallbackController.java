package com.financetracker.ai.controller;

import com.financetracker.ai.service.MailboxService;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;

@Slf4j
@Controller
public class OAuthCallbackController {
    private final MailboxService mailboxService;
    private final String frontendBaseUrl;

    public OAuthCallbackController(
            MailboxService mailboxService,
            @Value("${app.frontend.base-url:http://localhost:3000}") String frontendBaseUrl) {
        this.mailboxService = mailboxService;
        String base = frontendBaseUrl != null ? frontendBaseUrl.trim() : "http://localhost:3000";
        this.frontendBaseUrl = base.endsWith("/") ? base.substring(0, base.length() - 1) : base;
    }

    @GetMapping({"/callback", "/api/v1/mailbox/callback"})
    public void callback(
            @RequestParam(value = "code", required = false) String code,
            @RequestParam(value = "state", required = false) String state,
            @RequestParam(value = "error", required = false) String error,
            HttpServletResponse response) throws IOException {
        String target = frontendBaseUrl + "/mailbox";
        try {
            if (error != null) {
                log.error("Google OAuth error: {}", error);
                response.sendRedirect(target + "?error=access_denied");
                return;
            }
            if (code == null || code.isBlank()) {
                response.sendRedirect(target + "?error=missing_code");
                return;
            }
            String personId = mailboxService.validateAndConsumeState(state);
            mailboxService.handleOAuthCallback(code, personId);
            response.sendRedirect(target + "?connected=true");
        } catch (Exception e) {
            log.error("OAuth callback redirect error", e);
            response.sendRedirect(target + "?error=oauth_failed");
        }
    }
}
