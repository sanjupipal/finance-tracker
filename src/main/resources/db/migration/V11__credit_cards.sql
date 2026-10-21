CREATE TABLE credit_cards (
    id VARCHAR(36) PRIMARY KEY,
    card_name VARCHAR(255) NOT NULL,
    bank_name VARCHAR(255) NOT NULL,
    holder_name VARCHAR(100) NOT NULL,
    card_network VARCHAR(50) NOT NULL,
    last4 VARCHAR(4) NOT NULL,
    expiry_date VARCHAR(10),
    annual_fee DECIMAL(12,2) DEFAULT 0.00,
    billing_cycle_day INT,
    status VARCHAR(30) NOT NULL DEFAULT 'ACTIVE',
    reward_rules TEXT,
    created_at TIMESTAMP NOT NULL
);

CREATE INDEX idx_credit_cards_status ON credit_cards(status);
