package com.financetracker.ai.service;

import com.financetracker.ai.domain.entity.Transaction;
import com.financetracker.ai.dto.CreateTransactionRequest;
import com.financetracker.ai.dto.DtoMapper;
import com.financetracker.ai.dto.TransactionResponse;
import com.financetracker.ai.dto.TransactionSearchRequest;
import com.financetracker.ai.repository.ReferenceRepository;
import com.financetracker.ai.repository.TransactionRepository;
import com.financetracker.ai.repository.jpa.JpaTransactionRepository;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Slf4j
@Service
public class TransactionService {
    private final TransactionRepository repo;
    private final JpaTransactionRepository jpa;
    private final ReferenceRepository refs;

    public TransactionService(TransactionRepository repo, JpaTransactionRepository jpa,
            ReferenceRepository refs) {
        this.repo = repo;
        this.jpa = jpa;
        this.refs = refs;
    }

    /**
     * Dynamic filtered search still uses the JdbcTemplate repository.
     * Migrates to JPA Specifications in a later phase.
     */
    @Transactional(readOnly = true)
    public List<Map<String, Object>> search(TransactionSearchRequest req) {
        int limit = req.limit() <= 0 ? 100 : req.limit();
        return repo.search(req.merchant(), req.categoryId(), req.personId(), req.accountId(),
            req.status(), req.fromDate(), req.toDate(), limit);
    }

    @Transactional(readOnly = true)
    public List<TransactionResponse> reviewQueue() {
        return jpa.findByStatus("NEEDS_REVIEW").stream().map(DtoMapper::toResponse).toList();
    }

    @Transactional(readOnly = true)
    public List<TransactionResponse> listRecent(int limit) {
        return jpa.findAll(
                org.springframework.data.domain.PageRequest.of(0, Math.max(1, Math.min(limit, 500)),
                    org.springframework.data.domain.Sort.by(
                        org.springframework.data.domain.Sort.Direction.DESC, "txDate")))
            .map(DtoMapper::toResponse)
            .toList();
    }

    @Transactional(readOnly = true)
    public Optional<TransactionResponse> findById(String id) {
        return jpa.findById(id).map(DtoMapper::toResponse);
    }

    @Transactional
    public TransactionResponse create(CreateTransactionRequest req) {
        if (req.amount() == null || req.amount().compareTo(BigDecimal.ZERO) <= 0) {
            throw new IllegalArgumentException("Amount must be positive");
        }
        if (req.categoryId() != null && !req.categoryId().isBlank()
                && !refs.categoryExists(req.categoryId())) {
            throw new IllegalArgumentException("Unknown category: " + req.categoryId());
        }
        if (req.personId() != null && !req.personId().isBlank()
                && !refs.personExists(req.personId())) {
            throw new IllegalArgumentException("Unknown person: " + req.personId());
        }
        if (req.accountId() != null && !req.accountId().isBlank()
                && !refs.accountExists(req.accountId())) {
            throw new IllegalArgumentException("Unknown account: " + req.accountId());
        }
        var tx = new Transaction(UUID.randomUUID().toString(), LocalDateTime.now(),
            req.amount().setScale(2, RoundingMode.HALF_UP), req.type(), "MANUAL", "CONFIRMED");
        tx.setMerchant(req.merchant());
        tx.setCategoryId(blankToNull(req.categoryId()));
        tx.setPersonId(blankToNull(req.personId()));
        tx.setAccountId(blankToNull(req.accountId()));
        tx.setConfidence(BigDecimal.ONE);
        tx.setNotes(req.notes());
        return DtoMapper.toResponse(jpa.save(tx));
    }

    private static String blankToNull(String v) {
        return v == null || v.isBlank() ? null : v;
    }

    @Transactional
    public void approve(String id) {
        transition(id, "CONFIRMED", null);
    }

    @Transactional
    public void reject(String id) {
        transition(id, "REJECTED", null);
    }

    @Transactional
    public void recategorize(String id, String categoryId) {
        transition(id, "CONFIRMED", categoryId);
    }

    private void transition(String id, String status, String categoryId) {
        Transaction tx = jpa.findById(id)
            .orElseThrow(() -> new IllegalArgumentException("Transaction not found: " + id));
        if (!"NEEDS_REVIEW".equals(tx.getStatus())) {
            throw new IllegalStateException("Only NEEDS_REVIEW transactions can transition, was: " + tx.getStatus());
        }
        tx.setStatus(status);
        if (categoryId != null) tx.setCategoryId(categoryId);
        jpa.save(tx);
    }

    @Transactional
    public void delete(String id) {
        if (id == null || id.isBlank()) {
            throw new IllegalArgumentException("Transaction ID must not be blank");
        }

        if (!repo.exists(id)) {
            throw new IllegalArgumentException(
                    "Transaction not found: " + id
            );
        }

        int deleted = repo.deleteById(id);

        if (deleted != 1) {
            throw new IllegalStateException(
                    "Unable to delete transaction: " + id
            );
        }
    }
}
