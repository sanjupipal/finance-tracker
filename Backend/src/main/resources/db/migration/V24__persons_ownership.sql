-- Household members (persons) carry monthly income, so they are per-user data.
-- Legacy rows stay NULL here and are claimed by the bootstrap administrator at startup;
-- ownership is never guessed in SQL.
ALTER TABLE persons ADD COLUMN owner_user_id VARCHAR(36) REFERENCES users(id);
CREATE INDEX idx_persons_owner ON persons (owner_user_id);
