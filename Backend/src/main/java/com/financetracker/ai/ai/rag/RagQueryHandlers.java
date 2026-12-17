package com.financetracker.ai.ai.rag;

import com.financetracker.ai.ai.rag.RagModels.AppliedScope;
import com.financetracker.ai.ai.rag.RagModels.ChartData;
import com.financetracker.ai.ai.rag.RagModels.ChartSeriesPoint;
import com.financetracker.ai.ai.rag.RagModels.Citations;
import com.financetracker.ai.ai.rag.RagModels.DocCitation;
import com.financetracker.ai.ai.rag.RagModels.MetricItem;
import com.financetracker.ai.ai.rag.RagModels.RagOutcome;
import com.financetracker.ai.ai.rag.RagModels.TxCitation;
import com.financetracker.ai.domain.engine.FinanceEngine;
import com.financetracker.ai.domain.engine.PeriodRange;
import com.financetracker.ai.service.BillService;
import com.financetracker.ai.service.DashboardService;
import com.financetracker.ai.service.InsightsService;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

@Component
public class RagQueryHandlers {

    private final FinanceEngine engine;
    private final DashboardService dashboardService;
    private final BillService billService;
    private final InsightsService insightsService;
    private final HybridDocumentRetriever retriever;
    private final RagComparisonHelper comparisonHelper;
    private final JdbcTemplate jdbc;

    public RagQueryHandlers(
            FinanceEngine engine, DashboardService dashboardService, BillService billService,
            InsightsService insightsService, HybridDocumentRetriever retriever,
            RagComparisonHelper comparisonHelper, JdbcTemplate jdbc) {
        this.engine = engine;
        this.dashboardService = dashboardService;
        this.billService = billService;
        this.insightsService = insightsService;
        this.retriever = retriever;
        this.comparisonHelper = comparisonHelper;
        this.jdbc = jdbc;
    }

    public RagOutcome safeToSpend(PeriodRange range, String personId, ConversationFilterState state) {
        String ym = range.startInclusive().toLocalDate().toString().substring(0, 7);
        var sts = dashboardService.safeToSpend(15, ym, personId);
        List<MetricItem> metrics = new ArrayList<>();
        metrics.add(new MetricItem("safe_to_spend", "Safe to Spend (" + sts.mode() + ")",
                sts.safeToSpend() != null ? sts.safeToSpend().toString() : "N/A", "INR"));
        if (sts.liquidCash() != null) {
            metrics.add(new MetricItem("liquid_cash", "Liquid Cash", sts.liquidCash().toString(), "INR"));
        }
        metrics.add(new MetricItem("unpaid_bills", "Unpaid Bills (15d)", sts.unpaidBills().toString(), "INR"));
        metrics.add(new MetricItem("card_dues", "Unpaid Card Dues", sts.unpaidCardDues().toString(), "INR"));
        String summary = sts.safeToSpend() != null
                ? "Safe-to-Spend (" + sts.mode() + "): ₹" + sts.safeToSpend() + ". " + sts.explanation()
                : sts.explanation();
        return new RagOutcome("TYPE_A", summary, summary, scope(range, personId),
                metrics, new Citations(List.of(), List.of()), new ChartData("NONE", List.of()), state);
    }

    public RagOutcome upcomingBills(PeriodRange range, int days, ConversationFilterState state) {
        var upcoming = billService.upcoming(days);
        BigDecimal total = upcoming.stream().map(BillService.BillView::amount)
                .reduce(BigDecimal.ZERO, BigDecimal::add).setScale(2, RoundingMode.HALF_UP);
        List<MetricItem> metrics = List.of(
                new MetricItem("upcoming_bills_count", "Bills Due (" + days + "d)", String.valueOf(upcoming.size()), "COUNT"),
                new MetricItem("upcoming_bills_total", "Total Due", total.toString(), "INR"));
        StringBuilder sb = new StringBuilder();
        if (upcoming.isEmpty()) {
            sb.append("No unpaid bills are due in the next ").append(days).append(" days.");
        } else {
            sb.append(upcoming.size()).append(" bill(s) due in next ").append(days)
                    .append(" days totaling ₹").append(total).append(": ");
            for (var b : upcoming) {
                sb.append(b.name()).append(" (₹").append(b.amount()).append(" due ").append(b.nextDueDate()).append("); ");
            }
        }
        return new RagOutcome("TYPE_A", sb.toString(), sb.toString(), scope(range, null),
                metrics, new Citations(List.of(), List.of()), new ChartData("NONE", List.of()), state);
    }

    public RagOutcome recurringExpenses(PeriodRange range, ConversationFilterState state) {
        var patterns = billService.detectRecurringPatterns();
        BigDecimal total = patterns.stream().map(BillService.RecurringPattern::estimatedAmount)
                .reduce(BigDecimal.ZERO, BigDecimal::add).setScale(2, RoundingMode.HALF_UP);
        List<MetricItem> metrics = List.of(
                new MetricItem("recurring_count", "Recurring Commitments", String.valueOf(patterns.size()), "COUNT"),
                new MetricItem("recurring_monthly_est", "Estimated Recurring Total", total.toString(), "INR"));
        StringBuilder sb = new StringBuilder();
        if (patterns.isEmpty()) {
            sb.append("No cadence-verified recurring subscriptions or bills detected yet.");
        } else {
            sb.append("Detected ").append(patterns.size()).append(" recurring payment(s) (~₹").append(total).append("): ");
            for (var p : patterns) {
                sb.append(p.merchant()).append(" ₹").append(p.estimatedAmount())
                        .append(" (").append(p.cadence()).append(", ").append(p.occurrences()).append("x); ");
            }
        }
        return new RagOutcome("TYPE_A", sb.toString(), sb.toString(), scope(range, null),
                metrics, new Citations(List.of(), List.of()), new ChartData("NONE", List.of()), state);
    }

    public RagOutcome refunds(PeriodRange range, String personId, ConversationFilterState state) {
        List<Object> args = new ArrayList<>(List.of(range.sqlStart(), range.sqlEndExclusive()));
        String pFilter = personClause("t", personId, args);
        List<TxCitation> txs = queryTransactions(
                "SELECT t.id, t.tx_date, t.merchant, t.amount, t.type, COALESCE(c.name,'Uncategorized') AS category_name "
                        + "FROM transactions t LEFT JOIN categories c ON c.id=t.category_id "
                        + "WHERE t.status='CONFIRMED' AND t.type='REFUND' AND t.tx_date>=? AND t.tx_date<?"
                        + pFilter + " ORDER BY t.tx_date DESC LIMIT 25",
                args.toArray());
        BigDecimal total = txs.stream().map(t -> new BigDecimal(t.amount()))
                .reduce(BigDecimal.ZERO, BigDecimal::add).setScale(2, RoundingMode.HALF_UP);
        String summary = txs.isEmpty()
                ? "No confirmed refunds recorded for " + range.label() + "."
                : "Found " + txs.size() + " refund(s) totaling ₹" + total + " in " + range.label() + ".";
        return new RagOutcome("TYPE_A", summary, summary, scope(range, personId),
                List.of(new MetricItem("refunds_total", "Refunds (" + range.label() + ")", total.toString(), "INR")),
                new Citations(txs, List.of()), new ChartData("NONE", List.of()), state);
    }

    public RagOutcome whySpendingHigher(PeriodRange range, String personId, ConversationFilterState state) {
        PeriodRange prev = range.previous();
        Map<String, BigDecimal> curr = engine.periodSummary(range, personId);
        Map<String, BigDecimal> prevSum = engine.periodSummary(prev, personId);
        BigDecimal diff = curr.get("expense").subtract(prevSum.get("expense")).setScale(2, RoundingMode.HALF_UP);
        var insights = insightsService.generate(range, personId);
        List<Object> args = new ArrayList<>(List.of(range.sqlStart(), range.sqlEndExclusive()));
        String pFilter = personClause("t", personId, args);
        List<TxCitation> topTxs = queryTransactions(
                "SELECT t.id, t.tx_date, t.merchant, t.amount, t.type, COALESCE(c.name,'Uncategorized') AS category_name "
                        + "FROM transactions t LEFT JOIN categories c ON c.id=t.category_id "
                        + "WHERE t.status='CONFIRMED' AND t.type='EXPENSE' AND t.tx_date>=? AND t.tx_date<?"
                        + pFilter + " ORDER BY t.amount DESC LIMIT 5",
                args.toArray());
        List<DocCitation> docs = retriever.search("bill statement invoice increase", range, 3);
        StringBuilder sb = new StringBuilder();
        sb.append("Expenses in ").append(range.label()).append(" are ₹").append(curr.get("expense"))
                .append(" vs ₹").append(prevSum.get("expense")).append(" in ").append(prev.label())
                .append(" (change: ₹").append(diff).append("). ");
        for (var ins : insights) {
            if ("CATEGORY_SPIKE".equals(ins.kind()) || "UNUSUAL_EXPENSE".equals(ins.kind())) {
                sb.append(ins.title()).append(": ").append(ins.description()).append(" ");
            }
        }
        return new RagOutcome(docs.isEmpty() ? "TYPE_A" : "TYPE_C", sb.toString().trim(),
                sb + " Top transactions count=" + topTxs.size(), scope(range, personId),
                List.of(new MetricItem("current_expense", "Current Expense", curr.get("expense").toString(), "INR"),
                        new MetricItem("previous_expense", "Previous Expense", prevSum.get("expense").toString(), "INR"),
                        new MetricItem("expense_delta", "Change", diff.toString(), "INR")),
                new Citations(topTxs, docs), new ChartData("NONE", List.of()), state);
    }

    public RagOutcome categoryOrComparison(
            PeriodRange range, String personId, String catA, String catB,
            int trailingMonths, boolean includeDocs, String question, ConversationFilterState state) {
        if (catA != null && catB != null) {
            return comparisonHelper.compareTwoCategories(range, personId, catA, catB, scope(range, personId), state);
        }
        if (catA != null && trailingMonths > 1) {
            return comparisonHelper.trailingCategoryComparison(catA, trailingMonths, personId, state);
        }
        var breakdown = engine.categoryBreakdown(range, personId);
        List<ChartSeriesPoint> chartPts = new ArrayList<>();
        List<MetricItem> metrics = new ArrayList<>();
        StringBuilder sb = new StringBuilder();

        if (catA != null) {
            String catName = resolveCategoryName(catA);
            BigDecimal catTotal = breakdown.stream()
                    .filter(r -> catA.equalsIgnoreCase(String.valueOf(r.get("category_id")))
                            || catA.equalsIgnoreCase(String.valueOf(r.get("category_name"))))
                    .map(r -> RagComparisonHelper.toBd(r.get("total"))).reduce(BigDecimal.ZERO, BigDecimal::add);
            List<Object> args = new ArrayList<>(List.of(catA, range.sqlStart(), range.sqlEndExclusive()));
            String pFilter = personClause("t", personId, args);
            List<TxCitation> txs = queryTransactions(
                    "SELECT t.id, t.tx_date, t.merchant, t.amount, t.type, COALESCE(c.name,'Uncategorized') AS category_name "
                            + "FROM transactions t LEFT JOIN categories c ON c.id=t.category_id "
                            + "WHERE t.status='CONFIRMED' AND t.type='EXPENSE' AND t.category_id=? AND t.tx_date>=? AND t.tx_date<?"
                            + pFilter + " ORDER BY t.tx_date DESC LIMIT 10",
                    args.toArray());
            List<DocCitation> docs = includeDocs ? retriever.search(question, range, 3) : List.of();
            sb.append("Recorded spend for ").append(catName).append(" in ").append(range.label())
                    .append(" is ₹").append(catTotal.setScale(2, RoundingMode.HALF_UP))
                    .append(" across ").append(txs.size()).append(" confirmed transaction(s).");
            metrics.add(new MetricItem("category_spend", catName + " Spend", catTotal.toString(), "INR"));
            return new RagOutcome(docs.isEmpty() ? "TYPE_A" : "TYPE_C", sb.toString(), sb.toString(),
                    scope(range, personId), metrics, new Citations(txs, docs),
                    new ChartData("NONE", List.of()), state);
        }

        sb.append("Category breakdown for ").append(range.label()).append(": ");
        for (var r : breakdown) {
            String name = String.valueOf(r.get("category_name"));
            BigDecimal tot = RagComparisonHelper.toBd(r.get("total"));
            chartPts.add(new ChartSeriesPoint(name, tot.doubleValue()));
            sb.append(name).append(" ₹").append(tot).append("; ");
        }
        if (breakdown.isEmpty()) sb.append("No confirmed expenses recorded.");
        return new RagOutcome("TYPE_A", sb.toString(), sb.toString(), scope(range, personId),
                metrics, new Citations(List.of(), List.of()), new ChartData("BAR", chartPts), state);
    }

    public RagOutcome merchantOrDocs(
            String question, String merchant, PeriodRange range, String personId,
            boolean docFocused, ConversationFilterState state) {
        List<TxCitation> txs = List.of();
        if (merchant != null && !merchant.isBlank()) {
            List<Object> args = new ArrayList<>(List.of("%" + merchant + "%", range.sqlStart(), range.sqlEndExclusive()));
            String pFilter = personClause("t", personId, args);
            txs = queryTransactions(
                    "SELECT t.id, t.tx_date, t.merchant, t.amount, t.type, COALESCE(c.name,'Uncategorized') AS category_name "
                            + "FROM transactions t LEFT JOIN categories c ON c.id=t.category_id "
                            + "WHERE t.status='CONFIRMED' AND UPPER(t.merchant) LIKE UPPER(?) AND t.tx_date>=? AND t.tx_date<?"
                            + pFilter + " ORDER BY t.tx_date DESC LIMIT 20",
                    args.toArray());
        }
        List<DocCitation> docs = retriever.search(question, range, 5);
        BigDecimal total = txs.stream().filter(t -> "EXPENSE".equals(t.type()))
                .map(t -> new BigDecimal(t.amount())).reduce(BigDecimal.ZERO, BigDecimal::add)
                .setScale(2, RoundingMode.HALF_UP);

        String route = docFocused && txs.isEmpty() ? "TYPE_B" : (docs.isEmpty() ? "TYPE_A" : "TYPE_C");
        StringBuilder sb = new StringBuilder();
        if (!txs.isEmpty()) {
            sb.append("Found ").append(txs.size()).append(" transaction(s) for ")
                    .append(merchant).append(" in ").append(range.label())
                    .append(" (expense total ₹").append(total).append("). ");
        }
        if (!docs.isEmpty()) {
            sb.append("Found ").append(docs.size())
                    .append(" supporting document snippet(s) (inspect evidence citations for source text).");
        }
        if (sb.isEmpty()) {
            sb.append("No matching transactions or documents found for ").append(range.label()).append(".");
        }
        return new RagOutcome(route, sb.toString(), sb.toString(), scope(range, personId),
                List.of(new MetricItem("merchant_expense_total", "Merchant Expense", total.toString(), "INR")),
                new Citations(txs, docs), new ChartData("NONE", List.of()), state);
    }

    public RagOutcome summary(PeriodRange range, String personId, boolean salaryOnly, ConversationFilterState state) {
        Map<String, BigDecimal> s = engine.periodSummary(range, personId);
        List<MetricItem> metrics = List.of(
                new MetricItem("income", "Income", s.get("income").toString(), "INR"),
                new MetricItem("expense", "Net Expense", s.get("expense").toString(), "INR"),
                new MetricItem("savings", "Net Savings", s.get("savings").toString(), "INR"),
                new MetricItem("savings_rate", "Savings Rate", s.get("savingsRate").toString(), "%"));
        String summary = salaryOnly
                ? "Recorded income/salary for " + range.label() + " is ₹" + s.get("income") + " (transfers excluded)."
                : "Summary for " + range.label() + ": Income ₹" + s.get("income")
                        + ", Net Expense ₹" + s.get("expense") + " (Gross ₹" + s.get("grossExpense")
                        + "), Net Savings ₹" + s.get("savings") + " (" + s.get("savingsRate") + "%).";
        return new RagOutcome("TYPE_A", summary, summary, scope(range, personId),
                metrics, new Citations(List.of(), List.of()), new ChartData("NONE", List.of()), state);
    }

    List<TxCitation> queryTransactions(String sql, Object... args) {
        return jdbc.query(sql, (rs, i) -> new TxCitation(
                rs.getString("id"), rs.getString("tx_date"),
                rs.getString("merchant"),
                rs.getBigDecimal("amount").setScale(2, RoundingMode.HALF_UP).toString(),
                rs.getString("type"), rs.getString("category_name")), args);
    }

    static String personClause(String alias, String personId, List<Object> args) {
        if (personId == null || personId.isBlank() || "ALL".equalsIgnoreCase(personId)) return "";
        if ("SHARED".equalsIgnoreCase(personId)) return " AND " + alias + ".person_id IS NULL";
        args.add(personId);
        return " AND " + alias + ".person_id = ?";
    }

    private String resolveCategoryName(String catId) {
        try {
            String n = jdbc.queryForObject("SELECT name FROM categories WHERE id = ?", String.class, catId);
            return n != null ? n : catId;
        } catch (Exception e) {
            return catId;
        }
    }

    static AppliedScope scope(PeriodRange r, String personId) {
        return new AppliedScope(r.label(), r.startInclusive().toLocalDate().toString(),
                r.endExclusive().minusSeconds(1).toLocalDate().toString(),
                personId, List.of("TRANSFER", "INVESTMENT"), "CONFIRMED");
    }
}
