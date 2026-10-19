CREATE TABLE budgets (
    id VARCHAR(36) PRIMARY KEY,
    category_id VARCHAR(50) NOT NULL REFERENCES categories(id),
    year_month VARCHAR(7) NOT NULL,
    budget_amount DECIMAL(15, 2) NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(category_id, year_month)
);

CREATE INDEX idx_budgets_year_month ON budgets(year_month);
