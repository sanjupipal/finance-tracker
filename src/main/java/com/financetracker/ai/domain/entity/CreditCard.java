package com.financetracker.ai.domain.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import java.time.LocalDateTime;

@Entity
@Table(name = "credit_cards")
public class CreditCard {

    @Id
    @Column(name = "id", length = 36, nullable = false)
    private String id;

    @Column(name = "card_name", length = 255, nullable = false)
    private String cardName;

    @Column(name = "bank_name", length = 255, nullable = false)
    private String bankName;

    @Column(name = "holder_name", length = 100, nullable = false)
    private String holderName;

    @Column(name = "card_network", length = 50, nullable = false)
    private String cardNetwork;

    @Column(name = "last4", length = 4, nullable = false)
    private String last4;

    @Column(name = "expiry_date", length = 10)
    private String expiryDate;

    @Column(name = "annual_fee", columnDefinition = "DECIMAL(12, 2)")
    private BigDecimal annualFee = BigDecimal.ZERO;

    @Column(name = "billing_cycle_day")
    private Integer billingCycleDay;

    @Column(name = "status", length = 30, nullable = false)
    private String status = "ACTIVE";

    @Column(name = "reward_rules", columnDefinition = "TEXT")
    private String rewardRules;

    @Column(name = "created_at", nullable = false)
    private LocalDateTime createdAt = LocalDateTime.now();

    protected CreditCard() {}

    public CreditCard(String id, String cardName, String bankName, String holderName,
                      String cardNetwork, String last4, String expiryDate,
                      BigDecimal annualFee, Integer billingCycleDay, String status, String rewardRules) {
        this.id = id;
        this.cardName = cardName;
        this.bankName = bankName;
        this.holderName = holderName;
        this.cardNetwork = cardNetwork;
        this.last4 = last4;
        this.expiryDate = expiryDate;
        if (annualFee != null) this.annualFee = annualFee;
        this.billingCycleDay = billingCycleDay;
        if (status != null) this.status = status;
        this.rewardRules = rewardRules;
        this.createdAt = LocalDateTime.now();
    }

    public String getId() { return id; }
    public String getCardName() { return cardName; }
    public String getBankName() { return bankName; }
    public String getHolderName() { return holderName; }
    public String getCardNetwork() { return cardNetwork; }
    public String getLast4() { return last4; }
    public String getExpiryDate() { return expiryDate; }
    public BigDecimal getAnnualFee() { return annualFee; }
    public Integer getBillingCycleDay() { return billingCycleDay; }
    public String getStatus() { return status; }
    public String getRewardRules() { return rewardRules; }
    public LocalDateTime getCreatedAt() { return createdAt; }

    public void setCardName(String cardName) { this.cardName = cardName; }
    public void setBankName(String bankName) { this.bankName = bankName; }
    public void setHolderName(String holderName) { this.holderName = holderName; }
    public void setCardNetwork(String cardNetwork) { this.cardNetwork = cardNetwork; }
    public void setLast4(String last4) { this.last4 = last4; }
    public void setExpiryDate(String expiryDate) { this.expiryDate = expiryDate; }
    public void setAnnualFee(BigDecimal annualFee) { this.annualFee = annualFee; }
    public void setBillingCycleDay(Integer billingCycleDay) { this.billingCycleDay = billingCycleDay; }
    public void setStatus(String status) { this.status = status; }
    public void setRewardRules(String rewardRules) { this.rewardRules = rewardRules; }
}
