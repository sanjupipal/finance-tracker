package com.financetracker.ai.domain.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.LocalDateTime;

@Entity
@Table(name = "tags")
public class Tag {

    @Id
    @Column(name = "id", length = 36, nullable = false)
    private String id;

    @Column(name = "slug", length = 64, nullable = false, unique = true)
    private String slug;

    @Column(name = "display_name", length = 80, nullable = false)
    private String displayName;

    @Column(name = "created_at", nullable = false, updatable = false)
    private LocalDateTime createdAt = LocalDateTime.now();

    protected Tag() {}

    public Tag(String id, String slug, String displayName) {
        this.id = id;
        this.slug = slug;
        this.displayName = displayName;
        this.createdAt = LocalDateTime.now();
    }

    public String getId() { return id; }
    public String getSlug() { return slug; }
    public String getDisplayName() { return displayName; }
    public LocalDateTime getCreatedAt() { return createdAt; }
}
