package com.financetracker.ai.controller.api;

import com.financetracker.ai.domain.entity.CreditCard;
import com.financetracker.ai.service.CreditCardService;
import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@Slf4j
@RestController
@RequestMapping("/api/v1/credit-cards")
public class CreditCardController {
    private final CreditCardService creditCardService;

    public CreditCardController(CreditCardService creditCardService) {
        this.creditCardService = creditCardService;
    }

    @GetMapping
    public ResponseEntity<List<CreditCard>> getAllCards() {
        return ResponseEntity.ok(creditCardService.getAllCards());
    }

    @GetMapping("/{id}")
    public ResponseEntity<CreditCard> getCardById(@PathVariable String id) {
        return creditCardService.getCardById(id)
                .map(ResponseEntity::ok)
                .orElse(ResponseEntity.notFound().build());
    }

    @PostMapping
    public ResponseEntity<CreditCard> createCard(@RequestBody CreditCard card) {
        CreditCard created = creditCardService.createCard(card);
        return ResponseEntity.ok(created);
    }

    @PutMapping("/{id}")
    public ResponseEntity<CreditCard> updateCard(@PathVariable String id, @RequestBody CreditCard card) {
        return creditCardService.updateCard(id, card)
                .map(ResponseEntity::ok)
                .orElse(ResponseEntity.notFound().build());
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Map<String, Object>> deleteCard(@PathVariable String id) {
        boolean deleted = creditCardService.deleteCard(id);
        if (deleted) {
            return ResponseEntity.ok(Map.of("status", "SUCCESS", "id", id));
        }
        return ResponseEntity.notFound().build();
    }

    @GetMapping("/recommend")
    public ResponseEntity<List<CreditCardService.CardRecommendation>> recommendCard(
            @RequestParam String category,
            @RequestParam(defaultValue = "1000") BigDecimal amount) {
        return ResponseEntity.ok(creditCardService.recommendCard(category, amount));
    }
}
