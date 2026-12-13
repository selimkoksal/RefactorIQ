-- Run as the cluster superuser against database "refactoriq". Idempotent.
-- refactoriq_migrator owns the schema (DDL through EF Core migrations only).
-- refactoriq_app may read and write rows, but cannot create, alter or drop anything.
ALTER SCHEMA public OWNER TO refactoriq_migrator;
REVOKE ALL ON SCHEMA public FROM PUBLIC;
GRANT USAGE ON SCHEMA public TO refactoriq_app;

GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO refactoriq_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO refactoriq_app;

-- Tables and sequences created by future migrations get the same grants automatically.
ALTER DEFAULT PRIVILEGES FOR ROLE refactoriq_migrator IN SCHEMA public
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO refactoriq_app;
ALTER DEFAULT PRIVILEGES FOR ROLE refactoriq_migrator IN SCHEMA public
    GRANT USAGE, SELECT ON SEQUENCES TO refactoriq_app;
