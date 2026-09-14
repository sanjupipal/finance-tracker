package com.financetracker.ai.service;

import com.financetracker.ai.domain.entity.Investment;
import com.financetracker.ai.dto.CreateInvestmentRequest;
import com.financetracker.ai.dto.DtoMapper;
import com.financetracker.ai.dto.Views.InvestmentView;
import com.financetracker.ai.repository.jpa.InvestmentRepository;
import com.financetracker.ai.repository.jpa.PersonRepository;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.List;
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
        return investments.findAllByOrderByInvestmentDateDesc()
            .stream().map(DtoMapper::toView).toList();
    }

    @Transactional
    public InvestmentView create(CreateInvestmentRequest req) {
        if (req.contributionAmount() == null
                || req.contributionAmount().compareTo(BigDecimal.ZERO) <= 0) {
            throw new IllegalArgumentException("Contribution must be positive");
        }
        if (req.personId() != null && !req.personId().isBlank()
                && !persons.existsById(req.personId())) {
            throw new IllegalArgumentException("Unknown person: " + req.personId());
        }
        var inv = new Investment(UUID.randomUUID().toString(), req.name(), req.type(),
            req.contributionAmount().setScale(2, RoundingMode.HALF_UP),
            req.investmentDate(),
            req.personId() == null || req.personId().isBlank() ? null : req.personId());
        inv.setNotes(req.notes());
        return DtoMapper.toView(investments.save(inv));
    }
}
