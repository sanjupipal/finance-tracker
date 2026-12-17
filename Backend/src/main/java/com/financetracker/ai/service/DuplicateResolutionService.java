package com.financetracker.ai.service;

import com.financetracker.ai.domain.entity.DuplicateCandidate;
import com.financetracker.ai.domain.entity.Transaction;
import com.financetracker.ai.dto.DtoMapper;
import com.financetracker.ai.dto.TransactionResponse;
import com.financetracker.ai.exception.ResourceNotFoundException;
import com.financetracker.ai.repository.jpa.DuplicateCandidateRepository;
import com.financetracker.ai.repository.jpa.JpaTransactionRepository;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class DuplicateResolutionService {

    private final DuplicateCandidateRepository dupRepo;
    private final JpaTransactionRepository txRepo;

    public DuplicateResolutionService(
            DuplicateCandidateRepository dupRepo, JpaTransactionRepository txRepo) {
        this.dupRepo = dupRepo;
        this.txRepo = txRepo;
    }

    public record DuplicateCandidateView(
            String id,
            String status,
            java.math.BigDecimal matchScore,
            String matchReason,
            TransactionResponse primaryTx,
            TransactionResponse candidateTx
    ) {}

    @Transactional(readOnly = true)
    public List<DuplicateCandidateView> listPending() {
        List<DuplicateCandidate> pending = dupRepo.findByStatusOrderByCreatedAtDesc("PENDING");
        Set<String> txIds = new HashSet<>();
        for (DuplicateCandidate dc : pending) {
            if (dc.getPrimaryTxId() != null) txIds.add(dc.getPrimaryTxId());
            if (dc.getCandidateTxId() != null) txIds.add(dc.getCandidateTxId());
        }
        Map<String, Transaction> byId = txRepo.findAllById(txIds).stream()
                .filter(t -> OwnedAccess.isOwned(t, Transaction::getOwnerUserId))
                .collect(Collectors.toMap(Transaction::getId, t -> t));
        List<DuplicateCandidateView> out = new ArrayList<>();
        for (DuplicateCandidate dc : pending) {
            Transaction p = dc.getPrimaryTxId() != null ? byId.get(dc.getPrimaryTxId()) : null;
            Transaction c = dc.getCandidateTxId() != null ? byId.get(dc.getCandidateTxId()) : null;
            if (p == null || c == null) continue;
            out.add(new DuplicateCandidateView(
                    dc.getId(), dc.getStatus(), dc.getMatchScore(), dc.getMatchReason(),
                    DtoMapper.toResponse(p), DtoMapper.toResponse(c)));
        }
        return out;
    }

    @Transactional
    public void resolve(String candidateId, String resolution) {
        DuplicateCandidate dc = dupRepo.findById(candidateId)
                .orElseThrow(() -> new ResourceNotFoundException("Duplicate candidate not found: " + candidateId));
        // A candidate is actionable only when both of its transactions belong to the caller.
        for (String txId : new String[] {dc.getPrimaryTxId(), dc.getCandidateTxId()}) {
            if (txId != null) {
                OwnedAccess.require(txRepo.findById(txId), Transaction::getOwnerUserId,
                        "Duplicate candidate", candidateId);
            }
        }
        String action = resolution != null ? resolution.trim().toUpperCase() : "";
        switch (action) {
            case "MERGE" -> {
                if (dc.getPrimaryTxId() != null && dc.getCandidateTxId() != null) {
                    Transaction primary = txRepo.findById(dc.getPrimaryTxId()).filter(t -> OwnedAccess.isOwned(t, Transaction::getOwnerUserId)).orElse(null);
                    Transaction dup = txRepo.findById(dc.getCandidateTxId()).filter(t -> OwnedAccess.isOwned(t, Transaction::getOwnerUserId)).orElse(null);
                    if (primary != null && dup != null) {
                        if (primary.getSourceDocumentId() == null && dup.getSourceDocumentId() != null) {
                            primary.setSourceDocumentId(dup.getSourceDocumentId());
                        }
                        String dupRef = dup.getReferenceId();
                        dup.setReferenceId(null);
                        dup.setStatus("REJECTED");
                        dup.setLinkedTransactionId(primary.getId());
                        txRepo.saveAndFlush(dup);
                        if (primary.getReferenceId() == null && dupRef != null) {
                            primary.setReferenceId(dupRef);
                        }
                        txRepo.save(primary);
                    }
                }
                dc.setStatus("MERGED");
            }
            case "KEPT_BOTH" -> {
                if (dc.getCandidateTxId() != null) {
                    txRepo.findById(dc.getCandidateTxId()).filter(t -> OwnedAccess.isOwned(t, Transaction::getOwnerUserId)).ifPresent(c -> {
                        if ("NEEDS_REVIEW".equals(c.getStatus())) {
                            c.setStatus("CONFIRMED");
                            txRepo.save(c);
                        }
                    });
                }
                dc.setStatus("KEPT_BOTH");
            }
            case "DISMISS" -> dc.setStatus("DISMISSED");
            default -> throw new IllegalArgumentException("Resolution must be MERGE, KEPT_BOTH, or DISMISS");
        }
        dc.setResolvedAt(LocalDateTime.now());
        dupRepo.save(dc);
    }
}
