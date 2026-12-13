package com.financetracker.ai.controller.api;

import com.financetracker.ai.service.BankPdfPasswordDtos.BankPasswordView;
import com.financetracker.ai.service.BankPdfPasswordDtos.SavePasswordRequest;
import com.financetracker.ai.service.BankPdfPasswordDtos.TemplateCatalogItem;
import com.financetracker.ai.service.BankPdfPasswordDtos.UpdatePasswordRequest;
import com.financetracker.ai.service.BankPdfPasswordDtos.VaultStatusDto;
import com.financetracker.ai.service.BankPdfPasswordService;
import jakarta.validation.Valid;
import java.util.List;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * REST API for Settings -> Connected Banks -> Statement Passwords encrypted vault.
 * Never returns plaintext secrets or ciphertext envelopes.
 */
@RestController
@RequestMapping("/api/v1/settings/bank-passwords")
public class BankPdfPasswordController {

    private final BankPdfPasswordService service;

    public BankPdfPasswordController(BankPdfPasswordService service) {
        this.service = service;
    }

    @GetMapping("/status")
    public ResponseEntity<VaultStatusDto> status() {
        return ResponseEntity.ok(service.status());
    }

    @GetMapping("/templates")
    public ResponseEntity<List<TemplateCatalogItem>> templates() {
        return ResponseEntity.ok(service.templateCatalog());
    }

    @GetMapping
    public ResponseEntity<List<BankPasswordView>> list(
            @RequestParam(value = "personId", required = false) String personId) {
        return ResponseEntity.ok(service.list(personId));
    }

    @PostMapping
    public ResponseEntity<BankPasswordView> create(@Valid @RequestBody SavePasswordRequest req) {
        return ResponseEntity.status(HttpStatus.CREATED).body(service.create(req));
    }

    @PatchMapping("/{id}")
    public ResponseEntity<BankPasswordView> update(
            @PathVariable String id,
            @RequestParam(value = "personId", required = false) String personId,
            @Valid @RequestBody UpdatePasswordRequest req) {
        String effectivePerson = personId != null ? personId : req.personId();
        return ResponseEntity.ok(service.update(id, req, effectivePerson));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> delete(
            @PathVariable String id,
            @RequestParam(value = "personId", required = false) String personId) {
        service.delete(id, personId);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/rotate-keys")
    public ResponseEntity<Map<String, Object>> rotateKeys(
            @RequestParam(value = "personId", required = false) String personId) {
        int rotated = service.rotateKeys(personId);
        return ResponseEntity.ok(Map.of(
                "rotated", rotated,
                "activeKeyVersion", service.status().activeKeyVersion()));
    }
}
