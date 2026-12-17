package com.financetracker.ai.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.financetracker.ai.config.CurrentUser;
import com.financetracker.ai.domain.entity.Account;
import com.financetracker.ai.domain.entity.CreditCard;
import com.financetracker.ai.domain.entity.Transaction;
import com.financetracker.ai.dto.CreditCardDto.CreditCardRequest;
import com.financetracker.ai.dto.CreditCardDto.CreditCardView;
import com.financetracker.ai.dto.CreditCardDto.RecordCardPaymentRequest;
import com.financetracker.ai.dto.DtoMapper;
import com.financetracker.ai.exception.ResourceNotFoundException;
import com.financetracker.ai.repository.jpa.AccountRepository;
import com.financetracker.ai.repository.jpa.CreditCardRepository;
import com.financetracker.ai.repository.jpa.JpaTransactionRepository;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Slf4j
@Service
public class CreditCardService {
    private final CreditCardRepository creditCardRepository;
    private final ObjectMapper objectMapper;
    private AccountRepository accountRepo;
    private JpaTransactionRepository txRepo;

    public CreditCardService(CreditCardRepository creditCardRepository, ObjectMapper objectMapper) {
        this.creditCardRepository = creditCardRepository;
        this.objectMapper = objectMapper;
    }

    @Autowired(required = false)
    public void setPaymentDeps(AccountRepository accountRepo, JpaTransactionRepository txRepo) {
        this.accountRepo = accountRepo;
        this.txRepo = txRepo;
    }

    public record CardRecommendation(
        String cardId, String cardName, String bankName, String holderName,
        String last4, double rewardRate, BigDecimal estimatedRewardAmount, String reason
    ) {}

    @Transactional(readOnly = true)
    public List<CreditCardView> getAllCardViews() {
        return getAllCards().stream().map(DtoMapper::toView).toList();
    }

    @Transactional(readOnly = true)
    public CreditCardView getCardView(String id) {
        return DtoMapper.toView(OwnedAccess.require(creditCardRepository.findById(id),
                CreditCard::getOwnerUserId, "Credit card", id));
    }

    @Transactional
    public CreditCardView createCardView(CreditCardRequest req) {
        return DtoMapper.toView(createCard(fromRequest(req)));
    }

    @Transactional
    public CreditCardView updateCardView(String id, CreditCardRequest req) {
        return updateCard(id, fromRequest(req))
                .map(DtoMapper::toView)
                .orElseThrow(() -> new ResourceNotFoundException("Credit card not found: " + id));
    }

    @Transactional
    public CreditCardView recordPaymentView(String cardId, RecordCardPaymentRequest req) {
        return DtoMapper.toView(recordPayment(cardId, req));
    }

    @Transactional
    public void deleteCardOrThrow(String id) {
        if (!deleteCard(id)) {
            throw new ResourceNotFoundException("Credit card not found: " + id);
        }
    }

    @Transactional(readOnly = true)
    public List<CreditCard> getAllCards() {
        return creditCardRepository.findByOwnerUserIdOrderByCreatedAtDesc(CurrentUser.requireUserId());
    }

    @Transactional(readOnly = true)
    public Optional<CreditCard> getCardById(String id) {
        return creditCardRepository.findById(id)
                .filter(card -> OwnedAccess.isOwned(card, CreditCard::getOwnerUserId));
    }

    @Transactional
    public CreditCard createCard(CreditCard card) {
        CreditCard toSave = card;
        if (card.getId() == null || card.getId().isBlank()) {
            toSave = new CreditCard(
                    UUID.randomUUID().toString(), card.getCardName(), card.getBankName(),
                    card.getHolderName(), card.getCardNetwork(), card.getLast4(),
                    card.getExpiryDate(), card.getAnnualFee(), card.getBillingCycleDay(),
                    card.getStatus(), card.getRewardRules());
            copyV12Fields(card, toSave);
        }
        return creditCardRepository.save(toSave);
    }

    @Transactional
    public Optional<CreditCard> updateCard(String id, CreditCard updated) {
        return creditCardRepository.findById(id).filter(card -> OwnedAccess.isOwned(card, CreditCard::getOwnerUserId)).map(card -> {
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
            copyV12Fields(updated, card);
            return creditCardRepository.save(card);
        });
    }

    @Transactional
    public CreditCard recordPayment(String cardId, RecordCardPaymentRequest req) {
        CreditCard card = OwnedAccess.require(creditCardRepository.findById(cardId), CreditCard::getOwnerUserId, "Credit card", cardId);
        BigDecimal paid = req.amount().setScale(2, RoundingMode.HALF_UP);
        BigDecimal currStmt = card.getStatementBalance() != null ? card.getStatementBalance() : BigDecimal.ZERO;
        BigDecimal currMin = card.getMinDue() != null ? card.getMinDue() : BigDecimal.ZERO;
        card.setStatementBalance(currStmt.subtract(paid).max(BigDecimal.ZERO).setScale(2, RoundingMode.HALF_UP));
        card.setMinDue(currMin.subtract(paid).max(BigDecimal.ZERO).setScale(2, RoundingMode.HALF_UP));
        CreditCard saved = creditCardRepository.save(card);

        if (txRepo != null) {
            LocalDate payDate = req.paymentDate() != null ? req.paymentDate() : LocalDate.now();
            Transaction tx = new Transaction(
                    UUID.randomUUID().toString(), payDate.atStartOfDay().plusHours(12),
                    paid, "TRANSFER", "MANUAL", "CONFIRMED");
            tx.setSubtype("CC_PAYMENT");
            tx.setMerchant(card.getCardName() + " Payment");
            tx.setCategoryId("TRF01");
            if (req.sourceAccountId() != null && !req.sourceAccountId().isBlank()) {
                tx.setAccountId(req.sourceAccountId());
                if (accountRepo != null) {
                    accountRepo.findById(req.sourceAccountId())
                        .filter(acc -> OwnedAccess.isOwned(acc, Account::getOwnerUserId))
                        .ifPresent(acc -> {
                        tx.setPersonId(acc.getPersonId());
                        if (acc.getCurrentBalance() != null) {
                            acc.setCurrentBalance(acc.getCurrentBalance().subtract(paid)
                                    .setScale(2, RoundingMode.HALF_UP));
                            accountRepo.save(acc);
                        }
                    });
                }
            }
            tx.setNotes(req.notes() != null && !req.notes().isBlank()
                    ? req.notes() : "Card statement payment for •••• " + card.getLast4());
            txRepo.save(tx);
        }
        return saved;
    }

    @Transactional
    public boolean deleteCard(String id) {
        return creditCardRepository.findById(id)
                .filter(card -> OwnedAccess.isOwned(card, CreditCard::getOwnerUserId))
                .map(card -> {
                    creditCardRepository.delete(card);
                    return true;
                })
                .orElse(false);
    }

    @Transactional(readOnly = true)
    public List<CardRecommendation> recommendCard(String category, BigDecimal amount) {
        String catKey = category != null ? category.toUpperCase() : "DEFAULT";
        List<CreditCard> activeCards = creditCardRepository.findByOwnerUserIdAndStatus(CurrentUser.requireUserId(), "ACTIVE");
        List<CardRecommendation> recommendations = new ArrayList<>();
        for (CreditCard card : activeCards) {
            double rate = 0.01;
            try {
                if (card.getRewardRules() != null && !card.getRewardRules().isBlank()) {
                    JsonNode rules = objectMapper.readTree(card.getRewardRules());
                    if (rules.has(catKey)) rate = rules.get(catKey).asDouble(0.01);
                    else if (rules.has("DEFAULT")) rate = rules.get("DEFAULT").asDouble(0.01);
                }
            } catch (Exception e) {
                log.warn("Error parsing reward rules for card: {}", card.getCardName(), e);
            }
            BigDecimal rewardAmt = amount.multiply(BigDecimal.valueOf(rate)).setScale(2, RoundingMode.HALF_UP);
            recommendations.add(new CardRecommendation(
                    card.getId(), card.getCardName(), card.getBankName(), card.getHolderName(),
                    card.getLast4(), rate, rewardAmt,
                    String.format("Offers %.1f%% return for %s", rate * 100, category)));
        }
        recommendations.sort((a, b) -> Double.compare(b.rewardRate(), a.rewardRate()));
        return recommendations;
    }

    private static void copyV12Fields(CreditCard src, CreditCard dst) {
        dst.setAccountId(src.getAccountId() != null && !src.getAccountId().isBlank() ? src.getAccountId() : null);
        if (src.getStatementBalance() != null) dst.setStatementBalance(src.getStatementBalance());
        if (src.getMinDue() != null) dst.setMinDue(src.getMinDue());
        dst.setDueDay(src.getDueDay());
        dst.setCreditLimit(src.getCreditLimit());
    }

    private static CreditCard fromRequest(CreditCardRequest req) {
        CreditCard c = new CreditCard(
                null, req.cardName(), req.bankName(), req.holderName(),
                req.cardNetwork(), req.last4(), req.expiryDate(),
                req.annualFee(), req.billingCycleDay(), req.status(), req.rewardRules());
        c.setAccountId(req.accountId());
        if (req.statementBalance() != null) c.setStatementBalance(req.statementBalance());
        if (req.minDue() != null) c.setMinDue(req.minDue());
        c.setDueDay(req.dueDay());
        c.setCreditLimit(req.creditLimit());
        return c;
    }
}
