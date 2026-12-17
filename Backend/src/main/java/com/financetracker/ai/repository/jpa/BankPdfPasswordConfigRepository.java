package com.financetracker.ai.repository.jpa;

import com.financetracker.ai.domain.entity.BankPdfPasswordConfig;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface BankPdfPasswordConfigRepository extends JpaRepository<BankPdfPasswordConfig, String> {
    List<BankPdfPasswordConfig> findByEnabledTrueOrderByUpdatedAtDesc();
    List<BankPdfPasswordConfig> findAllByOrderByUpdatedAtDesc();
    List<BankPdfPasswordConfig> findByPersonIdOrderByUpdatedAtDesc(String personId);
}
