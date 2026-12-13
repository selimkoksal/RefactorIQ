-- Run as the cluster superuser against database "postgres". Idempotent.
-- Passwords are read from environment variables so they never appear in a file or on a command line.
\getenv app_pw RIQ_APP_PW
\getenv migrator_pw RIQ_MIGRATOR_PW
\getenv test_pw RIQ_TEST_PW

SELECT 'CREATE ROLE refactoriq_migrator LOGIN' WHERE NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'refactoriq_migrator') \gexec
SELECT 'CREATE ROLE refactoriq_app LOGIN'      WHERE NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'refactoriq_app') \gexec
SELECT 'CREATE ROLE refactoriq_test LOGIN'     WHERE NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'refactoriq_test') \gexec

-- None of the application roles may be a superuser, create databases or create roles.
ALTER ROLE refactoriq_migrator NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION PASSWORD :'migrator_pw';
ALTER ROLE refactoriq_app      NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION PASSWORD :'app_pw';
ALTER ROLE refactoriq_test     NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION PASSWORD :'test_pw';

SELECT 'CREATE DATABASE refactoriq OWNER refactoriq_migrator ENCODING ''UTF8'' TEMPLATE template0'
WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = 'refactoriq') \gexec
SELECT 'CREATE DATABASE refactoriq_test OWNER refactoriq_test ENCODING ''UTF8'' TEMPLATE template0'
WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = 'refactoriq_test') \gexec

-- By default every role may connect to every database. Close that door, then open it per role:
-- the test role cannot reach the real database, and the application roles cannot reach the test database.
REVOKE ALL ON DATABASE refactoriq FROM PUBLIC;
REVOKE ALL ON DATABASE refactoriq_test FROM PUBLIC;
GRANT CONNECT ON DATABASE refactoriq TO refactoriq_migrator, refactoriq_app;
GRANT CONNECT ON DATABASE refactoriq_test TO refactoriq_test;
