ALTER TABLE chat_conversations
    ALTER COLUMN created_at TYPE TIMESTAMP USING created_at::TIMESTAMP,
    ALTER COLUMN updated_at TYPE TIMESTAMP USING updated_at::TIMESTAMP;
ALTER TABLE chat_messages
    ALTER COLUMN created_at TYPE TIMESTAMP USING created_at::TIMESTAMP;