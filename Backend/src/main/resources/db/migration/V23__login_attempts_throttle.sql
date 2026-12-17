-- Shared login throttle state. Replaces the per-instance in-memory map so that
-- failure counts hold across application instances and restarts.
CREATE TABLE login_attempts (
    throttle_key VARCHAR(255) PRIMARY KEY,
    failure_count INTEGER NOT NULL,
    window_start TIMESTAMP WITH TIME ZONE NOT NULL
);

CREATE INDEX idx_login_attempts_window ON login_attempts (window_start);
