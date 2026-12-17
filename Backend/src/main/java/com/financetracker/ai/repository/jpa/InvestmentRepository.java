package com.financetracker.ai.repository.jpa;

import com.financetracker.ai.domain.entity.Investment;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface InvestmentRepository extends JpaRepository<Investment, String> {
    List<Investment> findByType(String type);
    List<Investment> findAllByOrderByInvestmentDateDesc();

    List<Investment> findByOwnerUserIdOrderByInvestmentDateDesc(String ownerUserId);
    List<Investment> findByOwnerUserId(String ownerUserId);
}
