package com.financetracker.ai.ai.rag;

import com.financetracker.ai.ai.rag.RagModels.RagOutcome;
import com.financetracker.ai.domain.engine.PeriodRange;
import com.financetracker.ai.domain.entity.Category;
import com.financetracker.ai.dto.ChatMessageRequest.UiContext;
import com.financetracker.ai.repository.jpa.CategoryRepository;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

/**
 * Classifies financial assistant questions into Type A (structured analytics),
 * Type B (semantic full-text document retrieval), or Type C (hybrid) with UI-context
 * awareness and safe multi-turn filter inheritance.
 */
@Component
public class QueryIntentRouter {

    private static final Pattern MERCHANT_PHRASE = Pattern.compile(
            "(?:on|at|to|from|for)\\s+([A-Za-z][A-Za-z0-9 .&'-]{2,24})");

    private final DatePeriodParser periodParser;
    private final RagQueryHandlers handlers;
    private RagExtraHandlers extraHandlers;
    private CategoryRepository categoryRepo;

    public QueryIntentRouter(DatePeriodParser periodParser, RagQueryHandlers handlers) {
        this.periodParser = periodParser;
        this.handlers = handlers;
    }

    @Autowired(required = false)
    public void setExtraDeps(RagExtraHandlers extraHandlers, CategoryRepository categoryRepo) {
        this.extraHandlers = extraHandlers;
        this.categoryRepo = categoryRepo;
    }

    public RagOutcome route(String question, ConversationFilterState previousState) {
        return route(question, previousState, null);
    }

    public RagOutcome route(
            String question, ConversationFilterState previousState, UiContext uiContext) {
        String q = question != null ? question.trim() : "";
        String lower = q.toLowerCase(Locale.ROOT);
        boolean reset = uiContext != null && Boolean.TRUE.equals(uiContext.resetScope());
        ConversationFilterState effectivePrev = reset ? null : previousState;

        var parsedPeriod = periodParser.parse(q, effectivePrev);
        PeriodRange range = parsedPeriod.range();
        if (!parsedPeriod.explicitInQuestion() && effectivePrev == null && uiContext != null) {
            boolean hasMonth = uiContext.yearMonth() != null && !uiContext.yearMonth().isBlank();
            boolean hasType = uiContext.periodType() != null && !uiContext.periodType().isBlank();
            boolean hasCustom = uiContext.fromDate() != null && !uiContext.fromDate().isBlank()
                    && uiContext.toDate() != null && !uiContext.toDate().isBlank();
            if (hasMonth || hasType || hasCustom) {
                String pType = hasType ? uiContext.periodType() : "MONTH";
                range = PeriodRange.resolve(pType, uiContext.yearMonth(),
                        uiContext.fromDate(), uiContext.toDate());
            }
        }

        String personId = resolvePersonId(uiContext, effectivePrev);
        ConversationFilterState nextState = new ConversationFilterState(
                range.periodType(), range.label(),
                range.startInclusive().toLocalDate().toString(),
                range.endExclusive().minusSeconds(1).toLocalDate().toString(),
                personId, null, null, null);

        if (lower.contains("safe") && lower.contains("spend")
                || lower.contains("safely spend") || lower.contains("before the month ends")) {
            return handlers.safeToSpend(range, personId, withRoute(nextState, "TYPE_A", null, null));
        }
        if ((lower.contains("bill") && (lower.contains("due") || lower.contains("upcoming") || lower.contains("next")))
                || lower.contains("next 15 days")) {
            return handlers.upcomingBills(range, 15, withRoute(nextState, "TYPE_A", null, null));
        }
        if (lower.contains("recurring") || lower.contains("subscription") || lower.contains("forgotten")) {
            return handlers.recurringExpenses(range, withRoute(nextState, "TYPE_A", null, null));
        }
        if (lower.contains("refund")) {
            return handlers.refunds(range, personId, withRoute(nextState, "TYPE_A", null, null));
        }
        if (lower.contains("why") && (lower.contains("higher") || lower.contains("increase")
                || lower.contains("spike") || lower.contains("over"))) {
            return handlers.whySpendingHigher(range, personId, withRoute(nextState, "TYPE_C", null, null));
        }
        if (extraHandlers != null) {
            RagOutcome extra = tryExtraRoutes(lower, q, range, personId, nextState);
            if (extra != null) return extra;
        }
        if (lower.contains("more than once") || lower.contains("repeated merchant")) {
            return handlers.whySpendingHigher(range, personId, withRoute(nextState, "TYPE_A", null, null));
        }

        List<String> matchedCats = detectCategories(lower);
        if (matchedCats.isEmpty() && uiContext != null && uiContext.categoryId() != null
                && !uiContext.categoryId().isBlank() && lower.contains("explain")) {
            matchedCats.add(uiContext.categoryId());
        }
        boolean mentionsDoc = lower.contains("bill") || lower.contains("statement")
                || lower.contains("receipt") || lower.contains("invoice")
                || lower.contains("email") || lower.contains("find ")
                || lower.contains("insurance") || lower.contains("electricity");

        if (matchedCats.size() >= 2 && (lower.contains("versus") || lower.contains(" vs "))) {
            return handlers.categoryOrComparison(range, personId, matchedCats.get(0),
                    matchedCats.get(1), parsedPeriod.trailingMonths(), false, q,
                    withRoute(nextState, "TYPE_A", null, null));
        }
        if (matchedCats.size() == 1) {
            String catId = matchedCats.get(0);
            String rt = mentionsDoc ? "TYPE_C" : "TYPE_A";
            return handlers.categoryOrComparison(range, personId, catId,
                    null, parsedPeriod.trailingMonths(), mentionsDoc, q,
                    withRoute(nextState, rt, catId, null));
        }
        if (lower.contains("categor") || lower.contains("breakdown")) {
            return handlers.categoryOrComparison(range, personId, null, null,
                    1, false, q, withRoute(nextState, "TYPE_A", null, null));
        }

        String merchant = extractMerchant(q, lower);
        if (merchant == null && !mentionsDoc && effectivePrev != null && isFollowUpPeriodQuery(lower)) {
            if (effectivePrev.categoryId() != null) {
                return handlers.categoryOrComparison(range, personId, effectivePrev.categoryId(),
                        null, parsedPeriod.trailingMonths(), false, q,
                        withRoute(nextState, "TYPE_A", effectivePrev.categoryId(), null));
            }
            if (effectivePrev.merchant() != null) {
                merchant = effectivePrev.merchant();
            }
        }
        if (merchant != null || mentionsDoc || lower.contains("transaction") || lower.contains("payment")) {
            String rt = mentionsDoc && merchant == null ? "TYPE_B" : "TYPE_C";
            return handlers.merchantOrDocs(q, merchant, range, personId, mentionsDoc,
                    withRoute(nextState, rt, null, merchant));
        }

        boolean salaryOnly = lower.contains("salary") || lower.contains("income");
        return handlers.summary(range, personId, salaryOnly, withRoute(nextState, "TYPE_A", null, null));
    }

    private RagOutcome tryExtraRoutes(
            String lower, String q, PeriodRange range, String personId, ConversationFilterState nextState) {
        if (lower.contains("largest") || lower.contains("biggest") || lower.contains("top expense")
                || lower.contains("highest expense")) {
            return extraHandlers.largestExpenses(range, personId, withRoute(nextState, "TYPE_A", null, null));
        }
        if ((lower.contains("compare") && !lower.contains(" vs ") && !lower.contains("versus"))
                || lower.contains("month over month") || lower.contains("with last month")
                || lower.contains("vs last month")) {
            return extraHandlers.periodComparison(range, personId, withRoute(nextState, "TYPE_A", null, null));
        }
        if (lower.contains("spend the most") || lower.contains("spent the most")
                || lower.contains("highest spending") || lower.contains("top categor")) {
            return extraHandlers.topCategories(range, personId, withRoute(nextState, "TYPE_A", null, null));
        }
        if (lower.contains("which card") || lower.contains("best card") || lower.contains("credit card")) {
            return extraHandlers.cardRecommendation(range, q, withRoute(nextState, "TYPE_A", null, null));
        }
        if (lower.contains("budget") || lower.contains("overspend")) {
            return extraHandlers.budgetsOverview(range, withRoute(nextState, "TYPE_A", null, null));
        }
        if (lower.contains("goal") || lower.contains("emergency fund")) {
            return extraHandlers.goalsOverview(range, withRoute(nextState, "TYPE_A", null, null));
        }
        if (lower.contains("net worth") || lower.contains("wealth") || lower.contains("invest")
                || lower.contains("portfolio") || lower.contains("asset")) {
            return extraHandlers.wealthAndInvestments(range, personId, withRoute(nextState, "TYPE_A", null, null));
        }
        if (lower.contains("forecast") || lower.contains("runway") || lower.contains("month-end")) {
            return extraHandlers.forecastAndRunway(range, withRoute(nextState, "TYPE_A", null, null));
        }
        return null;
    }

    private List<String> detectCategories(String lower) {
        List<String> cats = new ArrayList<>();
        if (lower.contains("grocer")) cats.add("N01");
        if (lower.contains("utilit") || lower.contains("electric") || lower.contains("internet")) cats.add("N02");
        if (lower.contains("health") || lower.contains("medical")) cats.add("N03");
        if (lower.contains("dining") || lower.contains("restaurant") || lower.contains("food")) cats.add("W01");
        if (lower.contains("shopping") || lower.contains("clothes")) cats.add("W02");
        if (lower.contains("travel") || lower.contains("transport") || lower.contains("flight") || lower.contains("uber")) {
            cats.add("W03");
        }
        if (lower.contains("sip") || lower.contains("mutual fund")) cats.add("I02");
        if (lower.contains("gold")) cats.add("I03");
        if (categoryRepo != null) {
            for (Category c : categoryRepo.findAll()) {
                if (c.getName() != null && lower.contains(c.getName().toLowerCase(Locale.ROOT))
                        && !cats.contains(c.getId())) {
                    cats.add(c.getId());
                }
            }
        }
        return cats;
    }

    private static String extractMerchant(String q, String lower) {
        for (String known : List.of("amazon", "swiggy", "zomato", "uber", "ola", "flipkart", "netflix", "airtel", "jio")) {
            if (lower.contains(known)) return known.toUpperCase(Locale.ROOT);
        }
        Matcher m = MERCHANT_PHRASE.matcher(q);
        if (m.find()) {
            String candidate = m.group(1).trim();
            String cl = candidate.toLowerCase(Locale.ROOT);
            if (!cl.contains("month") && !cl.contains("year") && !cl.contains("grocer")
                    && !cl.contains("shopping") && !cl.contains("travel") && !cl.contains("dining")
                    && !cl.contains("food") && !cl.contains("budget") && !cl.contains("card")) {
                return candidate.toUpperCase(Locale.ROOT);
            }
        }
        return null;
    }

    private static String resolvePersonId(UiContext uiContext, ConversationFilterState prev) {
        if (uiContext != null && uiContext.personId() != null) {
            String p = uiContext.personId().trim();
            return (p.isBlank() || "ALL".equalsIgnoreCase(p)) ? null : p;
        }
        return prev != null ? prev.personId() : null;
    }

    private static boolean isFollowUpPeriodQuery(String lower) {
        return lower.contains("last month") || lower.contains("this month")
                || lower.contains("previous month") || lower.contains("what about");
    }

    private static ConversationFilterState withRoute(
            ConversationFilterState s, String route, String catId, String merchant) {
        return new ConversationFilterState(s.periodType(), s.periodLabel(), s.startDate(),
                s.endDate(), s.personId(), catId, merchant, route);
    }
}
