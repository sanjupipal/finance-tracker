DROP TABLE IF EXISTS chat_messages;
DROP TABLE IF EXISTS chat_conversations;

CREATE TABLE chat_conversations (
                                    id TEXT PRIMARY KEY NOT NULL,
                                    created_at INTEGER NOT NULL,
                                    updated_at INTEGER NOT NULL
);
CREATE TABLE chat_messages (
                               id TEXT PRIMARY KEY NOT NULL,
                               conversation_id TEXT NOT NULL,
                               role TEXT NOT NULL,
                               content TEXT NOT NULL,
                               created_at INTEGER NOT NULL,

                               CONSTRAINT fk_chat_message_conversation
                                   FOREIGN KEY (conversation_id)
                                       REFERENCES chat_conversations(id)
                                       ON DELETE CASCADE
);