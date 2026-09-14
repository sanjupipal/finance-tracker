package com.financetracker.ai.controller;

import com.financetracker.ai.domain.engine.FinanceEngine;
import com.financetracker.ai.service.DashboardService;
import java.time.LocalDate;
import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.web.bind.annotation.GetMapping;

@Controller
public class DashboardController {
    private final FinanceEngine engine;
    private final DashboardService dashboards;
    public DashboardController(FinanceEngine engine, DashboardService dashboards) {
        this.engine = engine; this.dashboards = dashboards;
    }

    @GetMapping("/dashboard")
    public String dashboard(Model model) {
        String ym = LocalDate.now().toString().substring(0, 7);
        model.addAttribute("summary", engine.monthlySummary(ym));
        model.addAttribute("breakdown", engine.categoryBreakdown(ym));
        model.addAttribute("goals", dashboards.goals());
        model.addAttribute("recent", dashboards.recentTransactions(10));
        return "dashboard/index";
    }
}
