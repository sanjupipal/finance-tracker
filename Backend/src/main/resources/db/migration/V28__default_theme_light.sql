-- V28: new preference rows default to the light theme. Saved theme values are not rewritten.
ALTER TABLE user_preferences ALTER COLUMN theme SET DEFAULT 'light';
