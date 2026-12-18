-- Test-only copy of the V2 sample household, which V27 removes from real databases.
INSERT INTO persons (id, name, monthly_income, currency, active) VALUES
('P01', 'Person 1', 180000, 'INR', TRUE),
('P02', 'Person 2', 140000, 'INR', TRUE);
INSERT INTO accounts (id, name, institution, account_type, person_id, active) VALUES
('A01', 'HDFC Salary Account', 'HDFC', 'BANK', 'P01', TRUE),
('A02', 'ICICI Savings Account', 'ICICI', 'BANK', 'P02', TRUE),
('A03', 'HDFC Credit Card', 'HDFC', 'CREDIT_CARD', 'P01', TRUE);
INSERT INTO goals (id, name, target_amount, current_amount, monthly_contribution, status) VALUES
('G01', 'Home Down Payment', 3000000, 450000, 60000, 'ACTIVE');
