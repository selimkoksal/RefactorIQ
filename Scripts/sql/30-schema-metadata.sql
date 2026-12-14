-- Read-only description of the application schema, taken from the PostgreSQL catalogs.
-- Used by Scripts\DocTools\srs\Export-DatabaseSchema.ps1 for the requirements specification. Changes nothing.
\pset pager off
\pset border 2
\echo == SERVER AND DATABASE
SELECT current_database() AS database, current_setting('port') AS port,
       split_part(version(), ' on ', 1) AS server_version, current_user AS connected_as;

\echo == TABLES (schema public)
SELECT c.relname AS table_name, pg_get_userbyid(c.relowner) AS owner,
       (SELECT count(*) FROM information_schema.columns i WHERE i.table_schema = 'public' AND i.table_name = c.relname) AS columns
FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public' AND c.relkind = 'r' ORDER BY c.relname;

\echo == COLUMNS
SELECT table_name, ordinal_position AS no, column_name,
       CASE WHEN character_maximum_length IS NOT NULL THEN data_type || '(' || character_maximum_length || ')' ELSE data_type END AS data_type,
       is_nullable AS nullable, COALESCE(is_identity, 'NO') AS identity, COALESCE(column_default, '') AS default_value
FROM information_schema.columns WHERE table_schema = 'public' ORDER BY table_name, ordinal_position;

\echo == CONSTRAINTS (p = primary key, f = foreign key, u = unique, c = check; NOT NULL is listed with the columns)
SELECT rel.relname AS table_name, con.conname AS constraint_name, con.contype AS type, pg_get_constraintdef(con.oid) AS definition
FROM pg_constraint con JOIN pg_class rel ON rel.oid = con.conrelid JOIN pg_namespace n ON n.oid = rel.relnamespace
WHERE n.nspname = 'public' AND con.contype <> 'n' ORDER BY rel.relname, con.contype, con.conname;

\echo == INDEXES
SELECT tablename AS table_name, indexname AS index_name, indexdef AS definition
FROM pg_indexes WHERE schemaname = 'public' ORDER BY tablename, indexname;

\echo == TABLE PRIVILEGES OF THE RUNTIME ROLE
SELECT table_name, string_agg(privilege_type, ', ' ORDER BY privilege_type) AS privileges
FROM information_schema.role_table_grants WHERE grantee = 'refactoriq_app' AND table_schema = 'public'
GROUP BY table_name ORDER BY table_name;

\echo == APPLIED MIGRATIONS
SELECT "MigrationId", "ProductVersion" FROM "__EFMigrationsHistory" ORDER BY "MigrationId";
