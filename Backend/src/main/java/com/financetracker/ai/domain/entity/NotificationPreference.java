package com.financetracker.ai.domain.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import java.time.LocalDateTime;
import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
@Entity
@Table(name = "notification_preferences")
public class NotificationPreference {

    @Id
    @Column(name = "id", length = 36, nullable = false)
    private String id;

    /** Owning user; NULL rows form the template catalogue and are never exposed. */
    @Column(name = "user_id", length = 36)
    private String userId;

    @Column(name = "alert_key", length = 60, nullable = false)
    private String alertKey;

    @Column(name = "category", length = 30, nullable = false)
    private String category;

    @Column(name = "label", length = 120, nullable = false)
    private String label;

    @Column(name = "description", length = 255)
    private String description;

    @Column(name = "enabled", nullable = false)
    private boolean enabled = true;

    @Column(name = "threshold_value", columnDefinition = "DECIMAL(15, 2)")
    private BigDecimal thresholdValue;

    @Column(name = "frequency", length = 30, nullable = false)
    private String frequency = "IMMEDIATE";

    @Column(name = "in_app_enabled", nullable = false)
    private boolean inAppEnabled = true;

    @Column(name = "email_enabled", nullable = false)
    private boolean emailEnabled = false;

    @Column(name = "quiet_hours_start", length = 5)
    private String quietHoursStart;

    @Column(name = "quiet_hours_end", length = 5)
    private String quietHoursEnd;

    @Column(name = "updated_at", nullable = false)
    private LocalDateTime updatedAt = LocalDateTime.now();
}
