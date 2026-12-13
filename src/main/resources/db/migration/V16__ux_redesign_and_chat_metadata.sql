ALTER TABLE chat_messages ADD COLUMN created_at_ms BIGINT NOT NULL DEFAULT 0;
ALTER TABLE chat_messages ADD COLUMN seq_no INTEGER NOT NULL DEFAULT 0;
ALTER TABLE chat_messages ADD COLUMN metadata_json TEXT;

UPDATE chat_messages SET seq_no = rowid WHERE seq_no = 0;

CREATE INDEX IF NOT EXISTS idx_chat_msg_conv_seq
    ON chat_messages(conversation_id, seq_no, created_at_ms);

ALTER TABLE credit_cards ADD COLUMN credit_limit DECIMAL(12, 2);
