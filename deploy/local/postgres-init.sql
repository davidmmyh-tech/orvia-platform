-- Runs once, when the local Postgres volume is first created (compose.yml).
-- The API's tests use their own database, so they never touch development data.
CREATE DATABASE orvia_test OWNER orvia;
