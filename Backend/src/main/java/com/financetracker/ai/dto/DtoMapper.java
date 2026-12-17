package com.financetracker.ai.dto;

import com.financetracker.ai.domain.entity.Account;
import com.financetracker.ai.domain.entity.Category;
import com.financetracker.ai.domain.entity.CreditCard;
import com.financetracker.ai.domain.entity.FinancialSourceDocument;
import com.financetracker.ai.domain.entity.Goal;
import com.financetracker.ai.domain.entity.ImportBatch;
import com.financetracker.ai.domain.entity.Investment;
import com.financetracker.ai.domain.entity.MerchantRule;
import com.financetracker.ai.domain.entity.Person;
import com.financetracker.ai.domain.entity.Transaction;
import com.financetracker.ai.domain.entity.TransactionSplit;
import com.financetracker.ai.dto.Views.AccountView;
import com.financetracker.ai.dto.Views.CategoryView;
import com.financetracker.ai.dto.Views.ImportBatchView;
import com.financetracker.ai.dto.Views.InvestmentView;
import com.financetracker.ai.dto.Views.PersonView;
import com.financetracker.ai.dto.Views.RuleView;
import java.util.List;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

/** Explicit entity → DTO conversions. No reflection mapping library. */
public final class DtoMapper {
    private static final Logger log = LoggerFactory.getLogger(DtoMapper.class);

    private DtoMapper() {}

    public static TransactionResponse toResponse(Transaction tx) {
        return toResponse(tx, List.of(), List.of());
    }

    public static TransactionResponse toResponse(
            Transaction tx, List<TransactionSplit> splits, List<String> tags) {
        String categoryName = null;
        try {
            categoryName = tx.getCategory() != null ? tx.getCategory().getName() : null;
        } catch (Exception e) {
            log.debug("Lazy association unavailable for transaction {}; categoryName unavailable",
                tx.getId());
        }
        List<TransactionResponse.SplitView> splitViews = splits.stream()
                .map(s -> new TransactionResponse.SplitView(
                        s.getId(), s.getCategoryId(), s.getAmount(), s.getNotes()))
                .toList();
        return new TransactionResponse(
            tx.getId(), tx.getTxDate(), tx.getAmount(), tx.getCurrency(), tx.getType(),
            tx.getMerchant(), tx.getCategoryId(), categoryName, tx.getPersonId(),
            tx.getAccountId(), tx.getSource(), tx.getConfidence(), tx.getStatus(), tx.getNotes(),
            tx.getPaymentMethod(), tx.getReferenceId(), tx.getLinkedTransactionId(),
            tx.getSourceDocumentId(), tx.getRawMessageId(), tx.getBillId(), tx.isSplit(),
            tx.getSubtype(), splitViews, tags,
            tx.getFlowDirection(), tx.getEconomicClass(), tx.getSourceEvidenceJson());
    }

    public static GoalSummary toSummary(Goal goal) {
        return new GoalSummary(goal.getId(), goal.getName(), goal.getTargetAmount(),
            goal.getCurrentAmount(), goal.getMonthlyContribution(), goal.getTargetDate(), goal.getStatus());
    }

    public static CategoryView toView(Category c) {
        return new CategoryView(c.getId(), c.getName(), c.getGroupType());
    }

    public static PersonView toView(Person p) {
        return new PersonView(p.getId(), p.getName(), p.getMonthlyIncome());
    }

    public static AccountView toView(Account a) {
        return new AccountView(a.getId(), a.getName(), a.getInstitution(), a.getAccountType(),
                a.getPersonId(), a.getCurrentBalance(), a.getCreditLimit(), a.isIncludeInSafeToSpend());
    }

    public static RuleView toView(MerchantRule r) {
        String catName = null;
        try {
            catName = r.getCategory() != null ? r.getCategory().getName() : null;
        } catch (Exception ignored) { /* lazy category unavailable */ }
        return new RuleView(r.getId(), r.getPattern(), r.getMerchantName(), r.getCategoryId(), catName);
    }

    public static InvestmentView toView(Investment i) {
        return new InvestmentView(i.getId(), i.getInvestmentDate(), i.getName(), i.getType(),
                i.getContributionAmount(), i.getPersonId(), i.getAccountId(), i.getNotes());
    }

    public static ImportBatchView toView(ImportBatch b) {
        return new ImportBatchView(b.getSource(), b.getTotalMessages(), b.getSuccessfulMessages(),
            b.getReviewMessages(), b.getStatus(), b.getAccountsCreated(), b.getRulesCreated());
    }

    public static CreditCardDto.CreditCardView toView(CreditCard c) {
        return new CreditCardDto.CreditCardView(
                c.getId(), c.getCardName(), c.getBankName(), c.getHolderName(),
                c.getCardNetwork(), c.getLast4(), c.getExpiryDate(), c.getAnnualFee(),
                c.getBillingCycleDay(), c.getStatus(), c.getRewardRules(),
                c.getAccountId(), c.getStatementBalance(), c.getMinDue(), c.getDueDay(),
                c.getCreditLimit(), c.getCreatedAt());
    }

    public static SourceDocumentView toView(FinancialSourceDocument d) {
        return new SourceDocumentView(
                d.getId(), d.getConnectionId(), d.getSourceProvider(), d.getProviderMessageId(),
                d.getDocumentType(), d.getStatementPeriod(), d.getProcessingStatus(),
                d.getExtractionMetadata(), d.getErrorCode(), d.getDocDate(), d.getCreatedAt());
    }

    public record SourceDocumentView(
            String id, String connectionId, String sourceProvider, String providerMessageId,
            String documentType, String statementPeriod, String processingStatus,
            String extractionMetadata, String errorCode,
            java.time.LocalDateTime docDate, java.time.LocalDateTime createdAt) {}
}
