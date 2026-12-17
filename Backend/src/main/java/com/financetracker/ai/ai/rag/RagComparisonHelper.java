package com.financetracker.ai.ai.rag;

import com.financetracker.ai.ai.rag.RagModels.AppliedScope;
import com.financetracker.ai.ai.rag.RagModels.ChartData;
import com.financetracker.ai.ai.rag.RagModels.ChartSeriesPoint;
import com.financetracker.ai.ai.rag.RagModels.Citations;
import com.financetracker.ai.ai.rag.RagModels.MetricItem;
import com.financetracker.ai.ai.rag.RagModels.RagOutcome;
import com.financetracker.ai.domain.engine.FinanceEngine;
import com.financetracker.ai.domain.engine.PeriodRange;
import com.financetracker.ai.domain.engine.SqlFilterHelper;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.YearMonth;
import java.util.ArrayList;
import java.util.List;
import org.springframework.stereotype.Component;

@Component
public class RagComparisonHelper {

    private final FinanceEngine engine;

    public RagComparisonHelper(FinanceEngine engine) {
        this.engine = engine;
    }

    public RagOutcome compareTwoCategories(
            PeriodRange range, String personId, String catA, String catB,
            AppliedScope scope, ConversationFilterState state) {
        var rows = engine.categoryBreakdown(range, personId);
        BigDecimal amtA = BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);
        BigDecimal amtB = BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);
        for (var r : rows) {
            String id = String.valueOf(r.get("category_id"));
            if (catA.equalsIgnoreCase(id)) amtA = toBd(r.get("total"));
            if (catB.equalsIgnoreCase(id)) amtB = toBd(r.get("total"));
        }
        String summary = "Comparison for " + range.label() + ": " + catA + " = ₹" + amtA
                + " vs " + catB + " = ₹" + amtB + " (difference ₹" + amtA.subtract(amtB).abs() + ").";
        return new RagOutcome("TYPE_A", summary, summary, scope,
                List.of(new MetricItem(catA, catA, amtA.toString(), "INR"),
                        new MetricItem(catB, catB, amtB.toString(), "INR")),
                new Citations(List.of(), List.of()),
                new ChartData("COMPARISON", List.of(
                        new ChartSeriesPoint(catA, amtA.doubleValue()),
                        new ChartSeriesPoint(catB, amtB.doubleValue()))),
                state);
    }

    public RagOutcome trailingCategoryComparison(
            String catId, int months, String personId, ConversationFilterState state) {
        YearMonth now = YearMonth.now();
        List<ChartSeriesPoint> pts = new ArrayList<>();
        StringBuilder sb = new StringBuilder("Category " + catId + " over last " + months + " months: ");
        for (int i = months - 1; i >= 0; i--) {
            YearMonth ym = now.minusMonths(i);
            PeriodRange pr = PeriodRange.forYearMonth(ym.toString());
            BigDecimal tot = engine.categoryBreakdown(pr, personId).stream()
                    .filter(r -> catId.equalsIgnoreCase(String.valueOf(r.get("category_id"))))
                    .map(r -> toBd(r.get("total"))).reduce(BigDecimal.ZERO, BigDecimal::add);
            pts.add(new ChartSeriesPoint(ym.toString(), tot.doubleValue()));
            sb.append(ym).append(" ₹").append(tot).append("; ");
        }
        PeriodRange fullRange = new PeriodRange("CUSTOM", "Last " + months + " months",
                now.minusMonths(months - 1).atDay(1).atStartOfDay(), now.plusMonths(1).atDay(1).atStartOfDay());
        AppliedScope fullScope = new AppliedScope(fullRange.label(),
                fullRange.startInclusive().toLocalDate().toString(),
                fullRange.endExclusive().minusSeconds(1).toLocalDate().toString(),
                personId, List.of("TRANSFER", "INVESTMENT"), "CONFIRMED");
        return new RagOutcome("TYPE_A", sb.toString(), sb.toString(), fullScope,
                List.of(), new Citations(List.of(), List.of()),
                new ChartData("COMPARISON", pts), state);
    }

    static BigDecimal toBd(Object v) {
        return SqlFilterHelper.toBigDecimal(v);
    }
}
