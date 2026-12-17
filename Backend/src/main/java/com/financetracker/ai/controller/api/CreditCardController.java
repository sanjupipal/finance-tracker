package com.financetracker.ai.controller.api;

import com.financetracker.ai.dto.CreditCardDto.CreditCardRequest;
import com.financetracker.ai.dto.CreditCardDto.CreditCardView;
import com.financetracker.ai.dto.CreditCardDto.RecordCardPaymentRequest;
import com.financetracker.ai.service.CreditCardService;
import jakarta.validation.Valid;
import java.math.BigDecimal;
import java.util.List;
import org.springframework.http.HttpStatus;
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

@RestController
@RequestMapping("/api/v1/credit-cards")
public class CreditCardController {
    private final CreditCardService creditCardService;

    public CreditCardController(CreditCardService creditCardService) {
        this.creditCardService = creditCardService;
    }

    @GetMapping
    public ResponseEntity<List<CreditCardView>> getAllCards() {
        return ResponseEntity.ok(creditCardService.getAllCardViews());
    }

    @GetMapping("/{id}")
    public ResponseEntity<CreditCardView> getCardById(@PathVariable String id) {
        return ResponseEntity.ok(creditCardService.getCardView(id));
    }

    @PostMapping
    public ResponseEntity<CreditCardView> createCard(@Valid @RequestBody CreditCardRequest req) {
        return ResponseEntity.status(HttpStatus.CREATED).body(creditCardService.createCardView(req));
    }

    @PutMapping("/{id}")
    public ResponseEntity<CreditCardView> updateCard(
            @PathVariable String id, @Valid @RequestBody CreditCardRequest req) {
        return ResponseEntity.ok(creditCardService.updateCardView(id, req));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> deleteCard(@PathVariable String id) {
        creditCardService.deleteCardOrThrow(id);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/{id}/record-payment")
    public ResponseEntity<CreditCardView> recordPayment(
            @PathVariable String id, @Valid @RequestBody RecordCardPaymentRequest req) {
        return ResponseEntity.ok(creditCardService.recordPaymentView(id, req));
    }

    @GetMapping("/recommend")
    public ResponseEntity<List<CreditCardService.CardRecommendation>> recommendCard(
            @RequestParam String category,
            @RequestParam(defaultValue = "1000") BigDecimal amount) {
        return ResponseEntity.ok(creditCardService.recommendCard(category, amount));
    }
}
