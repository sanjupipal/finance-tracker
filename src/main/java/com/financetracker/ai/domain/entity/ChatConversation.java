package com.financetracker.ai.domain.entity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.util.UUID;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

@Entity
@Table(
        name = "chat_conversations"
)
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class ChatConversation {

    @Id
    @JdbcTypeCode(SqlTypes.VARCHAR)
    @Column(
            name = "id",
            nullable = false,
            updatable = false,
            length = 36
    )
    private UUID id;

    @Column(name = "active_filters_json", columnDefinition = "TEXT")
    private String activeFiltersJson;

}