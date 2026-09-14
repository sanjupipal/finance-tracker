-- Normalize tx_date TEXT to 'YYYY-MM-DD HH:MM:SS' (space separator).
-- ImportService historically wrote LocalDateTime.toString() ISO format with 'T';
-- Flyway CURRENT_TIMESTAMP rows use a space. JPA date queries need one format.
UPDATE transactions
SET tx_date = REPLACE(tx_date, 'T', ' ')
WHERE tx_date LIKE '%T%';
