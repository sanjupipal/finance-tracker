package com.financetracker.ai.controller;

import com.financetracker.ai.service.MailboxService;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;

@Slf4j
@Controller
public class OAuthCallbackController {
    private final MailboxService mailboxService;

    public OAuthCallbackController(MailboxService mailboxService) {
        this.mailboxService = mailboxService;
    }

    @GetMapping({"/callback", "/api/v1/mailbox/callback"})
    public void callback(
            @RequestParam(value = "code", required = false) String code,
            @RequestParam(value = "error", required = false) String error,
            HttpServletResponse response) throws IOException {
        try {
            if (error != null) {
                log.error("Google OAuth error: {}", error);
                response.sendRedirect("http://localhost:3000/mailbox?error=" + URLEncoder.encode(error, StandardCharsets.UTF_8));
                return;
            }
            if (code == null || code.isBlank()) {
                response.sendRedirect("http://localhost:3000/mailbox?error=Missing+authorization+code");
                return;
            }
            mailboxService.handleOAuthCallback(code);
            response.sendRedirect("http://localhost:3000/mailbox?connected=true");
        } catch (Exception e) {
            log.error("OAuth callback redirect error", e);
            response.sendRedirect("http://localhost:3000/mailbox?error=" + URLEncoder.encode(e.getMessage(), StandardCharsets.UTF_8));
        }
    }
}
