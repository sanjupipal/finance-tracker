package com.financetracker.ai.dto;

import com.financetracker.ai.domain.entity.Account;
import com.financetracker.ai.domain.entity.Category;
import com.financetracker.ai.domain.entity.Goal;
import com.financetracker.ai.domain.entity.ImportBatch;
import com.financetracker.ai.domain.entity.Investment;
import com.financetracker.ai.domain.entity.MerchantRule;
import com.financetracker.ai.domain.entity.Person;
import com.financetracker.ai.domain.entity.Transaction;
import com.financetracker.ai.dto.Views.AccountView;
import com.financetracker.ai.dto.Views.CategoryView;
import com.financetracker.ai.dto.Views.ImportBatchView;
import com.financetracker.ai.dto.Views.InvestmentView;
import com.financetracker.ai.dto.Views.PersonView;
import com.financetracker.ai.dto.Views.RuleView;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

/** Explicit entity → DTO conversions. No reflection mapping library. */
public final class DtoMapper {
    private static final Logger log = LoggerFactory.getLogger(DtoMapper.class);

    private DtoMapper() {}

    public static TransactionResponse toResponse(Transaction tx) {
        String categoryName = null;
        try {
            categoryName = tx.getCategory() != null ? tx.getCategory().getName() : null;
        } catch (Exception e) {
            log.debug("Lazy association unavailable for transaction {}; categoryName unavailable",
                tx.getId());
        }
        return new TransactionResponse(
            tx.getId(), tx.getTxDate(), tx.getAmount(), tx.getCurrency(), tx.getType(),
            tx.getMerchant(), tx.getCategoryId(), categoryName, tx.getPersonId(),
            tx.getAccountId(), tx.getSource(), tx.getConfidence(), tx.getStatus(), tx.getNotes());
    }

    public static GoalSummary toSummary(Goal goal) {
        return new GoalSummary(goal.getId(), goal.getName(), goal.getTargetAmount(),
            goal.getCurrentAmount(), goal.getMonthlyContribution(), goal.getStatus());
    }

    public static CategoryView toView(Category c) {
        return new CategoryView(c.getId(), c.getName(), c.getGroupType());
    }

    public static PersonView toView(Person p) {
        return new PersonView(p.getId(), p.getName(), p.getMonthlyIncome());
    }

    public static AccountView toView(Account a) {
        return new AccountView(a.getId(), a.getName(), a.getInstitution(), a.getAccountType());
    }

    public static RuleView toView(MerchantRule r) {
        return new RuleView(r.getPattern(), r.getMerchantName(), r.getCategoryId());
    }

    public static InvestmentView toView(Investment i) {
        return new InvestmentView(i.getInvestmentDate(), i.getName(), i.getType(), i.getContributionAmount());
    }

    public static ImportBatchView toView(ImportBatch b) {
        return new ImportBatchView(b.getSource(), b.getTotalMessages(), b.getSuccessfulMessages(),
            b.getReviewMessages(), b.getStatus(), b.getAccountsCreated(), b.getRulesCreated());
    }
}
