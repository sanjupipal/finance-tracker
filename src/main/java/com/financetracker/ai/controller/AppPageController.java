package com.financetracker.ai.controller;

import com.financetracker.ai.service.GoalService;
import com.financetracker.ai.service.ImportService;
import com.financetracker.ai.service.InvestmentService;
import com.financetracker.ai.service.ReferenceService;
import com.financetracker.ai.service.TransactionService;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;

@Controller
public class AppPageController {
    private final TransactionService txService;
    private final ReferenceService refs;
    private final InvestmentService investments;
    private final GoalService goals;
    private final ImportService imports;

    public AppPageController(TransactionService txService, ReferenceService refs,
            InvestmentService investments, GoalService goals, ImportService imports) {
        this.txService = txService;
        this.refs = refs;
        this.investments = investments;
        this.goals = goals;
        this.imports = imports;
    }

    @GetMapping("/transactions")
    public String transactions(Model model) {
        model.addAttribute("rows", txService.listRecent(200));
        model.addAttribute("categories", refs.categories());
        model.addAttribute("persons", refs.persons());
        model.addAttribute("accounts", refs.accounts());
        return "transactions/index";
    }

    @PostMapping("/transactions/{id}/delete")
    public ResponseEntity<Void> deleteTransaction(
            @PathVariable String id) {

        txService.delete(id);

        return ResponseEntity.noContent().build();
    }

    @GetMapping("/import")
    public String importPage(Model model) {
        model.addAttribute("rows", imports.recentBatches(5));
        return "import/index";
    }

    @GetMapping("/review")
    public String review(Model model) {
        model.addAttribute("rows", txService.reviewQueue());
        model.addAttribute("categories", refs.categories());
        return "review/index";
    }

    @GetMapping("/investments")
    public String investments(Model model) {
        model.addAttribute("rows", investments.list());
        return "investments/index";
    }

    @GetMapping("/goals")
    public String goals(Model model) {
        model.addAttribute("rows", goals.list());
        return "goals/index";
    }

    @GetMapping("/assistant")
    public String assistant() { return "assistant/index"; }

    @GetMapping("/settings")
    public String settings(Model model) {
        model.addAttribute("persons", refs.persons());
        model.addAttribute("accounts", refs.accounts());
        model.addAttribute("rules", refs.rules());
        model.addAttribute("categories", refs.categories());
        return "settings/index";
    }
}
