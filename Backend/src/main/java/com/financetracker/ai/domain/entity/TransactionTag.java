package com.financetracker.ai.domain.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.IdClass;
import jakarta.persistence.Table;
import java.io.Serializable;
import java.util.Objects;

@Entity
@Table(name = "transaction_tags")
@IdClass(TransactionTag.Key.class)
public class TransactionTag {

    @Id
    @Column(name = "transaction_id", length = 36, nullable = false)
    private String transactionId;

    @Id
    @Column(name = "tag_id", length = 36, nullable = false)
    private String tagId;

    protected TransactionTag() {}

    public TransactionTag(String transactionId, String tagId) {
        this.transactionId = transactionId;
        this.tagId = tagId;
    }

    public String getTransactionId() { return transactionId; }
    public String getTagId() { return tagId; }

    public static class Key implements Serializable {
        private String transactionId;
        private String tagId;

        public Key() {}

        public Key(String transactionId, String tagId) {
            this.transactionId = transactionId;
            this.tagId = tagId;
        }

        @Override
        public boolean equals(Object o) {
            if (this == o) return true;
            if (!(o instanceof Key other)) return false;
            return Objects.equals(transactionId, other.transactionId)
                    && Objects.equals(tagId, other.tagId);
        }

        @Override
        public int hashCode() {
            return Objects.hash(transactionId, tagId);
        }
    }
}
