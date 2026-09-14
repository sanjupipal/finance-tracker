-- Normalize bare DATE values ('YYYY-MM-DD') to full datetime text so the
-- SQLite JDBC driver can parse them for JPA LocalDate/LocalDateTime reads.
-- Legacy rows were written by the pre-JPA JdbcTemplate paths.
UPDATE investments
SET investment_date = investment_date || ' 00:00:00'
WHERE investment_date IS NOT NULL AND LENGTH(investment_date) = 10;

UPDATE goals
SET target_date = target_date || ' 00:00:00'
WHERE target_date IS NOT NULL AND LENGTH(target_date) = 10;
