package com.financetracker.ai.ingestion.service;

import com.financetracker.ai.config.CurrentUser;
import com.financetracker.ai.domain.entity.CreditCard;
import com.financetracker.ai.domain.entity.StatementImport;
import com.financetracker.ai.ingestion.profile.BankProfileRegistry;
import com.financetracker.ai.repository.jpa.CreditCardRepository;
import org.springframework.stereotype.Component;

/**
 * Applies a committed credit-card statement's total due and minimum due to the matching card.
 * Only cards owned by the authenticated user are candidates.
 */
@Component
class CreditCardDuesUpdater {

    private final CreditCardRepository cardRepo;

    CreditCardDuesUpdater(CreditCardRepository cardRepo) {
        this.cardRepo = cardRepo;
    }

    public void apply(StatementImport imp, String accountId) {
        String owner = CurrentUser.requireUserId();
        String stmtBankKey = BankProfileRegistry.canonicalBankKey(imp.getDetectedBank());
        java.util.List<CreditCard> cards = cardRepo.findByOwnerUserId(owner);
        String accountHint = imp.getAccountHint() != null ? imp.getAccountHint().trim() : null;

        java.util.List<CreditCard> last4Matches = cards.stream()
                .filter(card -> accountHint != null && accountHint.equals(card.getLast4()))
                .toList();
        if (last4Matches.size() == 1) {
            CreditCard card = last4Matches.get(0);
            String cardBankKey = BankProfileRegistry.canonicalBankKey(card.getBankName());
            if (stmtBankKey.isEmpty() || cardBankKey.isEmpty() || stmtBankKey.equals(cardBankKey)) {
                card.setStatementBalance(imp.getTotalDue());
                if (imp.getMinDue() != null) card.setMinDue(imp.getMinDue());
                cardRepo.saveAndFlush(card);
                return;
            }
        }

        java.util.List<CreditCard> bankMatches = last4Matches.stream()
                .filter(card -> {
                    String cardBankKey = BankProfileRegistry.canonicalBankKey(card.getBankName());
                    return stmtBankKey.isEmpty() || cardBankKey.isEmpty() || stmtBankKey.equals(cardBankKey);
                })
                .toList();
        if (bankMatches.size() == 1) {
            CreditCard card = bankMatches.get(0);
            card.setStatementBalance(imp.getTotalDue());
            if (imp.getMinDue() != null) card.setMinDue(imp.getMinDue());
            cardRepo.saveAndFlush(card);
            return;
        }

        if (accountHint == null || accountHint.isBlank()) {
            java.util.List<CreditCard> accountMatches = cards.stream()
                    .filter(card -> accountId != null && accountId.equals(card.getAccountId()))
                    .toList();
            if (accountMatches.size() == 1) {
                CreditCard card = accountMatches.get(0);
                card.setStatementBalance(imp.getTotalDue());
                if (imp.getMinDue() != null) card.setMinDue(imp.getMinDue());
                cardRepo.saveAndFlush(card);
                return;
            }
        }

        if (!last4Matches.isEmpty()) return;
        if (accountHint == null || accountHint.isBlank()) return;

        String bankName = imp.getDetectedBank() != null && !imp.getDetectedBank().isBlank()
                ? imp.getDetectedBank() : "Credit Card";
        CreditCard created = new CreditCard(
                java.util.UUID.randomUUID().toString(),
                bankName + " Card",
                bankName,
                "User",
                "UNKNOWN",
                accountHint,
                null,
                java.math.BigDecimal.ZERO,
                null,
                "ACTIVE",
                null);
        created.setAccountId(accountId);
        created.setStatementBalance(imp.getTotalDue());
        if (imp.getMinDue() != null) created.setMinDue(imp.getMinDue());
        cardRepo.saveAndFlush(created);
    }
}
