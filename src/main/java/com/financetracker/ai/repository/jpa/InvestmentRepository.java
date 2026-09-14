package com.financetracker.ai.repository.jpa;

import com.financetracker.ai.domain.entity.Investment;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface InvestmentRepository extends JpaRepository<Investment, String> {
    List<Investment> findByPersonId(String personId);
    List<Investment> findByType(String type);
    List<Investment> findAllByOrderByInvestmentDateDesc();
}
