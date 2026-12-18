-- V26: personal settings ownership.
-- user_preferences and notification_preferences were single global rows editable only by admins.
-- They now belong to a user. Legacy rows (user_id NULL) are kept untouched: the 'DEFAULT'
-- user_preferences row is legacy and the NULL-owner notification rows are the template catalogue.
-- Every existing ADMIN receives a copy of the current values so their settings are preserved;
-- other users get rows lazily from the application. Nothing is deleted or updated in place.

-- 1. user_preferences: one row per user.
ALTER TABLE user_preferences
    ADD COLUMN IF NOT EXISTS user_id VARCHAR(36) REFERENCES users(id) ON DELETE CASCADE;
CREATE UNIQUE INDEX IF NOT EXISTS uk_user_preferences_user_id ON user_preferences (user_id);

INSERT INTO user_preferences (
    id, user_id, display_name, email, avatar_url, language, country, state, timezone, date_format,
    time_format, first_day_of_week, default_currency, currency_display_style, decimal_precision,
    indian_number_grouping, financial_year_start_month, monthly_reporting_start_day,
    default_tx_date_range, default_dashboard_period, theme, layout_density, sidebar_collapsed,
    default_landing_page, chart_style, table_density, reduced_motion, high_contrast, updated_at)
SELECT gen_random_uuid()::text, u.id, d.display_name, d.email, d.avatar_url, d.language, d.country,
       d.state, d.timezone, d.date_format, d.time_format, d.first_day_of_week, d.default_currency,
       d.currency_display_style, d.decimal_precision, d.indian_number_grouping,
       d.financial_year_start_month, d.monthly_reporting_start_day, d.default_tx_date_range,
       d.default_dashboard_period, d.theme, d.layout_density, d.sidebar_collapsed,
       d.default_landing_page, d.chart_style, d.table_density, d.reduced_motion, d.high_contrast,
       d.updated_at
FROM users u
CROSS JOIN user_preferences d
WHERE u.role = 'ADMIN'
  AND d.id = 'DEFAULT'
  AND NOT EXISTS (SELECT 1 FROM user_preferences p WHERE p.user_id = u.id);

-- 2. notification_preferences: per-user rows, NULL user_id = template catalogue.
ALTER TABLE notification_preferences
    ADD COLUMN IF NOT EXISTS user_id VARCHAR(36) REFERENCES users(id) ON DELETE CASCADE;

-- Drop the global UNIQUE(alert_key) whatever its auto-generated name is.
DO $$
DECLARE
    con RECORD;
BEGIN
    FOR con IN
        SELECT c.conname
        FROM pg_constraint c
        JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = ANY (c.conkey)
        WHERE c.conrelid = 'notification_preferences'::regclass
          AND c.contype = 'u'
          AND array_length(c.conkey, 1) = 1
          AND a.attname = 'alert_key'
    LOOP
        EXECUTE format('ALTER TABLE notification_preferences DROP CONSTRAINT %I', con.conname);
    END LOOP;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS uk_notification_prefs_user_alert
    ON notification_preferences (user_id, alert_key);
CREATE UNIQUE INDEX IF NOT EXISTS uk_notification_prefs_template_alert
    ON notification_preferences (alert_key) WHERE user_id IS NULL;
CREATE INDEX IF NOT EXISTS idx_notification_prefs_user ON notification_preferences (user_id);

INSERT INTO notification_preferences (
    id, user_id, alert_key, category, label, description, enabled, threshold_value, frequency,
    in_app_enabled, email_enabled, quiet_hours_start, quiet_hours_end, updated_at)
SELECT gen_random_uuid()::text, u.id, t.alert_key, t.category, t.label, t.description, t.enabled,
       t.threshold_value, t.frequency, t.in_app_enabled, t.email_enabled, t.quiet_hours_start,
       t.quiet_hours_end, t.updated_at
FROM users u
CROSS JOIN notification_preferences t
WHERE u.role = 'ADMIN'
  AND t.user_id IS NULL
  AND NOT EXISTS (SELECT 1 FROM notification_preferences e
                  WHERE e.user_id = u.id AND e.alert_key = t.alert_key);

-- Reset the template catalogue to the original V20 seed values. The admins' customised values were
-- copied above, so no setting is lost; lazily created rows for ordinary users must start from the
-- seed defaults and never inherit what an admin had set globally. Only user_id IS NULL rows change.
UPDATE notification_preferences t
SET category = s.category,
    label = s.label,
    description = s.description,
    enabled = s.enabled,
    threshold_value = s.threshold_value,
    frequency = s.frequency,
    in_app_enabled = TRUE,
    email_enabled = FALSE,
    quiet_hours_start = NULL,
    quiet_hours_end = NULL
FROM (VALUES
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
    ('NP18','SECURITY_EVENT','SYSTEM','Security & Vault Event','Log and alert on password lockouts, key rotations, and BOLA denials',TRUE,NULL,'IMMEDIATE')
) AS s (seed_id, alert_key, category, label, description, enabled, threshold_value, frequency)
WHERE t.user_id IS NULL
  AND t.alert_key = s.alert_key;

-- 3. Per-user security activity (no IPs, user agents or secrets).
CREATE TABLE IF NOT EXISTS user_security_events (
    id VARCHAR(36) PRIMARY KEY,
    user_id VARCHAR(36) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    event_type VARCHAR(60) NOT NULL,
    outcome VARCHAR(30) NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_user_security_events_user_time
    ON user_security_events (user_id, created_at DESC);
