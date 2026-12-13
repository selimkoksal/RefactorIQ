-- Read-only: what Scripts\ResetDemoData.ps1 would remove, and what it never touches.
SELECT 'demo accounts: ' || count(*) FROM "Users" WHERE "IsDemoAccount"
UNION ALL
SELECT 'analyses of demo accounts: ' || count(*)
FROM "Analyses" AS analysis JOIN "Users" AS owner ON owner."Id" = analysis."UserId" WHERE owner."IsDemoAccount"
UNION ALL
SELECT 'audit entries of demo accounts: ' || count(*)
FROM "AuditLogs" AS entry JOIN "Users" AS actor ON actor."Id" = entry."UserId" WHERE actor."IsDemoAccount"
UNION ALL
SELECT 'analyses of other users (never touched): ' || count(*)
FROM "Analyses" AS analysis JOIN "Users" AS owner ON owner."Id" = analysis."UserId" WHERE NOT owner."IsDemoAccount";
