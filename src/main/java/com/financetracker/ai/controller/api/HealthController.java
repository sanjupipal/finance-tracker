package com.financetracker.ai.controller.api;

import com.financetracker.ai.service.ReferenceService;
import java.util.Map;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1")
public class HealthController {

    private final ReferenceService referenceService;

    public HealthController(ReferenceService referenceService) {
        this.referenceService = referenceService;
    }

    @GetMapping("/health")
    public ResponseEntity<Map<String, Object>> health() {
        boolean dbUp = referenceService.isDatabaseHealthy();
        return dbUp
                ? ResponseEntity.ok(Map.of("status", "UP", "db", "UP"))
                : ResponseEntity.internalServerError().body(Map.of("status", "DOWN", "db", "DOWN"));
    }
}
