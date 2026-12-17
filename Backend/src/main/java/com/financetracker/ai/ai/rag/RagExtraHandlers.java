package com.financetracker.ai.ai.rag;

import com.financetracker.ai.ai.rag.RagModels.ChartData;
import com.financetracker.ai.ai.rag.RagModels.ChartSeriesPoint;
import com.financetracker.ai.ai.rag.RagModels.Citations;
import com.financetracker.ai.ai.rag.RagModels.MetricItem;
import com.financetracker.ai.ai.rag.RagModels.RagOutcome;
import com.financetracker.ai.ai.rag.RagModels.TxCitation;
import com.financetracker.ai.domain.engine.FinanceEngine;
import com.financetracker.ai.domain.engine.PeriodRange;
import com.financetracker.ai.service.BudgetService;
import com.financetracker.ai.service.CreditCardService;
import com.financetracker.ai.service.DashboardService;
import com.financetracker.ai.service.GoalService;
import com.financetracker.ai.service.InvestmentService;
import com.financetracker.ai.service.NetWorthService;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import org.springframework.stereotype.Component;

/** Additional deterministic RAG handlers for top expenses, comparisons, budgets, goals, wealth, and cards. */
@Component
public class RagExtraHandlers {

    private final FinanceEngine engine;
    private final RagQueryHandlers baseHandlers;
    private final BudgetService budgetService;
    private final GoalService goalService;
    private final InvestmentService investmentService;
    private final NetWorthService netWorthService;
    private final CreditCardService creditCardService;
    private final DashboardService dashboardService;

    public RagExtraHandlers(
            FinanceEngine engine, RagQueryHandlers baseHandlers, BudgetService budgetService,
            GoalService goalService, InvestmentService investmentService,
            NetWorthService netWorthService, CreditCardService creditCardService,
            DashboardService dashboardService) {
        this.engine = engine;
        this.baseHandlers = baseHandlers;
        this.budgetService = budgetService;
        this.goalService = goalService;
        this.investmentService = investmentService;
        this.netWorthService = netWorthService;
        this.creditCardService = creditCardService;
        this.dashboardService = dashboardService;
    }

    public RagOutcome largestExpenses(PeriodRange range, String personId, ConversationFilterState state) {
        List<Object> args = new ArrayList<>(List.of(range.sqlStart(), range.sqlEndExclusive()));
        String pFilter = RagQueryHandlers.personClause("t", personId, args);
        List<TxCitation> txs = baseHandlers.queryTransactions(
                "SELECT t.id, t.tx_date, t.merchant, t.amount, t.type, COALESCE(c.name,'Uncategorized') AS category_name "
                        + "FROM transactions t LEFT JOIN categories c ON c.id=t.category_id "
                        + "WHERE t.status='CONFIRMED' AND t.type='EXPENSE' AND t.tx_date>=? AND t.tx_date<?"
                        + pFilter + " ORDER BY t.amount DESC LIMIT 10",
                args.toArray());
        BigDecimal topTotal = txs.stream().map(t -> new BigDecimal(t.amount()))
                .reduce(BigDecimal.ZERO, BigDecimal::add).setScale(2, RoundingMode.HALF_UP);
        StringBuilder sb = new StringBuilder();
        if (txs.isEmpty()) {
            sb.append("No confirmed expenses recorded for ").append(range.label()).append(".");
        } else {
            sb.append("Top ").append(txs.size()).append(" largest expense(s) in ").append(range.label()).append(": ");
            for (int i = 0; i < Math.min(5, txs.size()); i++) {
                TxCitation t = txs.get(i);
                sb.append(t.merchant() != null ? t.merchant() : "Unknown")
                        .append(" ₹").append(t.amount()).append(" (").append(t.categoryName()).append("); ");
            }
        }
        return new RagOutcome("TYPE_A", sb.toString().trim(), sb.toString().trim(),
                RagQueryHandlers.scope(range, personId),
                List.of(new MetricItem("top_expenses_total", "Top Expenses Total", topTotal.toString(), "INR")),
                new Citations(txs, List.of()), new ChartData("NONE", List.of()), state);
    }

    public RagOutcome periodComparison(PeriodRange range, String personId, ConversationFilterState state) {
        PeriodRange prev = range.previous();
        Map<String, BigDecimal> curr = engine.periodSummary(range, personId);
        Map<String, BigDecimal> prevSum = engine.periodSummary(prev, personId);
        BigDecimal currExp = curr.get("expense");
        BigDecimal prevExp = prevSum.get("expense");
        BigDecimal diff = currExp.subtract(prevExp).setScale(2, RoundingMode.HALF_UP);
        String summary = String.format(
                "Spending comparison: %s net expense is ₹%s vs %s at ₹%s (change: ₹%s). Income: ₹%s vs ₹%s.",
                range.label(), currExp, prev.label(), prevExp, diff, curr.get("income"), prevSum.get("income"));
        return new RagOutcome("TYPE_A", summary, summary, RagQueryHandlers.scope(range, personId),
                List.of(new MetricItem("current_expense", range.label(), currExp.toString(), "INR"),
                        new MetricItem("previous_expense", prev.label(), prevExp.toString(), "INR"),
                        new MetricItem("delta", "Difference", diff.toString(), "INR")),
                new Citations(List.of(), List.of()),
                new ChartData("COMPARISON", List.of(
                        new ChartSeriesPoint(prev.label(), prevExp.doubleValue()),
                        new ChartSeriesPoint(range.label(), currExp.doubleValue()))),
                state);
    }

    public RagOutcome topCategories(PeriodRange range, String personId, ConversationFilterState state) {
        var breakdown = engine.categoryBreakdown(range, personId);
        if (breakdown.isEmpty()) {
            String msg = "No confirmed expenses recorded in " + range.label() + ".";
            return new RagOutcome("TYPE_A", msg, msg, RagQueryHandlers.scope(range, personId),
                    List.of(), new Citations(List.of(), List.of()), new ChartData("NONE", List.of()), state);
        }
        List<ChartSeriesPoint> pts = new ArrayList<>();
        StringBuilder sb = new StringBuilder("Highest spending categories in " + range.label() + ": ");
        for (int i = 0; i < Math.min(5, breakdown.size()); i++) {
            var r = breakdown.get(i);
            String name = String.valueOf(r.get("category_name"));
            BigDecimal tot = RagComparisonHelper.toBd(r.get("total"));
            pts.add(new ChartSeriesPoint(name, tot.doubleValue()));
            sb.append(name).append(" ₹").append(tot).append("; ");
        }
        var top = breakdown.get(0);
        return new RagOutcome("TYPE_A", sb.toString().trim(), sb.toString().trim(),
                RagQueryHandlers.scope(range, personId),
                List.of(new MetricItem("top_category", String.valueOf(top.get("category_name")),
                        RagComparisonHelper.toBd(top.get("total")).toString(), "INR")),
                new Citations(List.of(), List.of()), new ChartData("BAR", pts), state);
    }

    public RagOutcome budgetsOverview(PeriodRange range, ConversationFilterState state) {
        String ym = range.startInclusive().toLocalDate().toString().substring(0, 7);
        var budgets = budgetService.getBudgets(ym);
        if (budgets.isEmpty()) {
            String msg = "No monthly budgets configured for " + ym + ".";
            return new RagOutcome("TYPE_A", msg, msg, RagQueryHandlers.scope(range, null),
                    List.of(), new Citations(List.of(), List.of()), new ChartData("NONE", List.of()), state);
        }
        BigDecimal totalBudget = budgets.stream().map(b -> b.budgetAmount())
                .reduce(BigDecimal.ZERO, BigDecimal::add).setScale(2, RoundingMode.HALF_UP);
        BigDecimal totalSpent = budgets.stream().map(b -> b.actualSpent())
                .reduce(BigDecimal.ZERO, BigDecimal::add).setScale(2, RoundingMode.HALF_UP);
        long overCount = budgets.stream().filter(b -> b.percentage() > 100.0).count();
        StringBuilder sb = new StringBuilder("Budget status for " + ym + ": spent ₹" + totalSpent
                + " of ₹" + totalBudget + " budgeted (" + overCount + " over budget). ");
        List<ChartSeriesPoint> pts = new ArrayList<>();
        for (var b : budgets) {
            pts.add(new ChartSeriesPoint(b.categoryName(), b.actualSpent().doubleValue()));
            if (b.percentage() >= 80.0) {
                sb.append(b.categoryName()).append(" ").append(b.percentage()).append("% (₹")
                        .append(b.actualSpent()).append("/₹").append(b.budgetAmount()).append("); ");
            }
        }
        return new RagOutcome("TYPE_A", sb.toString().trim(), sb.toString().trim(),
                RagQueryHandlers.scope(range, null),
                List.of(new MetricItem("budgeted", "Allocated", totalBudget.toString(), "INR"),
                        new MetricItem("spent", "Spent", totalSpent.toString(), "INR")),
                new Citations(List.of(), List.of()), new ChartData("BAR", pts), state);
    }

    public RagOutcome goalsOverview(PeriodRange range, ConversationFilterState state) {
        var goals = goalService.list();
        if (goals.isEmpty()) {
            String msg = "No savings goals have been created yet.";
            return new RagOutcome("TYPE_A", msg, msg, RagQueryHandlers.scope(range, null),
                    List.of(), new Citations(List.of(), List.of()), new ChartData("NONE", List.of()), state);
        }
        StringBuilder sb = new StringBuilder("Savings goals (" + goals.size() + "): ");
        List<ChartSeriesPoint> pts = new ArrayList<>();
        for (var g : goals) {
            pts.add(new ChartSeriesPoint(g.name(), g.currentAmount().doubleValue()));
            sb.append(g.name()).append(" ₹").append(g.currentAmount()).append(" of ₹")
                    .append(g.targetAmount()).append(" (").append(g.status()).append("); ");
        }
        return new RagOutcome("TYPE_A", sb.toString().trim(), sb.toString().trim(),
                RagQueryHandlers.scope(range, null), List.of(),
                new Citations(List.of(), List.of()), new ChartData("BAR", pts), state);
    }

    public RagOutcome wealthAndInvestments(PeriodRange range, String personId, ConversationFilterState state) {
        var nw = netWorthService.compute(personId);
        var alloc = investmentService.assetAllocation();
        String summary = String.format(
                "Net Worth: ₹%s (Liquid Cash ₹%s + Invested Principal ₹%s − Liabilities ₹%s). %s",
                nw.netWorth(), nw.liquidAssets(), nw.investedPrincipal(), nw.totalLiabilities(),
                nw.valuationNote());
        List<ChartSeriesPoint> pts = alloc.stream()
                .map(a -> new ChartSeriesPoint(String.valueOf(a.get("type")),
                        RagComparisonHelper.toBd(a.get("amount")).doubleValue()))
                .toList();
        return new RagOutcome("TYPE_A", summary, summary, RagQueryHandlers.scope(range, personId),
                List.of(new MetricItem("net_worth", "Net Worth", nw.netWorth().toString(), "INR"),
                        new MetricItem("liquid_assets", "Liquid Cash", nw.liquidAssets().toString(), "INR"),
                        new MetricItem("invested", "Invested Principal", nw.investedPrincipal().toString(), "INR"),
                        new MetricItem("liabilities", "Liabilities", nw.totalLiabilities().toString(), "INR")),
                new Citations(List.of(), List.of()),
                new ChartData(pts.isEmpty() ? "NONE" : "BAR", pts), state);
    }

    public RagOutcome cardRecommendation(PeriodRange range, String question, ConversationFilterState state) {
        String lower = question.toLowerCase(Locale.ROOT);
        String cat = "DEFAULT";
        if (lower.contains("dining") || lower.contains("food") || lower.contains("restaurant")) cat = "DINING";
        else if (lower.contains("grocer")) cat = "GROCERIES";
        else if (lower.contains("travel") || lower.contains("flight") || lower.contains("hotel")) cat = "TRAVEL";
        else if (lower.contains("shop") || lower.contains("online")) cat = "SHOPPING";
        else if (lower.contains("fuel") || lower.contains("petrol")) cat = "FUEL";
        else if (lower.contains("utilit") || lower.contains("bill")) cat = "UTILITIES";
        var recs = creditCardService.recommendCard(cat, new BigDecimal("1000"));
        if (recs.isEmpty()) {
            String msg = "No active credit cards found in your portfolio.";
            return new RagOutcome("TYPE_A", msg, msg, RagQueryHandlers.scope(range, null),
                    List.of(), new Citations(List.of(), List.of()), new ChartData("NONE", List.of()), state);
        }
        var best = recs.get(0);
        String msg = String.format("Best card for %s: %s (%s •••• %s) — %s.",
                cat, best.cardName(), best.bankName(), best.last4(), best.reason());
        return new RagOutcome("TYPE_A", msg, msg, RagQueryHandlers.scope(range, null),
                List.of(new MetricItem("reward_rate", "Reward Rate",
                        String.format("%.1f", best.rewardRate() * 100), "%")),
                new Citations(List.of(), List.of()), new ChartData("NONE", List.of()), state);
    }

    public RagOutcome forecastAndRunway(PeriodRange range, ConversationFilterState state) {
        String ym = range.startInclusive().toLocalDate().toString().substring(0, 7);
        var f = dashboardService.forecast(ym);
        var r = dashboardService.runway(ym);
        String msg = String.format(
                "Month-end forecast for %s: projected expense ₹%s, projected savings ₹%s. "
                        + "Liquid runway: %s months (₹%s liquid reserves).",
                ym, f.get("projectedExpense"), f.get("projectedSavings"),
                r.get("runwayMonths"), r.get("liquidAssets"));
        return new RagOutcome("TYPE_A", msg, msg, RagQueryHandlers.scope(range, null),
                List.of(new MetricItem("projected_expense", "Projected Expense",
                                String.valueOf(f.get("projectedExpense")), "INR"),
                        new MetricItem("runway_months", "Liquid Runway",
                                String.valueOf(r.get("runwayMonths")), "MONTHS")),
                new Citations(List.of(), List.of()), new ChartData("NONE", List.of()), state);
    }
}
