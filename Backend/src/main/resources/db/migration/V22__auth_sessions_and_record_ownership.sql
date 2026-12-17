-- V22: session-based authentication support and per-user ownership of finance records.
-- Existing rows keep owner_user_id NULL here; BootstrapAdminService assigns legacy rows
-- to the configured bootstrap administrator at startup (idempotent). NULL-owner rows are
-- invisible to every USER-scoped query.

ALTER TABLE users ADD COLUMN IF NOT EXISTS last_login_at TIMESTAMP;

ALTER TABLE users ADD CONSTRAINT ck_users_role CHECK (role IN ('USER', 'ADMIN'));

ALTER TABLE accounts ADD COLUMN IF NOT EXISTS owner_user_id VARCHAR(36) REFERENCES users(id);
ALTER TABLE transactions ADD COLUMN IF NOT EXISTS owner_user_id VARCHAR(36) REFERENCES users(id);
ALTER TABLE budgets ADD COLUMN IF NOT EXISTS owner_user_id VARCHAR(36) REFERENCES users(id);
ALTER TABLE goals ADD COLUMN IF NOT EXISTS owner_user_id VARCHAR(36) REFERENCES users(id);
ALTER TABLE investments ADD COLUMN IF NOT EXISTS owner_user_id VARCHAR(36) REFERENCES users(id);
ALTER TABLE bills ADD COLUMN IF NOT EXISTS owner_user_id VARCHAR(36) REFERENCES users(id);
ALTER TABLE credit_cards ADD COLUMN IF NOT EXISTS owner_user_id VARCHAR(36) REFERENCES users(id);

-- Budgets are unique per owner: two users may budget the same category and month.
ALTER TABLE budgets DROP CONSTRAINT IF EXISTS budgets_category_id_year_month_key;
ALTER TABLE budgets ADD CONSTRAINT uk_budgets_owner_category_month UNIQUE (owner_user_id, category_id, year_month);

CREATE INDEX IF NOT EXISTS idx_accounts_owner ON accounts(owner_user_id);
CREATE INDEX IF NOT EXISTS idx_transactions_owner ON transactions(owner_user_id);
CREATE INDEX IF NOT EXISTS idx_budgets_owner ON budgets(owner_user_id);
CREATE INDEX IF NOT EXISTS idx_goals_owner ON goals(owner_user_id);
CREATE INDEX IF NOT EXISTS idx_investments_owner ON investments(owner_user_id);
CREATE INDEX IF NOT EXISTS idx_bills_owner ON bills(owner_user_id);
CREATE INDEX IF NOT EXISTS idx_credit_cards_owner ON credit_cards(owner_user_id);
