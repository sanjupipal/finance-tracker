package com.financetracker.ai.ingestion.dedup;

import com.financetracker.ai.config.CurrentUser;
import com.financetracker.ai.domain.entity.Account;
import com.financetracker.ai.domain.entity.Transaction;
import com.financetracker.ai.ingestion.model.CanonicalStatementRow;
import com.financetracker.ai.ingestion.profile.BankProfileRegistry;
import com.financetracker.ai.ingestion.security.FileValidationService;
import com.financetracker.ai.repository.TransactionRepository;
import com.financetracker.ai.repository.jpa.AccountRepository;
import com.financetracker.ai.repository.jpa.JpaTransactionRepository;
import java.math.RoundingMode;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import org.springframework.stereotype.Service;

/**
 * 3-level idempotency & duplicate analyzer:
 * 1) Exact identifier (UTR, UPI TX ID, OFX FITID, bank reference) across resolved & bank-matched accounts
 * 2) Canonical bank+last4 deterministic fingerprint without filename/global rowIndex so overlapping statements match
 * 3) Probable +/-48h amount+merchant duplicates & possible reversals.
 */
@Service
public class StatementDedupService {

    private final JpaTransactionRepository jpaTx;
    private final TransactionRepository legacyTx;
    private final AccountRepository accountRepo;

    public StatementDedupService(
            JpaTransactionRepository jpaTx,
            TransactionRepository legacyTx,
            AccountRepository accountRepo) {
        this.jpaTx = jpaTx;
        this.legacyTx = legacyTx;
        this.accountRepo = accountRepo;
    }

    public void classifyDuplicates(String accountId, String institutionHint, List<CanonicalStatementRow> rows) {
        Map<String, Integer> sameStmtOcc = new HashMap<>();
        String bankKey = BankProfileRegistry.canonicalBankKey(institutionHint);
        List<String> candidateAccIds = findCandidateAccountIds(accountId, bankKey);

        for (CanonicalStatementRow row : rows) {
            String hint = row.getAccountIdentifier() != null ? row.getAccountIdentifier()
                    : (row.getCardIdentifier() != null ? row.getCardIdentifier() : "ANY");
            String canonicalScope = (!bankKey.isEmpty() ? bankKey : "ANY") + "|" + hint;
            String extRef = firstNonBlank(row.getUpiTransactionId(), row.getUtrNumber(), row.getReferenceNumber());
            if (extRef != null) extRef = extRef.toUpperCase(Locale.ROOT);

            String dateKey = row.getTxDate() != null ? row.getTxDate().toLocalDate().toString() : "NODATE";
            String amtKey = row.getAmount() != null ? row.getAmount().setScale(2, RoundingMode.HALF_UP).toPlainString() : "0.00";
            String normDesc = normalizeDesc(row.getDescription());
            String baseSig = canonicalScope + "|" + dateKey + "|" + row.getDirection() + "|" + amtKey + "|" + row.getCurrency() + "|" + normDesc;
            int descOcc = sameStmtOcc.getOrDefault(baseSig, 0);
            sameStmtOcc.put(baseSig, descOcc + 1);

            String fpInput;
            if (extRef != null) {
                String refKey = "REF|" + canonicalScope + "|" + extRef;
                int refOcc = sameStmtOcc.getOrDefault(refKey, 0);
                sameStmtOcc.put(refKey, refOcc + 1);
                fpInput = refOcc == 0 ? refKey : refKey + "|#" + refOcc;
            } else {
                fpInput = baseSig + "|#" + descOcc;
            }
            String fingerprint = FileValidationService.sha256Hex(fpInput.getBytes(StandardCharsets.UTF_8));
            row.setTxFingerprint(fingerprint);

            if (row.getAmount() == null) continue;

            if (extRef != null) {
                Optional<Transaction> byRef = findExistingByRef(candidateAccIds, extRef);
                if (byRef.isPresent()) {
                    markExactDup(row, byRef.get().getId(), "Matched existing reference ID: " + extRef);
                    continue;
                }
            }
            Optional<Transaction> byHash = jpaTx.findByTxHashAndOwnerUserId(fingerprint, CurrentUser.requireUserId());
            if (byHash.isPresent()) {
                markExactDup(row, byHash.get().getId(), "Matched deterministic statement fingerprint.");
                continue;
            }

            if (row.getTxDate() != null && row.getMerchant() != null && !"UNKNOWN".equalsIgnoreCase(row.getMerchant())) {
                List<Map<String, Object>> fuzzy = legacyTx.findFingerprintDuplicates(
                        row.getAmount().setScale(2, RoundingMode.HALF_UP),
                        row.getMerchant(), accountId, row.getTxDate());
                if (!fuzzy.isEmpty()) {
                    String matchId = String.valueOf(fuzzy.get(0).get("id"));
                    String matchType = String.valueOf(fuzzy.get(0).getOrDefault("type", ""));
                    if ("REFUND".equalsIgnoreCase(row.getTxType()) && "EXPENSE".equalsIgnoreCase(matchType)) {
                        row.setDuplicateClass("POSSIBLE_REVERSAL");
                        row.setDuplicateMatchTxId(matchId);
                    } else {
                        row.setDuplicateClass("PROBABLE_DUPLICATE");
                        row.setDuplicateMatchTxId(matchId);
                        row.setValidationStatus("NEEDS_REVIEW");
                        row.setValidationNotes("Similar amount & merchant found within ±48h (" + row.getMerchant() + ").");
                    }
                    continue;
                }
            }
            row.setDuplicateClass("NEW");
            row.setDuplicateMatchTxId(null);
        }
    }

    private List<String> findCandidateAccountIds(String accountId, String bankKey) {
        List<String> ids = new ArrayList<>();
        if (accountId != null && !accountId.isBlank()) ids.add(accountId);
        if (!bankKey.isEmpty() && accountRepo != null) {
            for (Account a : accountRepo.findAll()) {
                if (!ids.contains(a.getId()) && bankKey.equals(BankProfileRegistry.canonicalBankKey(a.getInstitution()))) {
                    ids.add(a.getId());
                }
            }
        }
        return ids;
    }

    private Optional<Transaction> findExistingByRef(List<String> accIds, String extRef) {
        for (String aid : accIds) {
            Optional<Transaction> hit = jpaTx.findByAccountIdAndReferenceIdAndOwnerUserId(aid, extRef, CurrentUser.requireUserId());
            if (hit.isPresent()) return hit;
        }
        return Optional.empty();
    }

    private static void markExactDup(CanonicalStatementRow row, String existingId, String reason) {
        row.setDuplicateClass("EXACT_DUPLICATE");
        row.setDuplicateMatchTxId(existingId);
        row.setIncluded(false);
        row.setValidationNotes(reason);
    }

    private static String normalizeDesc(String s) {
        return s == null ? "" : s.toUpperCase(Locale.ROOT).replaceAll("[^A-Z0-9]+", " ").trim();
    }

    private static String firstNonBlank(String... values) {
        for (String v : values) if (v != null && !v.isBlank()) return v.trim();
        return null;
    }
}
