package com.financetracker.ai.controller;

import com.financetracker.ai.dto.CreateAccountRequest;
import com.financetracker.ai.dto.CreateGoalRequest;
import com.financetracker.ai.dto.CreateInvestmentRequest;
import com.financetracker.ai.dto.CreatePersonRequest;
import com.financetracker.ai.dto.CreateRuleRequest;
import com.financetracker.ai.dto.CreateTransactionRequest;
import com.financetracker.ai.repository.ReferenceRepository;
import com.financetracker.ai.service.ExportService;
import com.financetracker.ai.service.GoalService;
import com.financetracker.ai.service.ImportService;
import com.financetracker.ai.service.InvestmentService;
import com.financetracker.ai.service.ReferenceService;
import com.financetracker.ai.service.TransactionService;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import java.math.BigDecimal;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Controller;
import org.springframework.validation.BindingResult;
import org.springframework.web.bind.annotation.ModelAttribute;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.servlet.mvc.support.RedirectAttributes;

@Controller
public class ActionController {
    private final JdbcTemplate jdbc;
    private final TransactionService txService;
    private final ImportService importService;
    private final ExportService exportService;
    private final ReferenceRepository refs;
    private final InvestmentService investmentService;
    private final GoalService goalService;
    private final ReferenceService referenceService;

    public ActionController(JdbcTemplate jdbc, TransactionService txService, ImportService importService,
            ExportService exportService, ReferenceRepository refs,
            InvestmentService investmentService, GoalService goalService,
            ReferenceService referenceService) {
        this.jdbc = jdbc; this.txService = txService; this.importService = importService;
        this.exportService = exportService; this.refs = refs;
        this.investmentService = investmentService; this.goalService = goalService;
        this.referenceService = referenceService;
    }

    // --- Transactions ---
    @PostMapping("/transactions/create")
    public String create(@Valid @ModelAttribute CreateTransactionRequest request,
            BindingResult binding, RedirectAttributes redirect) {
        if (binding.hasErrors()) {
            redirect.addAttribute("error", "validation");
            return "redirect:/transactions";
        }
        try {
            txService.create(request);
        } catch (IllegalArgumentException ex) {
            redirect.addAttribute("error", "invalid-reference");
            return "redirect:/transactions";
        }
        return "redirect:/transactions";
    }

    // --- Review queue ---
    @PostMapping("/review/{id}/approve")
    public String approve(@PathVariable String id) { txService.approve(id); return "redirect:/review"; }

    @PostMapping("/review/{id}/reject")
    public String reject(@PathVariable String id) { txService.reject(id); return "redirect:/review"; }

    @PostMapping("/review/{id}/recategorize")
    public String recategorize(@PathVariable String id, @RequestParam String categoryId) {
        txService.recategorize(id, categoryId); return "redirect:/review";
    }

    // --- Import ---
    @PostMapping("/import/paste")
    public String importPaste(@RequestParam String messages, org.springframework.ui.Model model) {
        var list = ImportService.splitMessages(messages);
        var result = importService.importMessages("SMS_IMPORT", list);
        model.addAttribute("result", result);
        model.addAttribute("rows", importService.recentBatches(5));
        return "import/index";
    }

    @PostMapping("/import/upload")
    public String importUpload(@RequestParam("file") MultipartFile file, org.springframework.ui.Model model) throws Exception {
        String content = new String(file.getBytes());
        String source = file.getOriginalFilename() != null && file.getOriginalFilename().endsWith(".csv") ? "CSV_IMPORT" : "SMS_IMPORT";
        var list = ImportService.splitMessages(content);
        var result = importService.importMessages(source, list);
        model.addAttribute("result", result);
        model.addAttribute("rows", importService.recentBatches(5));
        return "import/index";
    }

    // --- Export / Import JSON ---
    @PostMapping("/settings/export")
    public void exportJson(HttpServletResponse response) throws Exception {
        response.setContentType("application/json");
        response.setHeader("Content-Disposition", "attachment; filename=finance-backup.json");
        response.getWriter().write(exportService.exportAll());
    }

    @PostMapping("/settings/import")
    public String importJson(@RequestParam("file") MultipartFile file, RedirectAttributes redirect) throws Exception {
        var result = exportService.importAll(new String(file.getBytes()));
        redirect.addAttribute("imported", result.imported());
        redirect.addAttribute("skipped", result.skipped());
        return "redirect:/settings";
    }

    // --- Settings: persons, accounts, rules ---
    @PostMapping("/settings/person")
    public String addPerson(@Valid @ModelAttribute CreatePersonRequest request,
            BindingResult binding, RedirectAttributes redirect) {
        if (binding.hasErrors()) {
            redirect.addAttribute("error", "validation");
            return "redirect:/settings";
        }
        referenceService.createPerson(request);
        return "redirect:/settings";
    }

    @PostMapping("/settings/account")
    public String addAccount(@Valid @ModelAttribute CreateAccountRequest request,
            BindingResult binding, RedirectAttributes redirect) {
        if (binding.hasErrors()) {
            redirect.addAttribute("error", "validation");
            return "redirect:/settings";
        }
        try {
            referenceService.createAccount(request);
        } catch (IllegalArgumentException ex) {
            redirect.addAttribute("error", "invalid-reference");
            return "redirect:/settings";
        }
        return "redirect:/settings";
    }

    @PostMapping("/settings/rule")
    public String addRule(@Valid @ModelAttribute CreateRuleRequest request,
            BindingResult binding, RedirectAttributes redirect) {
        if (binding.hasErrors()) {
            redirect.addAttribute("error", "validation");
            return "redirect:/settings";
        }
        try {
            referenceService.createRule(request);
        } catch (IllegalArgumentException ex) {
            redirect.addAttribute("error", "invalid-reference");
            return "redirect:/settings";
        }
        return "redirect:/settings";
    }

    @PostMapping("/investments/create")
    public String addInvestment(@Valid @ModelAttribute CreateInvestmentRequest request,
            BindingResult binding, RedirectAttributes redirect) {
        if (binding.hasErrors()) {
            redirect.addAttribute("error", "validation");
            return "redirect:/investments";
        }
        try {
            investmentService.create(request);
        } catch (IllegalArgumentException ex) {
            redirect.addAttribute("error", "invalid-reference");
            return "redirect:/investments";
        }
        return "redirect:/investments";
    }

    @PostMapping("/goals/create")
    public String addGoal(@Valid @ModelAttribute CreateGoalRequest request,
            BindingResult binding, RedirectAttributes redirect) {
        if (binding.hasErrors()) {
            redirect.addAttribute("error", "validation");
            return "redirect:/goals";
        }
        try {
            goalService.create(request);
        } catch (IllegalArgumentException ex) {
            redirect.addAttribute("error", "invalid-reference");
            return "redirect:/goals";
        }
        return "redirect:/goals";
    }

    @PostMapping("/goals/{id}/contribute")
    public String contribute(@PathVariable String id, @RequestParam BigDecimal amount,
            RedirectAttributes redirect) {
        try {
            goalService.contribute(id, amount);
        } catch (IllegalArgumentException | IllegalStateException ex) {
            redirect.addAttribute("error", "invalid-amount");
            return "redirect:/goals";
        }
        return "redirect:/goals";
    }
}
