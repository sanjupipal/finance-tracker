package com.financetracker.ai.domain.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.LocalDateTime;

@Entity
@Table(name = "user_security_events")
public class UserSecurityEvent {

    @Id
    @Column(name = "id", length = 36, nullable = false)
    private String id;

    @Column(name = "user_id", length = 36, nullable = false)
    private String userId;

    @Column(name = "event_type", length = 60, nullable = false)
    private String eventType;

    @Column(name = "outcome", length = 30, nullable = false)
    private String outcome;

    @Column(name = "created_at", nullable = false)
    private LocalDateTime createdAt = LocalDateTime.now();

    protected UserSecurityEvent() {}

    public UserSecurityEvent(String id, String userId, String eventType, String outcome) {
        this.id = id;
        this.userId = userId;
        this.eventType = eventType;
        this.outcome = outcome;
        this.createdAt = LocalDateTime.now();
    }

    public String getId() { return id; }
    public String getUserId() { return userId; }
    public String getEventType() { return eventType; }
    public String getOutcome() { return outcome; }
    public LocalDateTime getCreatedAt() { return createdAt; }
}
