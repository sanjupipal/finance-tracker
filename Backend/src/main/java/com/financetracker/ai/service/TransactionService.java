package com.financetracker.ai.service;

import com.financetracker.ai.config.CurrentUser;
import com.financetracker.ai.domain.entity.Transaction;
import com.financetracker.ai.dto.BulkTransactionRequest;
import com.financetracker.ai.dto.CreateTransactionRequest;
import com.financetracker.ai.dto.DtoMapper;
import com.financetracker.ai.dto.SplitItemRequest;
import com.financetracker.ai.dto.TransactionResponse;
import com.financetracker.ai.dto.TransactionSearchRequest;
import com.financetracker.ai.dto.UpdateTransactionRequest;
import com.financetracker.ai.exception.ResourceNotFoundException;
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
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Slf4j
@Service
public class TransactionService {
    private final TransactionRepository repo;
    private final JpaTransactionRepository jpa;
    private final ReferenceRepository refs;
    private final TransactionDetailHelper helper;
    private EntityCleanupService cleanup;

    @Autowired(required = false)
    public void setCleanup(EntityCleanupService cleanup) { this.cleanup = cleanup; }

    public TransactionService(TransactionRepository repo, JpaTransactionRepository jpa,
            ReferenceRepository refs) {
        this(repo, jpa, refs, null);
    }

    @Autowired
    public TransactionService(TransactionRepository repo, JpaTransactionRepository jpa,
            ReferenceRepository refs, TransactionDetailHelper helper) {
        this.repo = repo;
        this.jpa = jpa;
        this.refs = refs;
        this.helper = helper;
    }

    @Transactional(readOnly = true)
    public List<Map<String, Object>> search(TransactionSearchRequest req) {
        int limit = req.limit() <= 0 ? 100 : req.limit();
        return repo.search(req.merchant(), req.categoryId(), req.personId(), req.accountId(),
                req.status(), req.fromDate(), req.toDate(), req.type(), req.tag(), req.ids(), limit);
    }

    @Transactional(readOnly = true)
    public List<TransactionResponse> searchResponses(TransactionSearchRequest req) {
        List<Map<String, Object>> rows = search(req);
        List<String> ids = rows.stream()
                .map(r -> String.valueOf(r.get("id")))
                .toList();
        if (ids.isEmpty()) return List.of();
        Map<String, Transaction> byId = new java.util.HashMap<>();
        jpa.findAllById(ids).forEach(t -> {
            if (OwnedAccess.isOwned(t, Transaction::getOwnerUserId)) byId.put(t.getId(), t);
        });
        return ids.stream()
                .map(byId::get)
                .filter(java.util.Objects::nonNull)
                .map(this::toView)
                .toList();
    }

    @Transactional(readOnly = true)
    public List<TransactionResponse> reviewQueue() {
        return jpa.findByStatusAndOwnerUserId("NEEDS_REVIEW", CurrentUser.requireUserId())
                .stream().map(this::toView).toList();
    }

    @Transactional(readOnly = true)
    public List<TransactionResponse> listRecent(int limit) {
        return jpa.findByOwnerUserId(CurrentUser.requireUserId(), PageRequest.of(0, Math.max(1, Math.min(limit, 500)),
                Sort.by(Sort.Direction.DESC, "txDate")))
            .map(this::toView)
            .toList();
    }

    @Transactional(readOnly = true)
    public Optional<TransactionResponse> findById(String id) {
        return jpa.findById(id)
                .filter(t -> OwnedAccess.isOwned(t, Transaction::getOwnerUserId))
                .map(this::toView);
    }

    @Transactional
    public TransactionResponse create(CreateTransactionRequest req) {
        if (req.amount() == null || req.amount().compareTo(BigDecimal.ZERO) <= 0) {
            throw new IllegalArgumentException("Amount must be positive");
        }
        validateRefs(req.categoryId(), req.personId(), req.accountId());
        LocalDateTime txDate = req.txDate() != null ? req.txDate() : LocalDateTime.now();
        var tx = new Transaction(UUID.randomUUID().toString(), txDate,
            req.amount().setScale(2, RoundingMode.HALF_UP), req.type(), "MANUAL", "CONFIRMED");
        tx.setMerchant(req.merchant());
        tx.setCategoryId(blankToNull(req.categoryId()));
        tx.setPersonId(blankToNull(req.personId()));
        tx.setAccountId(blankToNull(req.accountId()));
        tx.setConfidence(BigDecimal.ONE);
        tx.setNotes(req.notes());
        return toView(jpa.save(tx));
    }

    /** Updates NEEDS_REVIEW or CONFIRMED transactions and persists user-correction MerchantRules. */
    @Transactional
    public TransactionResponse update(String id, UpdateTransactionRequest req) {
        Transaction tx = OwnedAccess.require(jpa.findById(id), Transaction::getOwnerUserId, "Transaction", id);
        validateRefs(req.categoryId(), req.personId(), req.accountId());
        if (req.txDate() != null) tx.setTxDate(req.txDate());
        if (req.amount() != null) {
            BigDecimal nextAmt = req.amount().setScale(2, RoundingMode.HALF_UP);
            if (tx.isSplit() && tx.getAmount() != null
                    && tx.getAmount().setScale(2, RoundingMode.HALF_UP).compareTo(nextAmt) != 0) {
                throw new IllegalArgumentException(
                        "Clear or update transaction splits before changing transaction amount");
            }
            tx.setAmount(nextAmt);
        }
        if (req.type() != null && !req.type().isBlank()) tx.setType(req.type());
        if (req.subtype() != null) tx.setSubtype(blankToNull(req.subtype()));
        if (req.merchant() != null) tx.setMerchant(blankToNull(req.merchant()));
        if (req.categoryId() != null) tx.setCategoryId(blankToNull(req.categoryId()));
        if (req.personId() != null) tx.setPersonId(blankToNull(req.personId()));
        if (req.accountId() != null) tx.setAccountId(blankToNull(req.accountId()));
        if (req.linkedTransactionId() != null) tx.setLinkedTransactionId(blankToNull(req.linkedTransactionId()));
        if (req.notes() != null) tx.setNotes(req.notes());
        if (req.status() != null && !req.status().isBlank()) tx.setStatus(req.status());

        jpa.save(tx);
        if (helper != null) {
            if (req.tags() != null) helper.setTagsInternal(id, req.tags());
            if (Boolean.TRUE.equals(req.saveRule()) && tx.getMerchant() != null
                    && !tx.getMerchant().isBlank() && tx.getCategoryId() != null) {
                helper.upsertRule(tx.getMerchant(), tx.getCategoryId());
            }
        }
        return toView(tx);
    }

    @Transactional
    public TransactionResponse setSplits(String id, List<SplitItemRequest> items) {
        if (helper == null) throw new IllegalStateException("Split helper unavailable");
        Transaction tx = OwnedAccess.require(jpa.findById(id), Transaction::getOwnerUserId, "Transaction", id);
        return helper.replaceSplits(tx, items);
    }

    @Transactional
    public TransactionResponse setTags(String id, List<String> tags) {
        if (helper == null) throw new IllegalStateException("Tag helper unavailable");
        Transaction tx = OwnedAccess.require(jpa.findById(id), Transaction::getOwnerUserId, "Transaction", id);
        helper.setTagsInternal(id, tags);
        return toView(tx);
    }

    @Transactional
    public Map<String, Object> bulkAction(BulkTransactionRequest req) {
        int updated = 0;
        for (String id : req.transactionIds()) {
            if ("DELETE".equals(req.action())) {
                if (repo.exists(id)) {
                    if (cleanup != null) cleanup.deleteTransactionSafely(id);
                    else repo.deleteById(id);
                    updated++;
                }
                continue;
            }
            Optional<Transaction> opt = jpa.findById(id)
                    .filter(t -> OwnedAccess.isOwned(t, Transaction::getOwnerUserId));
            if (opt.isEmpty()) continue;
            Transaction tx = opt.get();
            switch (req.action()) {
                case "CATEGORIZE" -> {
                    if (req.categoryId() == null || !refs.categoryExists(req.categoryId())) {
                        throw new IllegalArgumentException("Valid categoryId is required");
                    }
                    tx.setCategoryId(req.categoryId());
                    tx.setStatus("CONFIRMED");
                }
                case "CONFIRM" -> tx.setStatus("CONFIRMED");
                case "SET_TYPE" -> {
                    if (req.type() == null || req.type().isBlank()) {
                        throw new IllegalArgumentException("type is required");
                    }
                    tx.setType(req.type());
                }
                default -> throw new IllegalArgumentException("Unsupported action: " + req.action());
            }
            jpa.save(tx);
            updated++;
        }
        return Map.of("updated", updated, "action", req.action());
    }

    @Transactional(readOnly = true)
    public Map<String, Object> getSourceEvidence(String id) {
        Transaction tx = OwnedAccess.require(jpa.findById(id), Transaction::getOwnerUserId, "Transaction", id);
        return helper != null ? helper.sourceEvidence(tx) : Map.of("transactionId", tx.getId());
    }

    @Transactional public void approve(String id) { transition(id, "CONFIRMED", null); }
    @Transactional public void reject(String id) { transition(id, "REJECTED", null); }
    @Transactional public void recategorize(String id, String categoryId) {
        transition(id, "CONFIRMED", categoryId);
    }

    private void transition(String id, String status, String categoryId) {
        Transaction tx = OwnedAccess.require(jpa.findById(id), Transaction::getOwnerUserId, "Transaction", id);
        if (!"NEEDS_REVIEW".equals(tx.getStatus())) {
            throw new IllegalStateException("Only NEEDS_REVIEW transactions can transition, was: " + tx.getStatus());
        }
        tx.setStatus(status);
        if (categoryId != null) tx.setCategoryId(categoryId);
        jpa.save(tx);
    }

    @Transactional
    public void delete(String id) {
        if (id == null || id.isBlank()) throw new IllegalArgumentException("Transaction ID must not be blank");
        if (!repo.exists(id)) throw new ResourceNotFoundException("Transaction not found: " + id);
        if (cleanup != null) {
            cleanup.deleteTransactionSafely(id);
        } else if (repo.deleteById(id) != 1) {
            throw new IllegalStateException("Unable to delete transaction: " + id);
        }
    }

    private void validateRefs(String cat, String person, String account) {
        if (cat != null && !cat.isBlank() && !refs.categoryExists(cat)) {
            throw new IllegalArgumentException("Unknown category: " + cat);
        }
        if (person != null && !person.isBlank() && !refs.personExists(person)) {
            throw new IllegalArgumentException("Unknown person: " + person);
        }
        if (account != null && !account.isBlank() && !refs.accountExists(account)) {
            throw new IllegalArgumentException("Unknown account: " + account);
        }
    }

    private TransactionResponse toView(Transaction tx) {
        return helper != null ? helper.enrich(tx) : DtoMapper.toResponse(tx);
    }

    private static String blankToNull(String v) { return v == null || v.isBlank() ? null : v; }
}
