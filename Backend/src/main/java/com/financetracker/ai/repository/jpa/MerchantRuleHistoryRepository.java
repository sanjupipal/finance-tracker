package com.financetracker.ai.repository.jpa;

import com.financetracker.ai.domain.entity.MerchantRuleHistory;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface MerchantRuleHistoryRepository extends JpaRepository<MerchantRuleHistory, String> {
    List<MerchantRuleHistory> findByRuleIdOrderByVersionNumberDesc(String ruleId);
}
