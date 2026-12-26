BEGIN;
SET LOCAL ROLE sentinel_portal_login;
DO $$
BEGIN
  INSERT INTO sentinel.portal_login_transaction
  VALUES (repeat('m',43),repeat('n',43),repeat('o',43),repeat('a',64),statement_timestamp()+interval '1 minute');
  BEGIN
    INSERT INTO sentinel.portal_login_transaction
    VALUES (repeat('p',43),repeat('n',43),repeat('o',43),repeat('a',65),statement_timestamp()+interval '1 minute');
    RAISE EXCEPTION 'Invalid binding accepted';
  EXCEPTION WHEN check_violation THEN NULL;
  END;
END $$;
ROLLBACK;
