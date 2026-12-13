-- Run as the cluster superuser against database "refactoriq_test". Idempotent.
-- The test role owns its own database completely (tests migrate and reset it), and nothing else.
ALTER SCHEMA public OWNER TO refactoriq_test;
REVOKE ALL ON SCHEMA public FROM PUBLIC;
