INSERT INTO persons (id, name, monthly_income, currency, active) VALUES
('P01','Person 1',180000,'INR',TRUE),
('P02','Person 2',140000,'INR',TRUE);
INSERT INTO accounts (id, name, institution, account_type, person_id, active) VALUES
('A01','HDFC Salary Account','HDFC','BANK','P01',TRUE),
('A02','ICICI Savings Account','ICICI','BANK','P02',TRUE),
('A03','HDFC Credit Card','HDFC','CREDIT_CARD','P01',TRUE);
INSERT INTO categories (id, name, group_type) VALUES
('N01','Groceries','NEEDS'),('N02','Utilities','NEEDS'),('N03','Healthcare','NEEDS'),
('N04','Home Support','NEEDS'),('W01','Dining','WANTS'),('W02','Shopping','WANTS'),
('W03','Transport','WANTS'),('I01','Mutual Fund','INVESTMENTS'),('I02','SIP','INVESTMENTS'),
('I03','Gold','INVESTMENTS'),('S01','Home Down Payment Fund','GOAL_SAVINGS'),
('INC01','Salary','INCOME'),('TRF01','Transfer','TRANSFER');
INSERT INTO goals (id, name, target_amount, current_amount, monthly_contribution, status) VALUES
('G01','Home Down Payment',3000000,450000,60000,'ACTIVE');
INSERT INTO merchant_rules (id, pattern, merchant_name, category_id, match_type) VALUES
('R01','ZOMATO','ZOMATO','W01','CONTAINS'),
('R02','SWIGGY','SWIGGY','W01','CONTAINS'),
('R03','NIPPON','NIPPON INDIA MUTUAL FUND','I02','CONTAINS'),
('R04','TANISHQ','TANISHQ','I03','CONTAINS');
