package com.financetracker.ai.controller.api;

import com.financetracker.ai.domain.entity.Account;
import com.financetracker.ai.domain.entity.CreditCard;
import com.financetracker.ai.domain.entity.HouseholdPreference;
import com.financetracker.ai.domain.entity.MerchantRuleHistory;
import com.financetracker.ai.domain.entity.NotificationPreference;
import com.financetracker.ai.domain.entity.UserPreference;
import com.financetracker.ai.service.settings.HouseholdMemberSettingsService;
import com.financetracker.ai.service.settings.HouseholdMemberSettingsService.HouseholdMemberDto;
import com.financetracker.ai.service.settings.HouseholdMemberSettingsService.UpsertMemberRequest;
import com.financetracker.ai.service.settings.MerchantRuleEngineService;
import com.financetracker.ai.service.settings.MerchantRuleEngineService.RichRuleDto;
import com.financetracker.ai.service.settings.MerchantRuleEngineService.RichRuleRequest;
import com.financetracker.ai.service.settings.MerchantRuleEngineService.RuleQualityIssue;
import com.financetracker.ai.service.settings.MerchantRuleEngineService.RuleTestRequest;
import com.financetracker.ai.service.settings.MerchantRuleEngineService.RuleTestResult;
import com.financetracker.ai.service.settings.SettingsOverviewService;
import com.financetracker.ai.service.settings.SettingsOverviewService.AccountPrefRequest;
import com.financetracker.ai.service.settings.SettingsOverviewService.CardPrefRequest;
import com.financetracker.ai.service.settings.SettingsOverviewService.SectionStatusDto;
import com.financetracker.ai.service.settings.SettingsPreferencesService;
import com.financetracker.ai.service.settings.SettingsPreferencesService.UpdateNotificationRequest;
import jakarta.validation.Valid;
import java.util.List;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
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

/** Primary REST controller for Settings Center overview, preferences, household members, accounts, and rules. */
@RestController
@RequestMapping("/api/v1/settings-center")
public class SettingsCenterController {

    private final SettingsOverviewService overviewService;
    private final SettingsPreferencesService prefService;
    private final HouseholdMemberSettingsService memberService;
    private final MerchantRuleEngineService ruleService;

    public SettingsCenterController(
            SettingsOverviewService overviewService,
            SettingsPreferencesService prefService,
            HouseholdMemberSettingsService memberService,
            MerchantRuleEngineService ruleService) {
        this.overviewService = overviewService;
        this.prefService = prefService;
        this.memberService = memberService;
        this.ruleService = ruleService;
    }

    @GetMapping("/overview")
    public ResponseEntity<List<SectionStatusDto>> overview() {
        return ResponseEntity.ok(overviewService.overview());
    }

    @GetMapping("/user-preferences")
    public ResponseEntity<UserPreference> getUserPrefs() {
        return ResponseEntity.ok(prefService.getUserPreferences());
    }

    @PutMapping("/user-preferences")
    public ResponseEntity<UserPreference> updateUserPrefs(@RequestBody UserPreference req) {
        return ResponseEntity.ok(prefService.updateUserPreferences(req));
    }

    @PostMapping("/user-preferences/reset")
    public ResponseEntity<UserPreference> resetUserPrefs() {
        return ResponseEntity.ok(prefService.resetUserPreferences());
    }

    @GetMapping("/household-preferences")
    public ResponseEntity<HouseholdPreference> getHouseholdPrefs() {
        return ResponseEntity.ok(prefService.getHouseholdPreferences());
    }

    @PutMapping("/household-preferences")
    public ResponseEntity<HouseholdPreference> updateHouseholdPrefs(@RequestBody HouseholdPreference req) {
        return ResponseEntity.ok(prefService.updateHouseholdPreferences(req));
    }

    @GetMapping("/notifications")
    public ResponseEntity<List<NotificationPreference>> notifications() {
        return ResponseEntity.ok(prefService.listNotifications());
    }

    @PatchMapping("/notifications/{alertKey}")
    public ResponseEntity<NotificationPreference> updateNotification(
            @PathVariable String alertKey, @RequestBody UpdateNotificationRequest req) {
        return ResponseEntity.ok(prefService.updateNotification(alertKey, req));
    }

    @GetMapping("/members")
    public ResponseEntity<List<HouseholdMemberDto>> listMembers(
            @RequestParam(defaultValue = "true") boolean includeArchived) {
        return ResponseEntity.ok(memberService.listAll(includeArchived));
    }

    @PostMapping("/members")
    public ResponseEntity<HouseholdMemberDto> createMember(@Valid @RequestBody UpsertMemberRequest req) {
        return ResponseEntity.status(HttpStatus.CREATED).body(memberService.create(req));
    }

    @PutMapping("/members/{id}")
    public ResponseEntity<HouseholdMemberDto> updateMember(
            @PathVariable String id, @Valid @RequestBody UpsertMemberRequest req) {
        return ResponseEntity.ok(memberService.update(id, req));
    }

    @PostMapping("/members/{id}/archive")
    public ResponseEntity<HouseholdMemberDto> archiveMember(@PathVariable String id) {
        return ResponseEntity.ok(memberService.archive(id));
    }

    @PostMapping("/members/{id}/restore")
    public ResponseEntity<HouseholdMemberDto> restoreMember(@PathVariable String id) {
        return ResponseEntity.ok(memberService.restore(id));
    }

    @DeleteMapping("/members/{id}")
    public ResponseEntity<Void> deleteMember(@PathVariable String id) {
        memberService.deleteWithDependencyCheck(id);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/accounts")
    public ResponseEntity<List<Map<String, Object>>> listAccountPrefs() {
        return ResponseEntity.ok(overviewService.listAccountPrefs());
    }

    @PatchMapping("/accounts/{id}")
    public ResponseEntity<Account> updateAccountPrefs(
            @PathVariable String id, @RequestBody AccountPrefRequest req) {
        return ResponseEntity.ok(overviewService.updateAccountPrefs(id, req));
    }

    @PatchMapping("/cards/{id}")
    public ResponseEntity<CreditCard> updateCardPrefs(
            @PathVariable String id, @RequestBody CardPrefRequest req) {
        return ResponseEntity.ok(overviewService.updateCardPrefs(id, req));
    }

    @GetMapping("/rules")
    public ResponseEntity<List<RichRuleDto>> listRules() {
        return ResponseEntity.ok(ruleService.listRules());
    }

    @PostMapping("/rules")
    public ResponseEntity<RichRuleDto> createRule(@Valid @RequestBody RichRuleRequest req) {
        return ResponseEntity.status(HttpStatus.CREATED).body(ruleService.create(req));
    }

    @PutMapping("/rules/{id}")
    public ResponseEntity<RichRuleDto> updateRule(
            @PathVariable String id, @Valid @RequestBody RichRuleRequest req) {
        return ResponseEntity.ok(ruleService.update(id, req));
    }

    @PostMapping("/rules/test")
    public ResponseEntity<RuleTestResult> testRule(@Valid @RequestBody RuleTestRequest req) {
        return ResponseEntity.ok(ruleService.testRule(req));
    }

    @PostMapping("/rules/{id}/reapply")
    public ResponseEntity<Map<String, Object>> reapplyRule(@PathVariable String id) {
        int updated = ruleService.reapplyRuleToHistory(id);
        return ResponseEntity.ok(Map.of("updated", updated));
    }

    @GetMapping("/rules/audit")
    public ResponseEntity<List<RuleQualityIssue>> auditRules() {
        return ResponseEntity.ok(ruleService.auditRulesQuality());
    }

    @GetMapping("/rules/{id}/history")
    public ResponseEntity<List<MerchantRuleHistory>> ruleHistory(@PathVariable String id) {
        return ResponseEntity.ok(ruleService.history(id));
    }

    @PostMapping("/rules/{id}/rollback/{historyId}")
    public ResponseEntity<RichRuleDto> rollbackRule(
            @PathVariable String id, @PathVariable String historyId) {
        return ResponseEntity.ok(ruleService.rollback(id, historyId));
    }
}
