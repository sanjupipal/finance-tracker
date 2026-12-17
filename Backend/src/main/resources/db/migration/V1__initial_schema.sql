CREATE TABLE persons (
    id VARCHAR(36) PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    monthly_income DECIMAL(15, 2) NOT NULL DEFAULT 0.00,
    currency VARCHAR(3) NOT NULL DEFAULT 'INR',
    active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE accounts (
    id VARCHAR(36) PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    institution VARCHAR(100) NOT NULL,
    account_type VARCHAR(50) NOT NULL,
    person_id VARCHAR(36) REFERENCES persons(id),
    active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE categories (
    id VARCHAR(50) PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    group_type VARCHAR(50) NOT NULL,
    parent_id VARCHAR(50) REFERENCES categories(id)
);

CREATE TABLE transactions (
    id VARCHAR(36) PRIMARY KEY,
    tx_date TIMESTAMP NOT NULL,
    amount DECIMAL(15, 2) NOT NULL,
    currency VARCHAR(3) NOT NULL DEFAULT 'INR',
    type VARCHAR(30) NOT NULL,
    merchant VARCHAR(150),
    category_id VARCHAR(50) REFERENCES categories(id),
    person_id VARCHAR(36) REFERENCES persons(id),
    account_id VARCHAR(36) REFERENCES accounts(id),
    payment_method VARCHAR(50),
    reference_id VARCHAR(100),
    source VARCHAR(50) NOT NULL,
    raw_message_id VARCHAR(36),
    confidence DECIMAL(5, 4) NOT NULL DEFAULT 1.0000,
    status VARCHAR(30) NOT NULL,
    notes TEXT,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE raw_messages (
    id VARCHAR(36) PRIMARY KEY,
    source VARCHAR(50) NOT NULL,
    message_hash VARCHAR(64) UNIQUE NOT NULL,
    message_text TEXT NOT NULL,
    received_at TIMESTAMP,
    processing_status VARCHAR(30) NOT NULL,
    classification VARCHAR(50),
    transaction_id VARCHAR(36) REFERENCES transactions(id),
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE merchant_rules (
    id VARCHAR(36) PRIMARY KEY,
    pattern VARCHAR(150) NOT NULL,
    merchant_name VARCHAR(150) NOT NULL,
    category_id VARCHAR(50) REFERENCES categories(id),
    match_type VARCHAR(30) NOT NULL DEFAULT 'CONTAINS'
);

CREATE TABLE goals (
    id VARCHAR(36) PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    target_amount DECIMAL(15, 2) NOT NULL,
    current_amount DECIMAL(15, 2) NOT NULL DEFAULT 0.00,
    monthly_contribution DECIMAL(15, 2) NOT NULL DEFAULT 0.00,
    target_date DATE,
    status VARCHAR(30) NOT NULL DEFAULT 'ACTIVE'
);

CREATE TABLE investments (
    id VARCHAR(36) PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    type VARCHAR(50) NOT NULL,
    contribution_amount DECIMAL(15, 2) NOT NULL,
    investment_date DATE NOT NULL,
    person_id VARCHAR(36) REFERENCES persons(id),
    account_id VARCHAR(36) REFERENCES accounts(id),
    notes TEXT
);

CREATE TABLE import_batches (
    id VARCHAR(36) PRIMARY KEY,
    source VARCHAR(50) NOT NULL,
    total_messages INT DEFAULT 0,
    processed_messages INT DEFAULT 0,
    successful_messages INT DEFAULT 0,
    review_messages INT DEFAULT 0,
    ignored_messages INT DEFAULT 0,
    duplicate_messages INT DEFAULT 0,
    failed_messages INT DEFAULT 0,
    status VARCHAR(30) NOT NULL,
    started_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    completed_at TIMESTAMP
);

CREATE INDEX idx_tx_date ON transactions(tx_date);
CREATE INDEX idx_tx_category ON transactions(category_id);
CREATE INDEX idx_tx_person ON transactions(person_id);
CREATE INDEX idx_tx_account ON transactions(account_id);
CREATE INDEX idx_tx_status ON transactions(status);
CREATE INDEX idx_raw_msg_hash ON raw_messages(message_hash);
