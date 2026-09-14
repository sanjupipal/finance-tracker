package com.financetracker.ai.ai.tools;

import com.financetracker.ai.domain.engine.FinanceEngine;
import com.financetracker.ai.dto.CategorySpendResponse;
import com.financetracker.ai.dto.MonthlySummaryResponse;
import com.financetracker.ai.dto.TransactionSearchRequest;
import com.financetracker.ai.service.TransactionService;
import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Description;

@Configuration
public class AssistantToolConfiguration {

    @Bean
    @Description("Fetch summary of spending, income, savings, investments, and goals for a specific month (format YYYY-MM)")
    public java.util.function.Function<Map<String, String>, MonthlySummaryResponse> getMonthlyFinancialSummary(FinanceEngine engine) {
        return request -> {
            String ym = request.getOrDefault("yearMonth", java.time.LocalDate.now().toString().substring(0, 7));
            Map<String, BigDecimal> s = engine.monthlySummary(ym);
            return new MonthlySummaryResponse(ym, s.get("income"), s.get("expense"), s.get("savings"), s.get("savingsRate"));
        };
    }

    @Bean
    @Description("Fetch expenditure grouped by category for a specific month (format YYYY-MM)")
    public java.util.function.Function<Map<String, String>, CategorySpendResponse> getCategorySpend(FinanceEngine engine) {
        return request -> {
            String ym = request.getOrDefault("yearMonth", java.time.LocalDate.now().toString().substring(0, 7));
            return new CategorySpendResponse(ym, engine.categoryBreakdown(ym));
        };
    }

    @Bean
    @Description("Search transactions matching criteria such as merchant, category, or date range")
    public java.util.function.Function<TransactionSearchRequest, List<Map<String, Object>>> searchTransactions(TransactionService service) {
        return service::search;
    }
}
