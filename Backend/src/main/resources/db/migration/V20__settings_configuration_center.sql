-- V20: Complete Settings & Configuration Center schema (Profile, Regional Finance,
-- Household Members, Accounts/Cards prefs, Merchant Rules v2 + History, Automation,
-- Budgets, Notifications, AI/RAG, Security, Backup & Appearance).

CREATE TABLE user_preferences (
    id VARCHAR(36) PRIMARY KEY,
    display_name VARCHAR(100) NOT NULL DEFAULT 'Household Owner',
    email VARCHAR(255),
    avatar_url VARCHAR(500),
    language VARCHAR(20) NOT NULL DEFAULT 'en-IN',
    country VARCHAR(10) NOT NULL DEFAULT 'IN',
    state VARCHAR(80),
    timezone VARCHAR(64) NOT NULL DEFAULT 'Asia/Kolkata',
    date_format VARCHAR(20) NOT NULL DEFAULT 'DD/MM/YYYY',
    time_format VARCHAR(10) NOT NULL DEFAULT '12H',
    first_day_of_week VARCHAR(15) NOT NULL DEFAULT 'MONDAY',
    default_currency VARCHAR(3) NOT NULL DEFAULT 'INR',
    currency_display_style VARCHAR(20) NOT NULL DEFAULT 'SYMBOL',
    decimal_precision INT NOT NULL DEFAULT 2,
    indian_number_grouping BOOLEAN NOT NULL DEFAULT TRUE,
    financial_year_start_month INT NOT NULL DEFAULT 4,
    monthly_reporting_start_day INT NOT NULL DEFAULT 1,
    default_tx_date_range VARCHAR(30) NOT NULL DEFAULT '30D',
    default_dashboard_period VARCHAR(30) NOT NULL DEFAULT 'MONTH',
    theme VARCHAR(20) NOT NULL DEFAULT 'system',
    layout_density VARCHAR(20) NOT NULL DEFAULT 'comfortable',
    sidebar_collapsed BOOLEAN NOT NULL DEFAULT FALSE,
    default_landing_page VARCHAR(50) NOT NULL DEFAULT '/',
    chart_style VARCHAR(20) NOT NULL DEFAULT 'BAR',
    table_density VARCHAR(20) NOT NULL DEFAULT 'COMFORTABLE',
    reduced_motion BOOLEAN NOT NULL DEFAULT FALSE,
    high_contrast BOOLEAN NOT NULL DEFAULT FALSE,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

INSERT INTO user_preferences (id) VALUES ('DEFAULT');

CREATE TABLE household_preferences (
    id VARCHAR(36) PRIMARY KEY,
    enable_merchant_rules BOOLEAN NOT NULL DEFAULT TRUE,
    enable_local_ai_suggestions BOOLEAN NOT NULL DEFAULT TRUE,
    default_unmatched_category_id VARCHAR(50),
    review_low_confidence_threshold DECIMAL(5, 4) NOT NULL DEFAULT 0.8000,
    auto_approve_threshold DECIMAL(5, 4) NOT NULL DEFAULT 0.9000,
    exact_dedup_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    reference_dedup_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    probable_dedup_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    recognize_own_account_transfers BOOLEAN NOT NULL DEFAULT TRUE,
    link_card_settlements BOOLEAN NOT NULL DEFAULT TRUE,
    exclude_transfers_from_expense BOOLEAN NOT NULL DEFAULT TRUE,
    default_transfer_category_id VARCHAR(50) DEFAULT 'TRF01',
    auto_import_trusted BOOLEAN NOT NULL DEFAULT TRUE,
    require_preview_before_import BOOLEAN NOT NULL DEFAULT TRUE,
    exclude_failed_transactions BOOLEAN NOT NULL DEFAULT TRUE,
    keep_source_evidence BOOLEAN NOT NULL DEFAULT TRUE,
    preserve_original_description BOOLEAN NOT NULL DEFAULT TRUE,
    default_household_monthly_budget DECIMAL(15, 2) NOT NULL DEFAULT 100000.00,
    budget_period VARCHAR(20) NOT NULL DEFAULT 'MONTHLY',
    needs_pct INT NOT NULL DEFAULT 50,
    wants_pct INT NOT NULL DEFAULT 30,
    investments_pct INT NOT NULL DEFAULT 20,
    rollover_unused_budgets BOOLEAN NOT NULL DEFAULT FALSE,
    budget_reset_day INT NOT NULL DEFAULT 1,
    warn_at_50 BOOLEAN NOT NULL DEFAULT FALSE,
    warn_at_75 BOOLEAN NOT NULL DEFAULT TRUE,
    warn_at_90 BOOLEAN NOT NULL DEFAULT TRUE,
    warn_at_100 BOOLEAN NOT NULL DEFAULT TRUE,
    stmt_auto_detect_bank BOOLEAN NOT NULL DEFAULT TRUE,
    stmt_auto_detect_kind BOOLEAN NOT NULL DEFAULT TRUE,
    stmt_ocr_fallback_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    stmt_ai_assist_enabled BOOLEAN NOT NULL DEFAULT FALSE,
    stmt_max_upload_mb INT NOT NULL DEFAULT 15,
    stmt_require_reconciliation BOOLEAN NOT NULL DEFAULT TRUE,
    stmt_duplicate_policy VARCHAR(30) NOT NULL DEFAULT 'FLAG_FOR_REVIEW',
    stmt_exclude_failed_rows BOOLEAN NOT NULL DEFAULT TRUE,
    stmt_auto_commit_threshold DECIMAL(5, 4) NOT NULL DEFAULT 0.9000,
    stmt_temp_cleanup_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    gmail_sync_frequency_minutes INT NOT NULL DEFAULT 60,
    gmail_financial_filter_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    gmail_attachments_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    email_retention_days INT NOT NULL DEFAULT 365,
    attachment_retention_days INT NOT NULL DEFAULT 365,
    ai_history_retention_days INT NOT NULL DEFAULT 180,
    ai_local_only_mode BOOLEAN NOT NULL DEFAULT TRUE,
    external_llm_consent BOOLEAN NOT NULL DEFAULT FALSE,
    ai_mask_sensitive_fields BOOLEAN NOT NULL DEFAULT TRUE,
    rag_doc_indexing_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    rag_tx_retrieval_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    rag_semantic_search_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    rag_hybrid_retrieval_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    rag_result_limit INT NOT NULL DEFAULT 5,
    rag_min_similarity DECIMAL(4, 2) NOT NULL DEFAULT 0.30,
    rag_citations_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    ai_timeout_seconds INT NOT NULL DEFAULT 30,
    ai_max_response_tokens INT NOT NULL DEFAULT 800,
    session_timeout_minutes INT NOT NULL DEFAULT 60,
    require_confirm_destructive BOOLEAN NOT NULL DEFAULT TRUE,
    last_backup_at TIMESTAMP,
    last_backup_checksum VARCHAR(128),
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

INSERT INTO household_preferences (id) VALUES ('DEFAULT');

CREATE TABLE notification_preferences (
    id VARCHAR(36) PRIMARY KEY,
    alert_key VARCHAR(60) NOT NULL UNIQUE,
    category VARCHAR(30) NOT NULL,
    label VARCHAR(120) NOT NULL,
    description VARCHAR(255),
    enabled BOOLEAN NOT NULL DEFAULT TRUE,
    threshold_value DECIMAL(15, 2),
    frequency VARCHAR(30) NOT NULL DEFAULT 'IMMEDIATE',
    in_app_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    email_enabled BOOLEAN NOT NULL DEFAULT FALSE,
    quiet_hours_start VARCHAR(5),
    quiet_hours_end VARCHAR(5),
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

INSERT INTO notification_preferences (id, alert_key, category, label, description, enabled, threshold_value, frequency) VALUES
('NP01','LARGE_TRANSACTION','FINANCIAL','Large Transaction Alert','Notify when any single transaction exceeds threshold',TRUE,25000.00,'IMMEDIATE'),
('NP02','UNUSUAL_TRANSACTION','FINANCIAL','Unusual Spend Pattern','Alert on unusual merchant or spike above historical norm',TRUE,NULL,'DAILY_DIGEST'),
('NP03','LARGE_EXPENSE','FINANCIAL','Large Expense Warning','Alert when an expense outflow exceeds threshold',TRUE,15000.00,'IMMEDIATE'),
('NP04','INCOME_RECEIVED','FINANCIAL','Salary / Income Credited','Confirm when salary or recurring income arrives',TRUE,NULL,'IMMEDIATE'),
('NP05','FAILED_TRANSACTION','FINANCIAL','Failed Transaction Alert','Warn on declined UPI/card transactions',TRUE,NULL,'IMMEDIATE'),
('NP06','DUPLICATE_DETECTED','FINANCIAL','Duplicate Candidate Found','Flag overlapping email/statement records for review',TRUE,NULL,'DAILY_DIGEST'),
('NP07','CARD_DUE_DATE','FINANCIAL','Credit Card Due Date','Remind before monthly credit card payment due date',TRUE,5.00,'DAILY_DIGEST'),
('NP08','CARD_UTILIZATION','FINANCIAL','Credit Card Utilization Warning','Warn when card balance exceeds percentage of credit limit',TRUE,70.00,'DAILY_DIGEST'),
('NP09','BUDGET_WARNING','FINANCIAL','Budget Threshold Warning','Notify when category spend crosses configured budget percentage',TRUE,75.00,'DAILY_DIGEST'),
('NP10','BUDGET_EXCEEDED','FINANCIAL','Budget Exceeded Alert','Alert immediately when a category budget exceeds 100%',TRUE,100.00,'IMMEDIATE'),
('NP11','LOW_BALANCE','FINANCIAL','Low Account Balance','Warn when bank balance drops below threshold',TRUE,5000.00,'DAILY_DIGEST'),
('NP12','RECONCILIATION_FAILURE','SYSTEM','Statement Reconciliation Mismatch','Alert if opening/closing balances fail arithmetic check',TRUE,NULL,'IMMEDIATE'),
('NP13','STATEMENT_IMPORT_FAILURE','SYSTEM','Statement Import Failed','Alert when an uploaded or Gmail statement fails parsing',TRUE,NULL,'IMMEDIATE'),
('NP14','GMAIL_TOKEN_EXPIRED','SYSTEM','Gmail OAuth Reauth Needed','Notify if Gmail access/refresh token requires reconnection',TRUE,NULL,'IMMEDIATE'),
('NP15','GMAIL_SYNC_FAILED','SYSTEM','Gmail Sync Job Failure','Warn when mailbox synchronization reports failed items',TRUE,NULL,'IMMEDIATE'),
('NP16','PDF_DECRYPTION_FAILED','SYSTEM','PDF Password Unlock Failed','Alert when saved bank PDF vault rules fail decryption',TRUE,NULL,'IMMEDIATE'),
('NP17','BACKUP_REQUIRED','SYSTEM','Backup Reminder','Remind if no JSON backup was exported within configured days',TRUE,30.00,'WEEKLY'),
('NP18','SECURITY_EVENT','SYSTEM','Security & Vault Event','Log and alert on password lockouts, key rotations, and BOLA denials',TRUE,NULL,'IMMEDIATE');

-- Enhance persons (Household Members)
ALTER TABLE persons ADD COLUMN relationship VARCHAR(60) DEFAULT 'MEMBER';
ALTER TABLE persons ADD COLUMN income_type VARCHAR(30) NOT NULL DEFAULT 'FIXED_SALARY';
ALTER TABLE persons ADD COLUMN income_frequency VARCHAR(20) NOT NULL DEFAULT 'MONTHLY';
ALTER TABLE persons ADD COLUMN household_contribution_pct DECIMAL(5, 2) DEFAULT 100.00;
ALTER TABLE persons ADD COLUMN employment_status VARCHAR(40) DEFAULT 'EMPLOYED';
ALTER TABLE persons ADD COLUMN is_primary BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE persons ADD COLUMN notes VARCHAR(500);
ALTER TABLE persons ADD COLUMN archived_at TIMESTAMP;

-- Enhance accounts & credit cards preferences
ALTER TABLE accounts ADD COLUMN display_name VARCHAR(120);
ALTER TABLE accounts ADD COLUMN account_group VARCHAR(40) DEFAULT 'PRIMARY';
ALTER TABLE accounts ADD COLUMN include_in_net_worth BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE accounts ADD COLUMN include_in_cash_flow BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE accounts ADD COLUMN include_in_reports BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE accounts ADD COLUMN default_category_id VARCHAR(50);
ALTER TABLE accounts ADD COLUMN sync_preference VARCHAR(30) DEFAULT 'AUTO';
ALTER TABLE accounts ADD COLUMN low_balance_threshold DECIMAL(15, 2);

ALTER TABLE credit_cards ADD COLUMN warning_threshold_pct INT NOT NULL DEFAULT 75;
ALTER TABLE credit_cards ADD COLUMN default_payment_account_id VARCHAR(36);
ALTER TABLE credit_cards ADD COLUMN reminder_enabled BOOLEAN NOT NULL DEFAULT TRUE;

-- Enhance merchant_rules & track versioned history
ALTER TABLE merchant_rules ADD COLUMN rule_name VARCHAR(120);
ALTER TABLE merchant_rules ADD COLUMN direction VARCHAR(20);
ALTER TABLE merchant_rules ADD COLUMN economic_class VARCHAR(40) DEFAULT 'EXPENSE';
ALTER TABLE merchant_rules ADD COLUMN account_id VARCHAR(36);
ALTER TABLE merchant_rules ADD COLUMN card_id VARCHAR(36);
ALTER TABLE merchant_rules ADD COLUMN source_scope VARCHAR(40) DEFAULT 'ALL';
ALTER TABLE merchant_rules ADD COLUMN priority INT NOT NULL DEFAULT 50;
ALTER TABLE merchant_rules ADD COLUMN active BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE merchant_rules ADD COLUMN confidence DECIMAL(5, 4) NOT NULL DEFAULT 0.9500;
ALTER TABLE merchant_rules ADD COLUMN match_count BIGINT NOT NULL DEFAULT 0;
ALTER TABLE merchant_rules ADD COLUMN last_matched_at TIMESTAMP;
ALTER TABLE merchant_rules ADD COLUMN created_at TIMESTAMP;
ALTER TABLE merchant_rules ADD COLUMN updated_at TIMESTAMP;
UPDATE merchant_rules SET created_at = CURRENT_TIMESTAMP WHERE created_at IS NULL;
UPDATE merchant_rules SET updated_at = CURRENT_TIMESTAMP WHERE updated_at IS NULL;

CREATE TABLE merchant_rule_history (
    id VARCHAR(36) PRIMARY KEY,
    rule_id VARCHAR(36) NOT NULL,
    version_number INT NOT NULL,
    pattern VARCHAR(150) NOT NULL,
    match_type VARCHAR(30) NOT NULL,
    merchant_name VARCHAR(150) NOT NULL,
    category_id VARCHAR(50),
    economic_class VARCHAR(40),
    priority INT NOT NULL,
    active BOOLEAN NOT NULL,
    change_summary VARCHAR(255),
    changed_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_rule_hist_rule ON merchant_rule_history(rule_id, version_number);
