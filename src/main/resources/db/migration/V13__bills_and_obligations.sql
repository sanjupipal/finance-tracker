CREATE TABLE bills (
    id VARCHAR(36) PRIMARY KEY,
    name VARCHAR(150) NOT NULL,
    merchant_pattern VARCHAR(150),
    amount DECIMAL(15, 2) NOT NULL,
    is_variable_amount BOOLEAN NOT NULL DEFAULT FALSE,
    currency VARCHAR(3) NOT NULL DEFAULT 'INR',
    cadence VARCHAR(20) NOT NULL DEFAULT 'MONTHLY',
    due_day INT,
    next_due_date DATE NOT NULL,
    category_id VARCHAR(50) REFERENCES categories(id),
    account_id VARCHAR(36) REFERENCES accounts(id),
    source_document_id VARCHAR(36) REFERENCES financial_source_documents(id),
    auto_pay BOOLEAN NOT NULL DEFAULT FALSE,
    status VARCHAR(20) NOT NULL DEFAULT 'UPCOMING',
    last_paid_tx_id VARCHAR(36) REFERENCES transactions(id),
    last_paid_date DATE,
    reminder_days_before INT NOT NULL DEFAULT 3,
    notes TEXT,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_bills_status_due ON bills(status, next_due_date);

ALTER TABLE transactions ADD COLUMN bill_id VARCHAR(36) REFERENCES bills(id);
CREATE INDEX idx_tx_bill_id ON transactions(bill_id);
