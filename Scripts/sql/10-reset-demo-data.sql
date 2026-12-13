-- Removes the data of the DEMO ACCOUNTS only ("Users"."IsDemoAccount" = true). Run by Scripts\ResetDemoData.ps1
-- as refactoriq_app. Ordinary users, their analyses and the accounts themselves are never touched.
-- psql variable: include_audit (0 or 1).
BEGIN;

-- Second safety net (the script checks the name too): never run against another database.
DO $$
BEGIN
    IF current_database() <> 'refactoriq' THEN
        RAISE EXCEPTION 'Refusing to reset demo data in database "%".', current_database();
    END IF;
END $$;

-- Code smells and refactoring suggestions follow by ON DELETE CASCADE.
DELETE FROM "Analyses" AS analysis
USING "Users" AS owner
WHERE analysis."UserId" = owner."Id" AND owner."IsDemoAccount";

\if :include_audit
DELETE FROM "AuditLogs" AS entry
USING "Users" AS actor
WHERE entry."UserId" = actor."Id" AND actor."IsDemoAccount";
\endif

COMMIT;
