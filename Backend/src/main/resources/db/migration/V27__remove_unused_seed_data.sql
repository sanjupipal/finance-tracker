-- V27: remove the sample accounts, household members and goal inserted by V2.
-- A row is deleted only if it still equals its seed values, has no owner and is referenced nowhere
-- (including reference columns without a foreign key). Anything else is kept and listed in the log.
-- Rows already assigned to a user (by the bootstrap administrator) are therefore kept.

-- Accounts go first: an account that survives keeps its household member alive below.
DELETE FROM accounts a
USING (VALUES
    ('A01', 'HDFC Salary Account', 'HDFC', 'BANK', 'P01'),
    ('A02', 'ICICI Savings Account', 'ICICI', 'BANK', 'P02'),
    ('A03', 'HDFC Credit Card', 'HDFC', 'CREDIT_CARD', 'P01')
) AS s (id, name, institution, account_type, person_id)
WHERE a.id = s.id
  AND a.name = s.name
  AND a.institution = s.institution
  AND a.account_type = s.account_type
  AND a.person_id = s.person_id
  AND a.active = TRUE
  AND a.owner_user_id IS NULL
  AND a.updated_at = a.created_at
  AND a.current_balance IS NULL
  AND a.credit_limit IS NULL
  AND a.balance_updated_at IS NULL
  AND a.include_in_safe_to_spend = TRUE
  AND a.last4 IS NULL
  AND a.display_name IS NULL
  AND a.account_group = 'PRIMARY'
  AND a.include_in_net_worth = TRUE
  AND a.include_in_cash_flow = TRUE
  AND a.include_in_reports = TRUE
  AND a.default_category_id IS NULL
  AND a.sync_preference = 'AUTO'
  AND a.low_balance_threshold IS NULL
  AND NOT EXISTS (SELECT 1 FROM transactions t WHERE t.account_id = a.id)
  AND NOT EXISTS (SELECT 1 FROM investments i WHERE i.account_id = a.id)
  AND NOT EXISTS (SELECT 1 FROM bills b WHERE b.account_id = a.id)
  AND NOT EXISTS (SELECT 1 FROM credit_cards c
                  WHERE c.account_id = a.id OR c.default_payment_account_id = a.id)
  AND NOT EXISTS (SELECT 1 FROM merchant_rules r WHERE r.account_id = a.id)
  AND NOT EXISTS (SELECT 1 FROM document_chunks d WHERE d.account_id = a.id)
  AND NOT EXISTS (SELECT 1 FROM statement_imports si WHERE si.target_account_id = a.id)
  AND NOT EXISTS (SELECT 1 FROM security_audit_events e WHERE e.resource_id = a.id);

DELETE FROM persons p
USING (VALUES
    ('P01', 'Person 1', 180000.00),
    ('P02', 'Person 2', 140000.00)
) AS s (id, name, monthly_income)
WHERE p.id = s.id
  AND p.name = s.name
  AND p.monthly_income = s.monthly_income
  AND p.currency = 'INR'
  AND p.active = TRUE
  AND p.owner_user_id IS NULL
  AND p.updated_at = p.created_at
  AND p.relationship = 'MEMBER'
  AND p.income_type = 'FIXED_SALARY'
  AND p.income_frequency = 'MONTHLY'
  AND p.household_contribution_pct = 100.00
  AND p.employment_status = 'EMPLOYED'
  AND p.is_primary = FALSE
  AND p.notes IS NULL
  AND p.archived_at IS NULL
  AND NOT EXISTS (SELECT 1 FROM accounts a WHERE a.person_id = p.id)
  AND NOT EXISTS (SELECT 1 FROM transactions t WHERE t.person_id = p.id)
  AND NOT EXISTS (SELECT 1 FROM investments i WHERE i.person_id = p.id)
  AND NOT EXISTS (SELECT 1 FROM mailbox_connections m WHERE m.person_id = p.id)
  AND NOT EXISTS (SELECT 1 FROM gmail_sync_jobs j WHERE j.person_id = p.id)
  AND NOT EXISTS (SELECT 1 FROM statement_imports si WHERE si.target_person_id = p.id)
  AND NOT EXISTS (SELECT 1 FROM bank_pdf_password_configs k WHERE k.person_id = p.id)
  AND NOT EXISTS (SELECT 1 FROM credit_cards c
                  WHERE c.holder_name = p.id OR LOWER(TRIM(c.holder_name)) = LOWER(p.name))
  AND NOT EXISTS (SELECT 1 FROM security_audit_events e WHERE e.resource_id = p.id);

DELETE FROM goals g
WHERE g.id = 'G01'
  AND g.name = 'Home Down Payment'
  AND g.target_amount = 3000000.00
  AND g.current_amount = 450000.00
  AND g.monthly_contribution = 60000.00
  AND g.target_date IS NULL
  AND g.status = 'ACTIVE'
  AND g.owner_user_id IS NULL
  AND NOT EXISTS (SELECT 1 FROM security_audit_events e WHERE e.resource_id = g.id);

DO $$
DECLARE
    kept RECORD;
BEGIN
    FOR kept IN
        SELECT 'accounts' AS source, id FROM accounts WHERE id IN ('A01', 'A02', 'A03')
        UNION ALL
        SELECT 'persons', id FROM persons WHERE id IN ('P01', 'P02')
        UNION ALL
        SELECT 'goals', id FROM goals WHERE id = 'G01'
    LOOP
        RAISE NOTICE 'V27 kept seed row %.% (in use, edited or assigned to a user)', kept.source, kept.id;
    END LOOP;
END $$;
