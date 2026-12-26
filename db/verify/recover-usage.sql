\set ON_ERROR_STOP on
BEGIN;
SET LOCAL statement_timeout='10s';
SET LOCAL lock_timeout='2s';
SET LOCAL ROLE sentinel_usage_reconciler;
SELECT * FROM sentinel.recover_usage(:'tenant'::uuid,:'app'::uuid,25);
COMMIT;
