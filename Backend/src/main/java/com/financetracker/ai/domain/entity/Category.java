package com.financetracker.ai.domain.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

@Entity
@Table(name = "categories")
public class Category {

    @Id
    @Column(name = "id", length = 50, nullable = false)
    private String id;

    @Column(name = "name", length = 100, nullable = false)
    private String name;

    @Column(name = "group_type", length = 50, nullable = false)
    private String groupType;

    @Column(name = "parent_id", length = 50)
    private String parentId;

    protected Category() {}

    public Category(String id, String name, String groupType) {
        this.id = id;
        this.name = name;
        this.groupType = groupType;
    }

    public String getId() { return id; }
    public String getName() { return name; }
    public String getGroupType() { return groupType; }
    public String getParentId() { return parentId; }
    public void setParentId(String parentId) { this.parentId = parentId; }
}
