package com.financetracker.ai.domain.entity;
import jakarta.persistence.*;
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

}