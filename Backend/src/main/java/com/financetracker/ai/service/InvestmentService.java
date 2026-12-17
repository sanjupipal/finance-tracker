package com.financetracker.ai.service;

import com.financetracker.ai.config.CurrentUser;
import com.financetracker.ai.domain.entity.Investment;
import com.financetracker.ai.dto.CreateInvestmentRequest;
import com.financetracker.ai.dto.DtoMapper;
import com.financetracker.ai.dto.Views.InvestmentView;
import com.financetracker.ai.repository.jpa.InvestmentRepository;
import com.financetracker.ai.repository.jpa.PersonRepository;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Slf4j
@Service
public class InvestmentService {
    private final InvestmentRepository investments;
    private final PersonRepository persons;

    public InvestmentService(InvestmentRepository investments, PersonRepository persons) {
        this.investments = investments;
        this.persons = persons;
    }

    @Transactional(readOnly = true)
    public List<InvestmentView> list() {
        return investments.findByOwnerUserIdOrderByInvestmentDateDesc(CurrentUser.requireUserId())
            .stream().map(DtoMapper::toView).toList();
    }

    @Transactional
    public InvestmentView create(CreateInvestmentRequest req) {
        validate(req);
        var inv = new Investment(UUID.randomUUID().toString(), req.name().trim(), req.type(),
            req.contributionAmount().setScale(2, RoundingMode.HALF_UP),
            req.investmentDate(),
            req.personId() == null || req.personId().isBlank() ? null : req.personId());
        inv.setNotes(req.notes());
        return DtoMapper.toView(investments.save(inv));
    }

    @Transactional
    public InvestmentView update(String id, CreateInvestmentRequest req) {
        Investment inv = OwnedAccess.require(investments.findById(id), Investment::getOwnerUserId, "Investment", id);
        validate(req);
        inv.setName(req.name().trim());
        inv.setType(req.type());
        inv.setContributionAmount(req.contributionAmount().setScale(2, RoundingMode.HALF_UP));
        inv.setInvestmentDate(req.investmentDate());
        inv.setPersonId(req.personId() == null || req.personId().isBlank() ? null : req.personId());
        inv.setNotes(req.notes());
        return DtoMapper.toView(investments.save(inv));
    }

    @Transactional
    public void delete(String id) {
        Investment inv = OwnedAccess.require(investments.findById(id), Investment::getOwnerUserId, "Investment", id);
        investments.delete(inv);
    }

    @Transactional(readOnly = true)
    public List<Map<String, Object>> assetAllocation() {
        List<Investment> all = investments.findByOwnerUserId(CurrentUser.requireUserId());
        Map<String, BigDecimal> byType = new HashMap<>();
        BigDecimal total = BigDecimal.ZERO;
        for (Investment inv : all) {
            String type = inv.getType() != null ? inv.getType() : "OTHER";
            BigDecimal amt = inv.getContributionAmount() != null ? inv.getContributionAmount() : BigDecimal.ZERO;
            byType.put(type, byType.getOrDefault(type, BigDecimal.ZERO).add(amt));
            total = total.add(amt);
        }
        final BigDecimal totalPortfolio = total;
        List<Map<String, Object>> result = new ArrayList<>();
        for (var entry : byType.entrySet()) {
            String type = entry.getKey();
            BigDecimal amount = entry.getValue().setScale(2, RoundingMode.HALF_UP);
            double percentage = totalPortfolio.compareTo(BigDecimal.ZERO) > 0
                ? amount.multiply(BigDecimal.valueOf(100)).divide(totalPortfolio, 2, RoundingMode.HALF_UP).doubleValue()
                : 0.0;
            result.add(Map.of("type", type, "amount", amount, "percentage", percentage));
        }
        return result;
    }

    private void validate(CreateInvestmentRequest req) {
        if (req.contributionAmount() == null
                || req.contributionAmount().compareTo(BigDecimal.ZERO) <= 0) {
            throw new IllegalArgumentException("Contribution must be positive");
        }
        if (req.personId() != null && !req.personId().isBlank()
                && !persons.existsByIdAndOwnerUserId(req.personId(), CurrentUser.requireUserId())) {
            throw new IllegalArgumentException("Unknown person: " + req.personId());
        }
    }
}
