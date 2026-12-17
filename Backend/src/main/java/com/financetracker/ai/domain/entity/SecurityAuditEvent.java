package com.financetracker.ai.domain.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.LocalDateTime;

@Entity
@Table(name = "security_audit_events")
public class SecurityAuditEvent {

    @Id
    @Column(name = "id", length = 36, nullable = false)
    private String id;

    @Column(name = "event_type", length = 60, nullable = false)
    private String eventType;

    @Column(name = "actor_scope", length = 80)
    private String actorScope;

    @Column(name = "resource_type", length = 60)
    private String resourceType;

    @Column(name = "resource_id", length = 80)
    private String resourceId;

    @Column(name = "outcome", length = 30, nullable = false)
    private String outcome;

    @Column(name = "details", length = 500)
    private String details;

    @Column(name = "created_at", nullable = false)
    private LocalDateTime createdAt = LocalDateTime.now();

    protected SecurityAuditEvent() {}

    public SecurityAuditEvent(String id, String eventType, String actorScope, String resourceType,
                              String resourceId, String outcome, String details) {
        this.id = id;
        this.eventType = eventType;
        this.actorScope = actorScope;
        this.resourceType = resourceType;
        this.resourceId = resourceId;
        this.outcome = outcome;
        this.details = details;
        this.createdAt = LocalDateTime.now();
    }

    public String getId() { return id; }
    public String getEventType() { return eventType; }
    public String getActorScope() { return actorScope; }
    public String getResourceType() { return resourceType; }
    public String getResourceId() { return resourceId; }
    public String getOutcome() { return outcome; }
    public String getDetails() { return details; }
    public LocalDateTime getCreatedAt() { return createdAt; }
}
