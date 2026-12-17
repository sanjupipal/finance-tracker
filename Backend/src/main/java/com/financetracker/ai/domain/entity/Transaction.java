package com.financetracker.ai.domain.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;

@Entity
@Table(name = "transactions")
public class Transaction extends BaseEntity {

    @Column(name = "tx_date", nullable = false)
    private LocalDateTime txDate;

    @Column(name = "posting_date")
    private LocalDateTime postingDate;

    @Column(name = "value_date")
    private LocalDate valueDate;

    @Column(name = "amount", columnDefinition = "DECIMAL(15, 2)", nullable = false)
    private BigDecimal amount;

    @Column(name = "currency", length = 3, nullable = false)
    private String currency = "INR";

    @Column(name = "type", length = 30, nullable = false)
    private String type;

    @Column(name = "subtype", length = 50)
    private String subtype;

    @Column(name = "merchant", length = 150)
    private String merchant;

    @Column(name = "category_id", length = 50)
    private String categoryId;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "category_id", referencedColumnName = "id", insertable = false, updatable = false)
    private Category category;

    @Column(name = "person_id", length = 36)
    private String personId;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "person_id", referencedColumnName = "id", insertable = false, updatable = false)
    private Person person;

    @Column(name = "account_id", length = 36)
    private String accountId;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "account_id", referencedColumnName = "id", insertable = false, updatable = false)
    private Account account;

    @Column(name = "payment_method", length = 50)
    private String paymentMethod;

    @Column(name = "reference_id", length = 100)
    private String referenceId;

    @Column(name = "tx_hash", length = 64)
    private String txHash;

    @Column(name = "source", length = 50, nullable = false)
    private String source;

    @Column(name = "raw_message_id", length = 36)
    private String rawMessageId;

    @Column(name = "source_document_id", length = 36)
    private String sourceDocumentId;

    @Column(name = "linked_transaction_id", length = 36)
    private String linkedTransactionId;

    @Column(name = "bill_id", length = 36)
    private String billId;

    @Column(name = "import_batch_id", length = 36)
    private String importBatchId;

    @Column(name = "is_split", nullable = false)
    private boolean split = false;

    @Column(name = "confidence", columnDefinition = "DECIMAL(5, 4)", nullable = false)
    private BigDecimal confidence = BigDecimal.ONE;

    @Column(name = "status", length = 30, nullable = false)
    private String status;

    @Column(name = "notes", columnDefinition = "TEXT")
    private String notes;

    @Column(name = "debit_amount", columnDefinition = "DECIMAL(15, 2)")
    private BigDecimal debitAmount;

    @Column(name = "credit_amount", columnDefinition = "DECIMAL(15, 2)")
    private BigDecimal creditAmount;

    @Column(name = "flow_direction", length = 20, nullable = false)
    private String flowDirection = "UNKNOWN";

    @Column(name = "economic_class", length = 40, nullable = false)
    private String economicClass = "UNKNOWN";

    @Column(name = "gmail_message_id", length = 128)
    private String gmailMessageId;

    @Column(name = "gmail_thread_id", length = 128)
    private String gmailThreadId;

    @Column(name = "attachment_id", length = 128)
    private String attachmentId;

    @Column(name = "original_extraction_value", length = 255)
    private String originalExtractionValue;

    @Column(name = "parser_version", length = 40)
    private String parserVersion;

    @Column(name = "classification_version", length = 40)
    private String classificationVersion;

    @Column(name = "source_evidence_json", columnDefinition = "TEXT")
    private String sourceEvidenceJson;

    protected Transaction() {}

    public Transaction(String id, LocalDateTime txDate, BigDecimal amount, String type,
            String source, String status) {
        this.setId(id);
        this.txDate = txDate;
        this.amount = amount;
        this.type = type;
        this.source = source;
        this.status = status;
    }

    public LocalDateTime getTxDate() { return txDate; }
    public void setTxDate(LocalDateTime txDate) { this.txDate = txDate; }
    public LocalDateTime getPostingDate() { return postingDate; }
    public void setPostingDate(LocalDateTime postingDate) { this.postingDate = postingDate; }
    public LocalDate getValueDate() { return valueDate; }
    public void setValueDate(LocalDate valueDate) { this.valueDate = valueDate; }
    public BigDecimal getAmount() { return amount; }
    public void setAmount(BigDecimal amount) { this.amount = amount; }
    public String getCurrency() { return currency; }
    public void setCurrency(String currency) { this.currency = currency; }
    public String getType() { return type; }
    public void setType(String type) { this.type = type; }
    public String getSubtype() { return subtype; }
    public void setSubtype(String subtype) { this.subtype = subtype; }
    public String getMerchant() { return merchant; }
    public void setMerchant(String merchant) { this.merchant = merchant; }
    public String getCategoryId() { return categoryId; }
    public void setCategoryId(String categoryId) { this.categoryId = categoryId; }
    public Category getCategory() { return category; }
    public String getPersonId() { return personId; }
    public void setPersonId(String personId) { this.personId = personId; }
    public Person getPerson() { return person; }
    public String getAccountId() { return accountId; }
    public void setAccountId(String accountId) { this.accountId = accountId; }
    public Account getAccount() { return account; }
    public String getPaymentMethod() { return paymentMethod; }
    public void setPaymentMethod(String paymentMethod) { this.paymentMethod = paymentMethod; }
    public String getReferenceId() { return referenceId; }
    public void setReferenceId(String referenceId) { this.referenceId = referenceId; }
    public String getTxHash() { return txHash; }
    public void setTxHash(String txHash) { this.txHash = txHash; }
    public String getSource() { return source; }
    public void setSource(String source) { this.source = source; }
    public String getRawMessageId() { return rawMessageId; }
    public void setRawMessageId(String rawMessageId) { this.rawMessageId = rawMessageId; }
    public String getSourceDocumentId() { return sourceDocumentId; }
    public void setSourceDocumentId(String sourceDocumentId) { this.sourceDocumentId = sourceDocumentId; }
    public String getLinkedTransactionId() { return linkedTransactionId; }
    public void setLinkedTransactionId(String linkedTransactionId) {
        this.linkedTransactionId = linkedTransactionId;
    }
    public String getBillId() { return billId; }
    public void setBillId(String billId) { this.billId = billId; }
    public String getImportBatchId() { return importBatchId; }
    public void setImportBatchId(String importBatchId) { this.importBatchId = importBatchId; }
    public boolean isSplit() { return split; }
    public void setSplit(boolean split) { this.split = split; }
    public BigDecimal getConfidence() { return confidence; }
    public void setConfidence(BigDecimal confidence) { this.confidence = confidence; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public String getNotes() { return notes; }
    public void setNotes(String notes) { this.notes = notes; }
    public BigDecimal getDebitAmount() { return debitAmount; }
    public void setDebitAmount(BigDecimal debitAmount) { this.debitAmount = debitAmount; }
    public BigDecimal getCreditAmount() { return creditAmount; }
    public void setCreditAmount(BigDecimal creditAmount) { this.creditAmount = creditAmount; }
    public String getFlowDirection() { return flowDirection; }
    public void setFlowDirection(String flowDirection) { this.flowDirection = flowDirection; }
    public String getEconomicClass() { return economicClass; }
    public void setEconomicClass(String economicClass) { this.economicClass = economicClass; }
    public String getGmailMessageId() { return gmailMessageId; }
    public void setGmailMessageId(String gmailMessageId) { this.gmailMessageId = gmailMessageId; }
    public String getGmailThreadId() { return gmailThreadId; }
    public void setGmailThreadId(String gmailThreadId) { this.gmailThreadId = gmailThreadId; }
    public String getAttachmentId() { return attachmentId; }
    public void setAttachmentId(String attachmentId) { this.attachmentId = attachmentId; }
    public String getOriginalExtractionValue() { return originalExtractionValue; }
    public void setOriginalExtractionValue(String v) { this.originalExtractionValue = v; }
    public String getParserVersion() { return parserVersion; }
    public void setParserVersion(String parserVersion) { this.parserVersion = parserVersion; }
    public String getClassificationVersion() { return classificationVersion; }
    public void setClassificationVersion(String v) { this.classificationVersion = v; }
    public String getSourceEvidenceJson() { return sourceEvidenceJson; }
    public void setSourceEvidenceJson(String sourceEvidenceJson) { this.sourceEvidenceJson = sourceEvidenceJson; }

  @Column(name = "owner_user_id", length = 36, updatable = false)
  private String ownerUserId;

  public String getOwnerUserId() {
    return ownerUserId;
  }

  public void setOwnerUserId(String ownerUserId) {
    this.ownerUserId = ownerUserId;
  }

  @jakarta.persistence.PrePersist
  void assignOwnerFromSecurityContext() {
    if (ownerUserId == null) {
      ownerUserId = com.financetracker.ai.config.CurrentUser.requireUserId();
    }
  }
}
