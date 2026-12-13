-- Empties the TEST database before the end-to-end tests. Run by Scripts\Test.ps1 as refactoriq_test,
-- a role that cannot even connect to the main database.
DO $$
BEGIN
    IF current_database() NOT LIKE '%\_test' THEN
        RAISE EXCEPTION 'Refusing to reset database "%": its name does not end with _test.', current_database();
    END IF;
END $$;

SET client_min_messages = warning; -- no list of dropped tables on the console
DROP SCHEMA IF EXISTS public CASCADE;
CREATE SCHEMA public;
