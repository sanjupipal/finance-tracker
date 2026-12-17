-- ============================================================
-- Finance Tracker - Chat Conversation Persistence
-- SQLite / Flyway migration
-- ============================================================

-- Store each chat session independently.
-- The conversation ID is returned to the client and reused for
-- subsequent messages in the same chat session.

CREATE TABLE chat_conversations (
                                    id TEXT PRIMARY KEY NOT NULL,
                                    created_at TEXT NOT NULL,
                                    updated_at TEXT NOT NULL
);

-- Store individual user and assistant messages.
-- Conversation history is used only for conversational context.
-- Actual financial figures must continue to come from the
-- authoritative finance services.

CREATE TABLE chat_messages (
                               id TEXT PRIMARY KEY NOT NULL,
                               conversation_id TEXT NOT NULL,
                               role TEXT NOT NULL,
                               content TEXT NOT NULL,
                               created_at TEXT NOT NULL,

                               CONSTRAINT fk_chat_message_conversation
                                   FOREIGN KEY (conversation_id)
                                       REFERENCES chat_conversations(id)
                                       ON DELETE CASCADE
);

-- Optimize retrieval of recently updated conversations.

CREATE INDEX idx_chat_conversation_updated
    ON chat_conversations(updated_at);

-- Optimize retrieval of messages for a conversation
-- in chronological order.

CREATE INDEX idx_chat_message_conversation_created
    ON chat_messages(conversation_id, created_at);