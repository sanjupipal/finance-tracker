package com.financetracker.ai.controller.api;

import com.financetracker.ai.dto.CreateAccountRequest;
import com.financetracker.ai.dto.CreateGoalRequest;
import com.financetracker.ai.dto.CreateInvestmentRequest;
import com.financetracker.ai.dto.CreatePersonRequest;
import com.financetracker.ai.dto.CreateRuleRequest;
import com.financetracker.ai.dto.GoalSummary;
import com.financetracker.ai.dto.Views.AccountView;
import com.financetracker.ai.dto.Views.InvestmentView;
import com.financetracker.ai.dto.Views.PersonView;
import com.financetracker.ai.dto.Views.RuleView;
import com.financetracker.ai.service.GoalService;
import com.financetracker.ai.service.InboxService;
import com.financetracker.ai.service.InvestmentService;
import com.financetracker.ai.service.NetWorthService;
import com.financetracker.ai.service.ReferenceService;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * Domain endpoints for Net Worth, Inbox summary badges, and full Wealth/Planning/Settings CRUD
 * without exceeding Checkstyle file-length limits on ApiController/LedgerApiController.
 */
@RestController
@RequestMapping("/api/v1")
public class WealthApiController {

    private final NetWorthService netWorthService;
    private final GoalService goalService;
    private final InvestmentService investmentService;
    private final ReferenceService referenceService;
    private final InboxService inboxService;

    public WealthApiController(
            NetWorthService netWorthService,
            GoalService goalService,
            InvestmentService investmentService,
            ReferenceService referenceService,
            InboxService inboxService) {
        this.netWorthService = netWorthService;
        this.goalService = goalService;
        this.investmentService = investmentService;
        this.referenceService = referenceService;
        this.inboxService = inboxService;
    }

    @GetMapping("/net-worth")
    public ResponseEntity<NetWorthService.NetWorthSummary> netWorth(
            @RequestParam(required = false) String personId) {
        return ResponseEntity.ok(netWorthService.compute(personId));
    }

    @GetMapping("/inbox/summary")
    public ResponseEntity<InboxService.InboxSummary> inboxSummary() {
        return ResponseEntity.ok(inboxService.getSummary());
    }

    @PutMapping("/goals/{id}")
    public ResponseEntity<GoalSummary> updateGoal(
            @PathVariable String id, @Valid @RequestBody CreateGoalRequest req) {
        return ResponseEntity.ok(goalService.update(id, req));
    }

    @DeleteMapping("/goals/{id}")
    public ResponseEntity<Void> deleteGoal(@PathVariable String id) {
        goalService.delete(id);
        return ResponseEntity.noContent().build();
    }

    @PutMapping("/investments/{id}")
    public ResponseEntity<InvestmentView> updateInvestment(
            @PathVariable String id, @Valid @RequestBody CreateInvestmentRequest req) {
        return ResponseEntity.ok(investmentService.update(id, req));
    }

    @DeleteMapping("/investments/{id}")
    public ResponseEntity<Void> deleteInvestment(@PathVariable String id) {
        investmentService.delete(id);
        return ResponseEntity.noContent().build();
    }

    @PutMapping("/settings/person/{id}")
    public ResponseEntity<PersonView> updatePerson(
            @PathVariable String id, @Valid @RequestBody CreatePersonRequest req) {
        return ResponseEntity.ok(referenceService.updatePerson(id, req));
    }

    @PutMapping("/settings/account/{id}")
    public ResponseEntity<AccountView> updateAccount(
            @PathVariable String id, @Valid @RequestBody CreateAccountRequest req) {
        return ResponseEntity.ok(referenceService.updateAccount(id, req));
    }

    @DeleteMapping("/settings/account/{id}")
    public ResponseEntity<Void> archiveAccount(@PathVariable String id) {
        referenceService.archiveAccount(id);
        return ResponseEntity.noContent().build();
    }

    @PutMapping("/settings/rule/{id}")
    public ResponseEntity<RuleView> updateRule(
            @PathVariable String id, @Valid @RequestBody CreateRuleRequest req) {
        return ResponseEntity.ok(referenceService.updateRule(id, req));
    }

    @DeleteMapping("/settings/rule/{id}")
    public ResponseEntity<Void> deleteRule(@PathVariable String id) {
        referenceService.deleteRule(id);
        return ResponseEntity.noContent().build();
    }
}
