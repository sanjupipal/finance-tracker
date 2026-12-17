package com.financetracker.ai.service;

import com.financetracker.ai.config.CurrentUser;
import com.financetracker.ai.domain.entity.Account;
import com.financetracker.ai.domain.entity.HouseholdPreference;
import com.financetracker.ai.domain.entity.MerchantRule;
import com.financetracker.ai.ingestion.profile.BankProfileRegistry;
import com.financetracker.ai.repository.jpa.AccountRepository;
import com.financetracker.ai.repository.jpa.HouseholdPreferenceRepository;
import com.financetracker.ai.repository.jpa.MerchantRuleRepository;
import com.financetracker.ai.repository.jpa.PersonRepository;
import com.financetracker.ai.service.settings.MerchantRuleEngineService;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.UUID;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Resolves accounts, person attribution, and merchant categories from existing rules
 * without creating noisy MerchantRules during raw ingestion (rules are created on user confirmation).
 */
@Slf4j
@Service
public class AutoReferenceService {
    private final AccountRepository accounts;
    private final MerchantRuleRepository rules;
    private final PersonRepository persons;
    private HouseholdPreferenceRepository householdPrefRepo;

    @Autowired(required = false)
    public void setHouseholdPrefRepo(HouseholdPreferenceRepository repo) {
        this.householdPrefRepo = repo;
    }

    @Autowired
    public AutoReferenceService(AccountRepository accounts, MerchantRuleRepository rules,
            PersonRepository persons) {
        this.accounts = accounts;
        this.rules = rules;
        this.persons = persons;
    }

    public record AutoResolveResult(
            String accountId,
            String personId,
            String categoryId,
            boolean accountCreated,
            boolean matchedExistingRule) {}

    @Transactional
    public AutoResolveResult resolve(
            String institution, String accountHint, String accountType, String merchant) {
        AccountMatch accMatch = resolveAccount(institution, accountHint, accountType);
        CategoryMatch catMatch = resolveCategory(merchant);
        return new AutoResolveResult(
                accMatch.accountId(), accMatch.personId(), catMatch.categoryId(),
                accMatch.created(), catMatch.matchedRule());
    }

    private record AccountMatch(String accountId, String personId, boolean created) {}
    private record CategoryMatch(String categoryId, boolean matchedRule) {}

    private AccountMatch resolveAccount(String institution, String accountHint, String accountType) {
        if (institution == null || institution.isBlank()) {
            return new AccountMatch(null, null, false);
        }
        String type = accountType != null ? accountType : "BANK";
        String hint = accountHint != null ? accountHint.trim() : "";

        Account existing = findMatchingAccount(institution, hint, type);
        if (existing != null) {
            return new AccountMatch(existing.getId(), existing.getPersonId(), false);
        }

        String accountId = UUID.randomUUID().toString();
        String name = institution + " " + (type.equals("CREDIT_CARD") ? "Credit Card" : "Account")
                + (hint.isEmpty() ? "" : " (..." + hint + ")");
        String personId = persons.findByOwnerUserId(CurrentUser.requireUserId()).stream().findFirst().map(p -> p.getId()).orElse(null);
        Account acc = new Account(accountId, name, institution, type, personId);
        if (hint.matches("\\d{4}")) acc.setLast4(hint);
        accounts.save(acc);
        log.info("Auto-created account: {} ({}) for institution {}", name, accountId, institution);
        return new AccountMatch(accountId, personId, true);
    }

    public Account findMatchingAccount(String institution, String accountHint, String accountType) {
        if (institution == null || institution.isBlank()) return null;
        String type = accountType != null ? accountType : "BANK";
        String hint = accountHint != null ? accountHint.trim() : "";
        String reqKey = BankProfileRegistry.canonicalBankKey(institution);
        for (Account acc : accounts.findByOwnerUserId(CurrentUser.requireUserId())) {
            String accKey = BankProfileRegistry.canonicalBankKey(acc.getInstitution());
            boolean instMatch = acc.getInstitution() != null
                    && (acc.getInstitution().equalsIgnoreCase(institution) || (!reqKey.isEmpty() && reqKey.equals(accKey)));
            boolean typeMatch = acc.getAccountType() != null
                    && acc.getAccountType().equalsIgnoreCase(type);
            boolean hintMatch = hint.isEmpty()
                    || (acc.getLast4() != null && acc.getLast4().equalsIgnoreCase(hint))
                    || (acc.getName() != null && acc.getName().contains("..." + hint));
            if (instMatch && (typeMatch || !hint.isEmpty()) && hintMatch) {
                return acc;
            }
        }
        return null;
    }

    public String suggestCategoryId(String merchant) {
        return resolveCategory(merchant).categoryId();
    }

    private CategoryMatch resolveCategory(String merchant) {
        if (merchant == null || merchant.isBlank() || "UNKNOWN".equalsIgnoreCase(merchant)) {
            return new CategoryMatch(null, false);
        }
        HouseholdPreference pref = householdPrefRepo != null
                ? householdPrefRepo.findById("DEFAULT").orElse(null) : null;
        boolean rulesEnabled = pref == null || pref.isEnableMerchantRules();
        String upperMerchant = merchant.toUpperCase(Locale.ROOT);
        if (rulesEnabled) {
            List<MerchantRule> existingRules = rules.findAll().stream()
                    .filter(MerchantRule::isActive)
                    .sorted(Comparator
                            .comparingInt((MerchantRule r) -> "EXACT".equalsIgnoreCase(r.getMatchType()) ? 0 : 1)
                            .thenComparingInt(MerchantRule::getPriority))
                    .toList();
            for (MerchantRule r : existingRules) {
                if (MerchantRuleEngineService.matchesPattern(
                        r.getPattern(), r.getMatchType(), merchant, merchant)) {
                    return new CategoryMatch(r.getCategoryId(), true);
                }
            }
        }
        String inferred = inferCategoryId(upperMerchant);
        if (inferred == null && pref != null && pref.getDefaultUnmatchedCategoryId() != null
                && !pref.getDefaultUnmatchedCategoryId().isBlank()) {
            inferred = pref.getDefaultUnmatchedCategoryId();
        }
        return new CategoryMatch(inferred, false);
    }

    String inferCategoryId(String merchantUpper) {
        if (containsAny(merchantUpper, "SWIGGY", "ZOMATO", "RESTAURANT", "FOOD", "DINING", "CAFE",
                "PIZZA", "BURGER", "DOMINOS", "MCDONALDS", "KFC", "BAKERY")) {
            return "W01";
        }
        if (containsAny(merchantUpper, "UBER", "OLA", "RAPIDO", "METRO", "BUS", "TAXI", "PETROL",
                "DIESEL", "FUEL", "PARKING", "TOLL", "IRCTC", "RAIL", "INDIGO", "AIRLINE")) {
            return "W03";
        }
        if (containsAny(merchantUpper, "AMAZON", "FLIPKART", "MYNTRA", "AJIO", "SHOPPING",
                "MALL", "STORE", "MART", "ZARA", "UNIQLO", "NIKE")) {
            return "W02";
        }
        if (containsAny(merchantUpper, "ELECTRICITY", "GAS", "WATER", "BROADBAND", "WIFI",
                "RECHARGE", "MOBILE", "DTH", "POSTPAID", "PREPAID", "AIRTEL", "JIO", "BESCOM", "TATA POWER")) {
            return "N02";
        }
        if (containsAny(merchantUpper, "HOSPITAL", "CLINIC", "PHARMACY", "MEDICAL", "DOCTOR",
                "HEALTH", "APOLLO", "MEDPLUS", "PRACTO")) {
            return "N03";
        }
        if (containsAny(merchantUpper, "GROCERY", "BIGBASKET", "BLINKIT", "ZEPTO", "DMART",
                "RELIANCE FRESH", "VEGETABLES", "SUPERMARKET", "INSTAMART")) {
            return "N01";
        }
        if (containsAny(merchantUpper, "SALARY", "INCOME", "STIPEND", "PENSION", "DIVIDEND")) {
            return "INC01";
        }
        if (containsAny(merchantUpper, "SIP", "MUTUAL FUND", "NIPPON", "ZERODHA", "GROWW", "MF")) {
            return "I02";
        }
        if (containsAny(merchantUpper, "GOLD", "TANISHQ", "JEWELLERY")) {
            return "I03";
        }
        return null; // Unmatched merchants route to NEEDS_REVIEW cleanly
    }

    private static boolean containsAny(String text, String... keywords) {
        for (String kw : keywords) {
            if (text.contains(kw)) return true;
        }
        return false;
    }
}
