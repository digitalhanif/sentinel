\set ON_ERROR_STOP on
-- Empty disposable database after 001–018. Fixture administrator must be able to seed forced-RLS tables.
BEGIN;
INSERT INTO sentinel.tenant(id,name) VALUES
 ('00000000-0000-4000-8000-000000000001','A'),('00000000-0000-4000-8000-000000000002','B');
INSERT INTO sentinel.membership(tenant_id,subject_id,role)
 SELECT id,id,'owner' FROM sentinel.tenant WHERE name IN ('A','B');
INSERT INTO sentinel.subject_access(tenant_id,subject_id)
 SELECT tenant_id,subject_id FROM sentinel.membership;
INSERT INTO sentinel.subscription SELECT id,'essential',1,'active',now()-interval '1 day',now()+interval '1 day'
 FROM sentinel.tenant WHERE name IN ('A','B');
INSERT INTO sentinel.portal_identity SELECT 'https://issuer.invalid','fixture',id,id FROM sentinel.tenant WHERE name='A';
SET LOCAL ROLE sentinel_portal_login;
DO $$ BEGIN
 IF NOT sentinel.issue_portal_session('https://issuer.invalid','fixture',repeat('a',64))
 OR sentinel.issue_portal_session('https://issuer.invalid','missing',repeat('b',64))
 THEN RAISE EXCEPTION 'identity mapping'; END IF;
END $$;
RESET ROLE;
SET LOCAL ROLE sentinel_usage_portal;
DO $$
DECLARE a uuid := '00000000-0000-4000-8000-000000000001';
        b uuid := '00000000-0000-4000-8000-000000000002';
BEGIN
 IF NOT EXISTS (SELECT FROM sentinel.portal_usage(repeat('a',64),a,a) WHERE status='active')
 OR EXISTS (SELECT FROM sentinel.portal_usage(repeat('a',64),b,b))
 OR has_function_privilege(current_user,'sentinel.customer_usage(uuid,uuid)','EXECUTE')
 THEN RAISE EXCEPTION 'scope'; END IF;
END $$;
RESET ROLE;
DO $$
DECLARE a uuid := '00000000-0000-4000-8000-000000000001';
BEGIN
 UPDATE sentinel.membership SET role='analyst' WHERE tenant_id=a;
 IF EXISTS (SELECT FROM sentinel.portal_usage(repeat('a',64),a,a))
 OR sentinel.issue_portal_session('https://issuer.invalid','fixture',repeat('c',64))
 THEN RAISE EXCEPTION 'role downgrade'; END IF;
 UPDATE sentinel.membership SET role='owner' WHERE tenant_id=a;
 IF NOT EXISTS (SELECT FROM sentinel.portal_usage(repeat('a',64),a,a))
 THEN RAISE EXCEPTION 'restore fixture access'; END IF;
 UPDATE sentinel.subscription SET expires_at=now() WHERE tenant_id=a;
 IF sentinel.open_usage_month(a) OR NOT EXISTS (SELECT FROM sentinel.portal_usage(repeat('a',64),a,a) WHERE status='expired')
 THEN RAISE EXCEPTION 'expired subscription'; END IF;
 UPDATE sentinel.subscription SET expires_at=now()+interval '1 day',status='suspended' WHERE tenant_id=a;
 IF sentinel.open_usage_month(a) THEN RAISE EXCEPTION 'suspended subscription'; END IF;
 UPDATE sentinel.subscription SET status='active',plan_code='enterprise' WHERE tenant_id=a;
 IF sentinel.open_usage_month(a) THEN RAISE EXCEPTION 'unallocated enterprise'; END IF;
 UPDATE sentinel.subject_access SET suspended=true WHERE tenant_id=a;
 IF EXISTS(SELECT FROM sentinel.authenticate_portal_session(repeat('a',64))) THEN RAISE EXCEPTION 'suspension'; END IF;
 UPDATE sentinel.subject_access SET suspended=false,epoch=2 WHERE tenant_id=a;
 IF EXISTS(SELECT FROM sentinel.authenticate_portal_session(repeat('a',64))) THEN RAISE EXCEPTION 'epoch'; END IF;
 UPDATE sentinel.subject_access SET epoch=1 WHERE tenant_id=a;
 UPDATE sentinel.membership SET revoked_at=now() WHERE tenant_id=a;
 IF EXISTS(SELECT FROM sentinel.authenticate_portal_session(repeat('a',64))) THEN RAISE EXCEPTION 'membership'; END IF;
 UPDATE sentinel.membership SET revoked_at=NULL WHERE tenant_id=a;
 INSERT INTO sentinel.portal_session(token_digest,tenant_id,subject_id,epoch,expires_at)
 VALUES(repeat('b',64),a,a,1,now()-interval '1 minute');
 IF EXISTS(SELECT FROM sentinel.authenticate_portal_session(repeat('b',64))) THEN RAISE EXCEPTION 'expiry'; END IF;
END $$;
INSERT INTO sentinel.portal_login_transaction SELECT repeat(c,43),repeat('n',43),repeat('v',43),repeat('a',64),
 now()+CASE WHEN c='a' THEN interval '-1 minute' ELSE interval '1 minute' END FROM (VALUES ('a'),('b')) f(c);
SET LOCAL ROLE sentinel_portal_login_cleanup;
DO $$ BEGIN
 IF sentinel.prune_portal_sessions(501)<>0 OR sentinel.prune_portal_logins(0)<>0 THEN RAISE EXCEPTION 'bounds'; END IF;
 IF sentinel.prune_portal_sessions(1)<>1 OR sentinel.prune_portal_logins(1)<>1 THEN RAISE EXCEPTION 'expired'; END IF;
 IF sentinel.prune_portal_sessions(500)<>0 OR sentinel.prune_portal_logins(500)<>0 THEN RAISE EXCEPTION 'live'; END IF;
END $$;
RESET ROLE;
SET LOCAL ROLE sentinel_portal_login;
SELECT sentinel.end_portal_session(repeat('a',64));
RESET ROLE;
DO $$ BEGIN
 IF NOT EXISTS(SELECT FROM sentinel.portal_session WHERE token_digest=repeat('a',64) AND revoked_at IS NOT NULL)
 OR EXISTS(SELECT FROM sentinel.authenticate_portal_session(repeat('a',64)))
 OR NOT EXISTS(SELECT FROM sentinel.portal_login_transaction WHERE state=repeat('b',43))
 THEN RAISE EXCEPTION 'logout or retention'; END IF;
END $$;
ROLLBACK;
