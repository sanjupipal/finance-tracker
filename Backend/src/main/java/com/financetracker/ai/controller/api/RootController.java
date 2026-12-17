package com.financetracker.ai.controller.api;

import java.util.Map;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

/** JSON API root discovery endpoint replacing legacy SSR HomeController HTML rendering. */
@RestController
public class RootController {

    private final String frontendUrl;

    public RootController(@Value("${app.frontend.base-url:http://localhost:3000}") String frontendUrl) {
        this.frontendUrl = frontendUrl;
    }

    @GetMapping("/")
    public ResponseEntity<Map<String, Object>> root() {
        return ResponseEntity.ok(Map.of(
                "service", "finance-tracker-ai",
                "status", "UP",
                "apiBase", "/api/v1",
                "health", "/api/v1/health",
                "frontendUrl", frontendUrl));
    }
}
