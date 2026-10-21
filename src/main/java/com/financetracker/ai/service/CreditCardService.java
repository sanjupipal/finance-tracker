package com.financetracker.ai.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.financetracker.ai.domain.entity.CreditCard;
import com.financetracker.ai.repository.jpa.CreditCardRepository;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Slf4j
@Service
public class CreditCardService {
    private final CreditCardRepository creditCardRepository;
    private final ObjectMapper objectMapper;

    public CreditCardService(CreditCardRepository creditCardRepository, ObjectMapper objectMapper) {
        this.creditCardRepository = creditCardRepository;
        this.objectMapper = objectMapper;
    }

    public record CardRecommendation(
        String cardId,
        String cardName,
        String bankName,
        String holderName,
        String last4,
        double rewardRate,
        BigDecimal estimatedRewardAmount,
        String reason
    ) {}

    @Transactional(readOnly = true)
    public List<CreditCard> getAllCards() {
        return creditCardRepository.findAllByOrderByCreatedAtDesc();
    }

    @Transactional(readOnly = true)
    public Optional<CreditCard> getCardById(String id) {
        return creditCardRepository.findById(id);
    }

    @Transactional
    public CreditCard createCard(CreditCard card) {
        if (card.getId() == null || card.getId().isBlank()) {
            card = new CreditCard(
                UUID.randomUUID().toString(),
                card.getCardName(),
                card.getBankName(),
                card.getHolderName(),
                card.getCardNetwork(),
                card.getLast4(),
                card.getExpiryDate(),
                card.getAnnualFee(),
                card.getBillingCycleDay(),
                card.getStatus(),
                card.getRewardRules()
            );
        }
        return creditCardRepository.save(card);
    }

    @Transactional
    public Optional<CreditCard> updateCard(String id, CreditCard updated) {
        return creditCardRepository.findById(id).map(card -> {
            card.setCardName(updated.getCardName());
            card.setBankName(updated.getBankName());
            card.setHolderName(updated.getHolderName());
            card.setCardNetwork(updated.getCardNetwork());
            card.setLast4(updated.getLast4());
            card.setExpiryDate(updated.getExpiryDate());
            card.setAnnualFee(updated.getAnnualFee());
            card.setBillingCycleDay(updated.getBillingCycleDay());
            card.setStatus(updated.getStatus());
            card.setRewardRules(updated.getRewardRules());
            return creditCardRepository.save(card);
        });
    }

    @Transactional
    public boolean deleteCard(String id) {
        if (creditCardRepository.existsById(id)) {
            creditCardRepository.deleteById(id);
            return true;
        }
        return false;
    }

    @Transactional(readOnly = true)
    public List<CardRecommendation> recommendCard(String category, BigDecimal amount) {
        String catKey = category != null ? category.toUpperCase() : "DEFAULT";
        List<CreditCard> activeCards = creditCardRepository.findByStatus("ACTIVE");
        List<CardRecommendation> recommendations = new ArrayList<>();

        for (CreditCard card : activeCards) {
            double rate = 0.01; // default 1%
            try {
                if (card.getRewardRules() != null && !card.getRewardRules().isBlank()) {
                    JsonNode rules = objectMapper.readTree(card.getRewardRules());
                    if (rules.has(catKey)) {
                        rate = rules.get(catKey).asDouble(0.01);
                    } else if (rules.has("DEFAULT")) {
                        rate = rules.get("DEFAULT").asDouble(0.01);
                    }
                }
            } catch (Exception e) {
                log.warn("Error parsing reward rules for card: {}", card.getCardName(), e);
            }

            BigDecimal rewardAmt = amount.multiply(BigDecimal.valueOf(rate)).setScale(2, RoundingMode.HALF_UP);
            String reason = String.format("Offers %.1f%% return for %s", rate * 100, category);
            recommendations.add(new CardRecommendation(
                card.getId(),
                card.getCardName(),
                card.getBankName(),
                card.getHolderName(),
                card.getLast4(),
                rate,
                rewardAmt,
                reason
            ));
        }

        recommendations.sort((a, b) -> Double.compare(b.rewardRate(), a.rewardRate()));
        return recommendations;
    }
}
