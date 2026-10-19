package com.financetracker.ai.service;

import com.financetracker.ai.domain.entity.Transaction;
import com.financetracker.ai.repository.jpa.JpaTransactionRepository;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class SubscriptionService {
    private final JpaTransactionRepository transactionRepository;

    public SubscriptionService(JpaTransactionRepository transactionRepository) {
        this.transactionRepository = transactionRepository;
    }

    @Transactional(readOnly = true)
    public List<Map<String, Object>> detectSubscriptions() {
        List<Transaction> txs = transactionRepository.findAll();
        Map<String, List<Transaction>> byMerchant = txs.stream()
            .filter(t -> t.getMerchant() != null && !t.getMerchant().isBlank() && "EXPENSE".equals(t.getType()))
            .collect(Collectors.groupingBy(t -> t.getMerchant().trim().toUpperCase()));

        List<Map<String, Object>> subscriptions = new ArrayList<>();
        for (var entry : byMerchant.entrySet()) {
            String merchant = entry.getKey();
            List<Transaction> list = entry.getValue();
            if (list.size() >= 2) {
                BigDecimal avgAmount = list.stream()
                    .map(Transaction::getAmount)
                    .reduce(BigDecimal.ZERO, BigDecimal::add)
                    .divide(BigDecimal.valueOf(list.size()), 2, RoundingMode.HALF_UP);

                boolean similarAmounts = list.stream().allMatch(t -> {
                    BigDecimal diff = t.getAmount().subtract(avgAmount).abs();
                    BigDecimal threshold = avgAmount.multiply(BigDecimal.valueOf(0.05));
                    return diff.compareTo(threshold) <= 0;
                });

                if (similarAmounts) {
                    list.sort(Comparator.comparing(Transaction::getTxDate).reversed());
                    Transaction latest = list.get(0);
                    subscriptions.add(Map.of(
                        "merchant", merchant,
                        "monthlyAmount", avgAmount,
                        "occurrences", list.size(),
                        "lastCharged", latest.getTxDate() != null ? latest.getTxDate().toString() : ""
                    ));
                }
            }
        }
        return subscriptions;
    }
}
