package com.financetracker.ai.controller.api;

import com.financetracker.ai.dto.BudgetResponse;
import com.financetracker.ai.dto.CreateAccountRequest;
import com.financetracker.ai.dto.CreateBudgetRequest;
import com.financetracker.ai.dto.CreateGoalRequest;
import com.financetracker.ai.dto.CreateInvestmentRequest;
import com.financetracker.ai.dto.CreatePersonRequest;
import com.financetracker.ai.dto.CreateRuleRequest;
import com.financetracker.ai.dto.CreateTransactionRequest;
import com.financetracker.ai.dto.GoalSummary;
import com.financetracker.ai.dto.TransactionResponse;
import com.financetracker.ai.dto.TransactionSearchRequest;
import com.financetracker.ai.dto.Views;
import com.financetracker.ai.service.BudgetService;
import com.financetracker.ai.service.DashboardService;
import com.financetracker.ai.service.ExportService;
import com.financetracker.ai.service.GoalService;
import com.financetracker.ai.service.ImportService;
import com.financetracker.ai.service.InvestmentService;
import com.financetracker.ai.service.ReferenceService;
import com.financetracker.ai.service.SubscriptionService;
import com.financetracker.ai.service.TransactionService;
import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.ResponseEntity;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

@Slf4j
@RestController
@RequestMapping("/api/v1")
public class ApiController {
    private final TransactionService txService;
    private final DashboardService dashboardService;
    private final ReferenceService referenceService;
    private final GoalService goalService;
    private final InvestmentService investmentService;
    private final ImportService importService;
    private final ExportService exportService;
    private final BudgetService budgetService;
    private final SubscriptionService subscriptionService;

    public ApiController(TransactionService txService, DashboardService dashboardService,
            ReferenceService referenceService, GoalService goalService,
            InvestmentService investmentService, ImportService importService,
            ExportService exportService, BudgetService budgetService,
            SubscriptionService subscriptionService) {
        this.txService = txService;
        this.dashboardService = dashboardService;
        this.referenceService = referenceService;
        this.goalService = goalService;
        this.investmentService = investmentService;
        this.importService = importService;
        this.exportService = exportService;
        this.budgetService = budgetService;
        this.subscriptionService = subscriptionService;
    }

    @GetMapping("/dashboard/summary")
    public ResponseEntity<Map<String, Object>> monthlySummary(@RequestParam String yearMonth) {
        return ResponseEntity.ok(dashboardService.monthlySummary(yearMonth));
    }
    @GetMapping("/dashboard/breakdown")
    public ResponseEntity<List<Map<String, Object>>> categoryBreakdown(@RequestParam String yearMonth) {
        return ResponseEntity.ok(dashboardService.categoryBreakdown(yearMonth));
    }
    @GetMapping("/dashboard/goals")
    public ResponseEntity<List<GoalSummary>> dashboardGoals() {
        return ResponseEntity.ok(dashboardService.goals());
    }
    @GetMapping("/dashboard/recent")
    public ResponseEntity<List<TransactionResponse>> recentTransactions(@RequestParam(defaultValue = "10") int limit) {
        return ResponseEntity.ok(dashboardService.recentTransactions(limit));
    }
    @GetMapping("/dashboard/runway")
    public ResponseEntity<Map<String, Object>> getRunway(@RequestParam String yearMonth) {
        return ResponseEntity.ok(dashboardService.runway(yearMonth));
    }
    @GetMapping("/dashboard/forecast")
    public ResponseEntity<Map<String, Object>> getForecast(@RequestParam String yearMonth) {
        return ResponseEntity.ok(dashboardService.forecast(yearMonth));
    }

    @GetMapping("/transactions")
    public ResponseEntity<List<TransactionResponse>> listTransactions(@RequestParam(defaultValue = "200") int limit) {
        return ResponseEntity.ok(txService.listRecent(limit));
    }
    @PostMapping("/transactions")
    public ResponseEntity<TransactionResponse> createTransaction(@Validated @RequestBody CreateTransactionRequest request) {
        return ResponseEntity.ok(txService.create(request));
    }
    @GetMapping("/transactions/review")
    public ResponseEntity<List<TransactionResponse>> reviewQueue() {
        return ResponseEntity.ok(txService.reviewQueue());
    }
    @PostMapping("/transactions/{id}/approve")
    public ResponseEntity<Void> approve(@PathVariable String id) {
        txService.approve(id);
        return ResponseEntity.ok().build();
    }
    @PostMapping("/transactions/{id}/reject")
    public ResponseEntity<Void> reject(@PathVariable String id) {
        txService.reject(id);
        return ResponseEntity.ok().build();
    }
    @PostMapping("/transactions/{id}/recategorize")
    public ResponseEntity<Void> recategorize(@PathVariable String id, @RequestParam String categoryId) {
        txService.recategorize(id, categoryId);
        return ResponseEntity.ok().build();
    }
    @PostMapping("/transactions/search")
    public ResponseEntity<List<Map<String, Object>>> search(@RequestBody TransactionSearchRequest req) {
        return ResponseEntity.ok(txService.search(req));
    }
    @DeleteMapping("/transactions/{id}")
    public ResponseEntity<Void> deleteTransaction(@PathVariable String id) {
        txService.delete(id);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/settings/categories")
    public ResponseEntity<List<Views.CategoryView>> categories() {
        return ResponseEntity.ok(referenceService.categories());
    }
    @GetMapping("/settings/persons")
    public ResponseEntity<List<Views.PersonView>> persons() {
        return ResponseEntity.ok(referenceService.persons());
    }
    @GetMapping("/settings/accounts")
    public ResponseEntity<List<Views.AccountView>> accounts() {
        return ResponseEntity.ok(referenceService.accounts());
    }
    @GetMapping("/settings/rules")
    public ResponseEntity<List<Views.RuleView>> rules() {
        return ResponseEntity.ok(referenceService.rules());
    }
    @PostMapping("/settings/person")
    public ResponseEntity<Views.PersonView> createPerson(@Validated @RequestBody CreatePersonRequest request) {
        return ResponseEntity.ok(referenceService.createPerson(request));
    }
    @PostMapping("/settings/account")
    public ResponseEntity<Views.AccountView> createAccount(@Validated @RequestBody CreateAccountRequest request) {
        return ResponseEntity.ok(referenceService.createAccount(request));
    }
    @PostMapping("/settings/rule")
    public ResponseEntity<Views.RuleView> createRule(@Validated @RequestBody CreateRuleRequest request) {
        return ResponseEntity.ok(referenceService.createRule(request));
    }
    @GetMapping("/settings/export")
    public ResponseEntity<Map<String, Object>> exportSettingsJson() throws Exception {
        return ResponseEntity.ok(exportService.exportAllMap());
    }
    @PostMapping("/settings/import")
    public ResponseEntity<Map<String, Object>> importSettingsJson(@RequestBody Map<String, Object> body) throws Exception {
        var result = exportService.importAll(body);
        return ResponseEntity.ok(Map.of("imported", result.imported(), "skipped", result.skipped()));
    }

    @GetMapping("/investments")
    public ResponseEntity<List<Views.InvestmentView>> investments() {
        return ResponseEntity.ok(investmentService.list());
    }
    @GetMapping("/investments/allocation")
    public ResponseEntity<List<Map<String, Object>>> investmentAllocation() {
        return ResponseEntity.ok(investmentService.assetAllocation());
    }
    @PostMapping("/investments")
    public ResponseEntity<Views.InvestmentView> createInvestment(@Validated @RequestBody CreateInvestmentRequest request) {
        return ResponseEntity.ok(investmentService.create(request));
    }

    @GetMapping("/goals")
    public ResponseEntity<List<GoalSummary>> goals() {
        return ResponseEntity.ok(goalService.list());
    }
    @PostMapping("/goals")
    public ResponseEntity<GoalSummary> createGoal(@Validated @RequestBody CreateGoalRequest request) {
        return ResponseEntity.ok(goalService.create(request));
    }
    @PostMapping("/goals/{id}/contribute")
    public ResponseEntity<GoalSummary> contribute(@PathVariable String id, @RequestParam BigDecimal amount) {
        return ResponseEntity.ok(goalService.contribute(id, amount));
    }

    @GetMapping("/import/batches")
    public ResponseEntity<List<Views.ImportBatchView>> importBatches(@RequestParam(defaultValue = "5") int limit) {
        return ResponseEntity.ok(importService.recentBatches(limit));
    }
    @PostMapping("/import/paste")
    public ResponseEntity<Map<String, Object>> importPaste(@RequestBody Map<String, String> body) {
        String messages = body.get("messages");
        var list = ImportService.splitMessages(messages != null ? messages : "");
        var result = importService.importMessages("SMS_IMPORT", list);
        return ResponseEntity.ok(Map.of("batchId", result.batchId(), "total", result.total(), "confirmed", result.confirmed(), "review", result.review(), "ignored", result.ignored(), "duplicates", result.duplicates(), "failed", result.failed()));
    }
    @PostMapping("/import/upload")
    public ResponseEntity<Map<String, Object>> importUpload(@RequestParam("file") MultipartFile file) throws Exception {
        String content = new String(file.getBytes());
        String source = file.getOriginalFilename() != null && file.getOriginalFilename().endsWith(".csv") ? "CSV_IMPORT" : "SMS_IMPORT";
        var result = importService.importMessages(source, ImportService.splitMessages(content));
        return ResponseEntity.ok(Map.of("batchId", result.batchId(), "total", result.total(), "confirmed", result.confirmed(), "review", result.review(), "ignored", result.ignored(), "duplicates", result.duplicates(), "failed", result.failed()));
    }
    @PostMapping("/import/resync")
    public ResponseEntity<Map<String, Object>> resyncMessages() {
        var result = importService.resyncRawMessages();
        return ResponseEntity.ok(Map.of("batchId", result.batchId(), "total", result.total(), "confirmed", result.confirmed(), "review", result.review(), "ignored", result.ignored(), "duplicates", result.duplicates(), "failed", result.failed()));
    }
    @PostMapping("/import/android")
    public ResponseEntity<Map<String, Object>> importAndroid(@Validated @RequestBody com.financetracker.ai.dto.AndroidImportRequest request) {
        String source = request.source() != null ? request.source() : "ANDROID_SMS";
        var result = importService.importAndroidMessages(source, request.messages());
        return ResponseEntity.ok(Map.of("batchId", result.batchId(), "total", result.total(), "confirmed", result.confirmed(), "review", result.review(), "ignored", result.ignored(), "duplicates", result.duplicates(), "failed", result.failed(), "accountsCreated", result.accountsCreated(), "rulesCreated", result.rulesCreated()));
    }
    @GetMapping("/import/sync-stats")
    public ResponseEntity<Map<String, Object>> getSyncStats() {
        var stats = importService.getSyncStats();
        return ResponseEntity.ok(Map.of("totalRawMessages", stats.totalRawMessages(), "processedMessages", stats.processedMessages(), "pendingMessages", stats.pendingMessages(), "confirmedTransactions", stats.confirmedTransactions(), "reviewTransactions", stats.reviewTransactions(), "lastSyncTime", stats.lastSyncTime()));
    }
    @PostMapping("/import/file-sync")
    public ResponseEntity<Map<String, Object>> importFileSync(@RequestBody Map<String, String> body) throws Exception {
        String fileName = body.get("fileName");
        String content = body.get("content");
        if (content == null || content.isEmpty()) return ResponseEntity.badRequest().body(Map.of("error", "Content is required"));
        var result = importService.importFromFile(fileName, content);
        return ResponseEntity.ok(Map.of("batchId", result.batchId(), "total", result.total(), "confirmed", result.confirmed(), "review", result.review(), "ignored", result.ignored(), "duplicates", result.duplicates(), "failed", result.failed()));
    }

    @GetMapping("/budgets")
    public ResponseEntity<List<BudgetResponse>> getBudgets(@RequestParam String yearMonth) {
        return ResponseEntity.ok(budgetService.getBudgets(yearMonth));
    }
    @GetMapping("/budgets/zerobase")
    public ResponseEntity<Map<String, BigDecimal>> getZeroBaseBudget(@RequestParam String yearMonth) {
        return ResponseEntity.ok(budgetService.zeroBasedSummary(yearMonth));
    }
    @PostMapping("/budgets")
    public ResponseEntity<BudgetResponse> createOrUpdateBudget(@Validated @RequestBody CreateBudgetRequest request) {
        return ResponseEntity.ok(budgetService.createOrUpdate(request));
    }
    @DeleteMapping("/budgets/{id}")
    public ResponseEntity<Void> deleteBudget(@PathVariable String id) {
        budgetService.delete(id);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/subscriptions")
    public ResponseEntity<List<Map<String, Object>>> getSubscriptions() {
        return ResponseEntity.ok(subscriptionService.detectSubscriptions());
    }
    @GetMapping("/assistant/briefing")
    public ResponseEntity<Map<String, Object>> getBriefing(@RequestParam(defaultValue = "2026-09") String yearMonth) {
        return ResponseEntity.ok(Map.of(
            "yearMonth", yearMonth, "summary", dashboardService.monthlySummary(yearMonth),
            "breakdown", dashboardService.categoryBreakdown(yearMonth), "runway", dashboardService.runway(yearMonth),
            "subscriptions", subscriptionService.detectSubscriptions()
        ));
    }
}
