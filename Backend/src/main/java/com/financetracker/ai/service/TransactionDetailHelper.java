package com.financetracker.ai.service;

import com.financetracker.ai.domain.entity.MerchantRule;
import com.financetracker.ai.domain.entity.Tag;
import com.financetracker.ai.domain.entity.Transaction;
import com.financetracker.ai.domain.entity.TransactionSplit;
import com.financetracker.ai.domain.entity.TransactionTag;
import com.financetracker.ai.dto.DtoMapper;
import com.financetracker.ai.dto.SplitItemRequest;
import com.financetracker.ai.dto.TransactionResponse;
import com.financetracker.ai.repository.ReferenceRepository;
import com.financetracker.ai.repository.jpa.FinancialSourceDocumentRepository;
import com.financetracker.ai.repository.jpa.JpaTransactionRepository;
import com.financetracker.ai.repository.jpa.MerchantRuleRepository;
import com.financetracker.ai.repository.jpa.RawMessageRepository;
import com.financetracker.ai.repository.jpa.TagRepository;
import com.financetracker.ai.repository.jpa.TransactionSplitRepository;
import com.financetracker.ai.repository.jpa.TransactionTagRepository;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import org.springframework.stereotype.Component;

@Component
public class TransactionDetailHelper {

    private final JpaTransactionRepository jpa;
    private final ReferenceRepository refs;
    private final TransactionSplitRepository splitRepo;
    private final TagRepository tagRepo;
    private final TransactionTagRepository txTagRepo;
    private final MerchantRuleRepository ruleRepo;
    private final RawMessageRepository rawRepo;
    private final FinancialSourceDocumentRepository docRepo;

    public TransactionDetailHelper(
            JpaTransactionRepository jpa,
            ReferenceRepository refs,
            TransactionSplitRepository splitRepo,
            TagRepository tagRepo,
            TransactionTagRepository txTagRepo,
            MerchantRuleRepository ruleRepo,
            RawMessageRepository rawRepo,
            FinancialSourceDocumentRepository docRepo) {
        this.jpa = jpa;
        this.refs = refs;
        this.splitRepo = splitRepo;
        this.tagRepo = tagRepo;
        this.txTagRepo = txTagRepo;
        this.ruleRepo = ruleRepo;
        this.rawRepo = rawRepo;
        this.docRepo = docRepo;
    }

    public TransactionResponse replaceSplits(Transaction tx, List<SplitItemRequest> items) {
        splitRepo.deleteByTransactionId(tx.getId());
        if (items == null || items.isEmpty()) {
            tx.setSplit(false);
            return enrich(jpa.save(tx));
        }
        BigDecimal sum = BigDecimal.ZERO;
        for (SplitItemRequest item : items) {
            if (item == null || item.amount() == null || item.amount().compareTo(BigDecimal.ZERO) <= 0) {
                throw new IllegalArgumentException("Every split item must have a positive amount");
            }
            if (!refs.categoryExists(item.categoryId())) {
                throw new IllegalArgumentException("Unknown category: " + item.categoryId());
            }
            sum = sum.add(item.amount().setScale(2, RoundingMode.HALF_UP));
        }
        if (sum.compareTo(tx.getAmount().setScale(2, RoundingMode.HALF_UP)) != 0) {
            throw new IllegalArgumentException(
                    "Split amounts (" + sum + ") must equal transaction amount (" + tx.getAmount() + ")");
        }
        for (SplitItemRequest item : items) {
            splitRepo.save(new TransactionSplit(UUID.randomUUID().toString(), tx.getId(),
                    item.categoryId(), item.amount().setScale(2, RoundingMode.HALF_UP), item.notes()));
        }
        tx.setSplit(true);
        return enrich(jpa.save(tx));
    }

    public void setTagsInternal(String txId, List<String> tags) {
        txTagRepo.deleteByTransactionId(txId);
        if (tags == null) return;
        java.util.Set<String> seen = new java.util.HashSet<>();
        for (String raw : tags) {
            if (raw == null || raw.isBlank()) continue;
            String slug = raw.trim().toLowerCase(Locale.ROOT)
                    .replaceAll("[^a-z0-9-]+", "-")
                    .replaceAll("^-|-$", "");
            if (slug.isBlank() || !seen.add(slug)) continue;
            Tag tag = tagRepo.findBySlug(slug).orElseGet(() ->
                    tagRepo.save(new Tag(UUID.randomUUID().toString(), slug, raw.trim())));
            txTagRepo.save(new TransactionTag(txId, tag.getId()));
        }
    }

    public void upsertRule(String merchant, String categoryId) {
        String pattern = merchant.trim().toUpperCase(Locale.ROOT);
        for (MerchantRule r : ruleRepo.findAll()) {
            if (pattern.equalsIgnoreCase(r.getPattern())) {
                r.setCategoryId(categoryId);
                ruleRepo.save(r);
                return;
            }
        }
        ruleRepo.save(new MerchantRule(UUID.randomUUID().toString(), pattern, pattern, categoryId));
    }

    public Map<String, Object> sourceEvidence(Transaction tx) {
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("transactionId", tx.getId());
        out.put("source", tx.getSource());
        out.put("notes", tx.getNotes());
        if (tx.getRawMessageId() != null) {
            rawRepo.findById(tx.getRawMessageId()).ifPresent(rm -> {
                Map<String, Object> rawMap = new LinkedHashMap<>();
                rawMap.put("id", rm.getId());
                rawMap.put("source", rm.getSource() != null ? rm.getSource() : "");
                rawMap.put("text", rm.getMessageText() != null ? rm.getMessageText() : "");
                rawMap.put("classification", String.valueOf(rm.getClassification()));
                out.put("rawMessage", rawMap);
            });
        }
        if (tx.getSourceDocumentId() != null) {
            docRepo.findById(tx.getSourceDocumentId()).ifPresent(doc ->
                    out.put("sourceDocument", DtoMapper.toView(doc)));
        }
        return out;
    }

    public TransactionResponse enrich(Transaction tx) {
        List<TransactionSplit> splits = tx.isSplit()
                ? splitRepo.findByTransactionIdOrderByCreatedAtAsc(tx.getId()) : List.of();
        List<String> tagIds = txTagRepo.findByTransactionId(tx.getId()).stream()
                .map(TransactionTag::getTagId).toList();
        List<String> tags = tagIds.isEmpty() ? List.of()
                : tagRepo.findAllById(tagIds).stream().map(Tag::getSlug).toList();
        return DtoMapper.toResponse(tx, splits, tags);
    }
}
