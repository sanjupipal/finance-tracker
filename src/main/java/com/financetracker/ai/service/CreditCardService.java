package com.financetracker.ai.service;

import com.financetracker.ai.domain.entity.CreditCard;
import com.financetracker.ai.repository.jpa.CreditCardRepository;
import java.math.BigDecimal;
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

    public CreditCardService(CreditCardRepository creditCardRepository) {
        this.creditCardRepository = creditCardRepository;
    }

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
}
