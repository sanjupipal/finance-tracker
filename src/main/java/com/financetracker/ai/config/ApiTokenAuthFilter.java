package com.financetracker.ai.config;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

/**
 * Optional API-key / bearer token gate (`app.auth.mode=none|token`).
 * Default `none` keeps local loopback and tests friction-free; `token` mode protects
 * all REST, assistant, and SSR routes (except static assets & OAuth callbacks).
 */
@Component
public class ApiTokenAuthFilter extends OncePerRequestFilter {

    private final String authMode;
    private final String apiToken;

    public ApiTokenAuthFilter(
            @Value("${app.auth.mode:none}") String authMode,
            @Value("${app.auth.api-token:}") String apiToken) {
        this.authMode = authMode != null ? authMode.trim().toLowerCase() : "none";
        this.apiToken = apiToken != null ? apiToken : "";
    }

    @Override
    protected void doFilterInternal(
            HttpServletRequest request,
            HttpServletResponse response,
            FilterChain chain) throws ServletException, IOException {
        if (!"token".equals(authMode)) {
            chain.doFilter(request, response);
            return;
        }
        String path = normalizePath(request);
        if ("OPTIONS".equalsIgnoreCase(request.getMethod()) || isPublicPath(path)) {
            chain.doFilter(request, response);
            return;
        }
        if (apiToken.isBlank()) {
            writeJsonError(response, HttpServletResponse.SC_SERVICE_UNAVAILABLE,
                    "AUTH_NOT_CONFIGURED", "APP_API_TOKEN is required when app.auth.mode=token");
            return;
        }
        String supplied = extractToken(request);
        if (supplied == null || !constantTimeEquals(apiToken, supplied)) {
            writeJsonError(response, HttpServletResponse.SC_UNAUTHORIZED, "UNAUTHORIZED", "Unauthorized");
            return;
        }
        chain.doFilter(request, response);
    }

    private static void writeJsonError(
            HttpServletResponse response, int status, String code, String message) throws IOException {
        response.setStatus(status);
        response.setContentType("application/json");
        response.getWriter().write("{\"success\":false,\"message\":\"" + message
                + "\",\"error\":{\"code\":\"" + code + "\",\"details\":[]}}");
    }

    private static String normalizePath(HttpServletRequest request) {
        String raw = request.getServletPath();
        if (raw == null || raw.isBlank()) {
            raw = request.getRequestURI();
        }
        int semi = raw.indexOf(';');
        if (semi >= 0) {
            raw = raw.substring(0, semi);
        }
        return raw.replaceAll("/+", "/");
    }

    private static boolean isPublicPath(String path) {
        return path.equals("/")
                || path.equals("/index.html")
                || path.equals("/favicon.ico")
                || path.equals("/error")
                || path.equals("/actuator/health")
                || path.equals("/api/v1/health")
                || path.equals("/callback")
                || path.equals("/api/v1/mailbox/callback")
                || path.startsWith("/css/")
                || path.startsWith("/js/")
                || path.startsWith("/assets/");
    }

    private static String extractToken(HttpServletRequest request) {
        String auth = request.getHeader("Authorization");
        if (auth != null && auth.startsWith("Bearer ")) {
            return auth.substring(7).trim();
        }
        String apiKey = request.getHeader("X-API-Key");
        return apiKey != null && !apiKey.isBlank() ? apiKey.trim() : null;
    }

    private static boolean constantTimeEquals(String expected, String supplied) {
        byte[] a = expected.getBytes(StandardCharsets.UTF_8);
        byte[] b = supplied.getBytes(StandardCharsets.UTF_8);
        return MessageDigest.isEqual(a, b);
    }
}
