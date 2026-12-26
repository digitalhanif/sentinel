\set ON_ERROR_STOP on
BEGIN;
SET LOCAL statement_timeout='5s';
SET LOCAL lock_timeout='1s';
SET LOCAL ROLE sentinel_portal_login_cleanup;
SELECT sentinel.prune_portal_logins(250) AS handoffs,
       sentinel.prune_portal_sessions(250) AS sessions;
COMMIT;
