package com.financetracker.ai.controller.api;

import com.financetracker.ai.domain.engine.PeriodRange;
import com.financetracker.ai.dto.BulkTransactionRequest;
import com.financetracker.ai.dto.SplitItemRequest;
import com.financetracker.ai.dto.TransactionResponse;
import com.financetracker.ai.dto.UpdateTransactionRequest;
import com.financetracker.ai.service.AccountService;
import com.financetracker.ai.service.BillService;
import com.financetracker.ai.service.BudgetService;
import com.financetracker.ai.service.DashboardService;
import com.financetracker.ai.service.DuplicateResolutionService;
import com.financetracker.ai.service.InsightsService;
import com.financetracker.ai.service.ReferenceService;
import com.financetracker.ai.service.TransactionService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.time.YearMonth;
import java.util.List;
import java.util.Map;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@Slf4j
@Validated
@RestController
@RequestMapping("/api/v1")
public class LedgerApiController {

    private final DashboardService dashboardService;
    private final AccountService accountService;
    private final BillService billService;
    private final TransactionService txService;
    private final BudgetService budgetService;
    private final InsightsService insightsService;
    private final ReferenceService referenceService;
    private final DuplicateResolutionService duplicateService;

    public LedgerApiController(
            DashboardService dashboardService,
            AccountService accountService,
            BillService billService,
            TransactionService txService,
            BudgetService budgetService,
            InsightsService insightsService,
            ReferenceService referenceService,
            DuplicateResolutionService duplicateService) {
        this.dashboardService = dashboardService;
        this.accountService = accountService;
        this.billService = billService;
        this.txService = txService;
        this.budgetService = budgetService;
        this.insightsService = insightsService;
        this.referenceService = referenceService;
        this.duplicateService = duplicateService;
    }

    @GetMapping("/dashboard/overview")
    public ResponseEntity<Map<String, Object>> overview(
            @RequestParam(defaultValue = "MONTH") String periodType,
            @RequestParam(required = false) String value,
            @RequestParam(required = false) String fromDate,
            @RequestParam(required = false) String toDate,
            @RequestParam(required = false) String personId) {
        return ResponseEntity.ok(dashboardService.overview(periodType, value, fromDate, toDate, personId));
    }

    @GetMapping("/dashboard/safe-to-spend")
    public ResponseEntity<DashboardService.SafeToSpendResult> safeToSpend(
            @RequestParam(defaultValue = "15") int windowDays,
            @RequestParam(required = false) String yearMonth,
            @RequestParam(required = false) String personId) {
        String ym = yearMonth != null && !yearMonth.isBlank() ? yearMonth : YearMonth.now().toString();
        return ResponseEntity.ok(dashboardService.safeToSpend(windowDays, ym, personId));
    }

    @GetMapping("/insights")
    public ResponseEntity<List<InsightsService.FinancialInsight>> insights(
            @RequestParam(defaultValue = "MONTH") String periodType,
            @RequestParam(required = false) String value,
            @RequestParam(required = false) String fromDate,
            @RequestParam(required = false) String toDate,
            @RequestParam(required = false) String personId) {
        PeriodRange range = PeriodRange.resolve(periodType, value, fromDate, toDate);
        return ResponseEntity.ok(insightsService.generate(range, personId));
    }

    @GetMapping("/accounts/overview")
    public ResponseEntity<List<AccountService.AccountOverview>> accountsOverview(
            @RequestParam(defaultValue = "MONTH") String periodType,
            @RequestParam(required = false) String value,
            @RequestParam(required = false) String personId) {
        return ResponseEntity.ok(accountService.overview(
                PeriodRange.resolve(periodType, value, null, null), personId));
    }

    @PatchMapping("/accounts/{id}/balance")
    public ResponseEntity<AccountService.AccountOverview> updateBalance(
            @PathVariable String id, @Valid @RequestBody AccountService.UpdateBalanceRequest req) {
        return ResponseEntity.ok(accountService.updateBalance(id, req));
    }

    @PatchMapping("/transactions/{id}")
    public ResponseEntity<TransactionResponse> updateTransaction(
            @PathVariable String id, @Valid @RequestBody UpdateTransactionRequest req) {
        return ResponseEntity.ok(txService.update(id, req));
    }

    @PutMapping("/transactions/{id}/splits")
    public ResponseEntity<TransactionResponse> setSplits(
            @PathVariable String id,
            @RequestBody @Size(max = 20) List<@Valid SplitItemRequest> splits) {
        return ResponseEntity.ok(txService.setSplits(id, splits));
    }

    @PutMapping("/transactions/{id}/tags")
    public ResponseEntity<TransactionResponse> setTags(
            @PathVariable String id,
            @RequestBody @Size(max = 20) List<@NotBlank @Size(max = 50) String> tags) {
        return ResponseEntity.ok(txService.setTags(id, tags));
    }

    @PostMapping("/transactions/bulk")
    public ResponseEntity<Map<String, Object>> bulkTransactions(
            @Valid @RequestBody BulkTransactionRequest req) {
        return ResponseEntity.ok(txService.bulkAction(req));
    }

    @GetMapping("/transactions/{id}/source")
    public ResponseEntity<Map<String, Object>> transactionSource(@PathVariable String id) {
        return ResponseEntity.ok(txService.getSourceEvidence(id));
    }

    @GetMapping("/tags")
    public ResponseEntity<List<String>> listTags() {
        return ResponseEntity.ok(referenceService.tags());
    }

    @PostMapping("/budgets/copy-previous")
    public ResponseEntity<?> copyPreviousBudgets(@RequestParam String yearMonth) {
        return ResponseEntity.ok(budgetService.copyFromPreviousMonth(yearMonth));
    }

    @GetMapping("/bills")
    public ResponseEntity<List<BillService.BillView>> listBills() {
        return ResponseEntity.ok(billService.listAll());
    }

    @GetMapping("/bills/upcoming")
    public ResponseEntity<List<BillService.BillView>> upcomingBills(
            @RequestParam(defaultValue = "15") int days) {
        return ResponseEntity.ok(billService.upcoming(days));
    }

    @PostMapping("/bills")
    public ResponseEntity<BillService.BillView> createBill(
            @Valid @RequestBody BillService.CreateBillRequest req) {
        return ResponseEntity.status(HttpStatus.CREATED).body(billService.create(req));
    }

    @PostMapping("/bills/{id}/mark-paid")
    public ResponseEntity<BillService.BillView> markBillPaid(
            @PathVariable String id, @RequestParam(required = false) String transactionId) {
        return ResponseEntity.ok(billService.markPaid(id, transactionId));
    }

    @PostMapping("/bills/{id}/skip")
    public ResponseEntity<BillService.BillView> skipBill(@PathVariable String id) {
        return ResponseEntity.ok(billService.skip(id));
    }

    @DeleteMapping("/bills/{id}")
    public ResponseEntity<Void> deleteBill(@PathVariable String id) {
        billService.delete(id);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/bills/recurring")
    public ResponseEntity<List<BillService.RecurringPattern>> detectRecurring() {
        return ResponseEntity.ok(billService.detectRecurringPatterns());
    }

    @GetMapping("/duplicates")
    public ResponseEntity<List<DuplicateResolutionService.DuplicateCandidateView>> listDuplicates() {
        return ResponseEntity.ok(duplicateService.listPending());
    }

    @PostMapping("/duplicates/{id}/resolve")
    public ResponseEntity<Map<String, Object>> resolveDuplicate(
            @PathVariable String id, @RequestParam String resolution) {
        duplicateService.resolve(id, resolution);
        return ResponseEntity.ok(Map.of("status", "SUCCESS", "id", id, "resolution", resolution));
    }
}
