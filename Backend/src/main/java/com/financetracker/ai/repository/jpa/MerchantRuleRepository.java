package com.financetracker.ai.repository.jpa;

import com.financetracker.ai.domain.entity.MerchantRule;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface MerchantRuleRepository extends JpaRepository<MerchantRule, String> {
    List<MerchantRule> findAllByOrderByPatternAsc();
    List<MerchantRule> findAllByActiveTrueOrderByPriorityAscPatternAsc();
}
