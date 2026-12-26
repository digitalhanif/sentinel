import pg from "pg";
import { createAutheliaClient } from "./authelia-client.js";
import { startPortal } from "./server.js";

interface DatabaseIdentity { user: string; password: string }
export interface PortalConfig {
  socket: string;
  database: { host: string; port: number; name: string; ca: string;
    login: DatabaseIdentity; session: DatabaseIdentity; usage: DatabaseIdentity };
  oidc: Parameters<typeof createAutheliaClient>[0];
}

export async function launchPortal(config: PortalConfig) {
  const db = config.database;
  const identities = [db.login, db.session, db.usage];
  if (!config.socket.startsWith("/") || Buffer.byteLength(config.socket) > 107 ||
      config.socket.includes("\0") || !Number.isInteger(db.port) || db.port < 1 || db.port > 65535 ||
      !db.ca.trim() || !db.host || db.host.startsWith("/") || !db.name || new Set(identities.map(x => x.user)).size !== 3 ||
      identities.some(x => !x.user || !x.password)) {
    throw new Error("Distinct private PostgreSQL identities and a trusted CA are required");
  }
  const client = await createAutheliaClient(config.oidc);
  const pools = identities.map(identity => new pg.Pool({
    host: db.host, port: db.port, database: db.name, user: identity.user, password: identity.password,
    ssl: { ca: db.ca, rejectUnauthorized: true },
    max: 4, connectionTimeoutMillis: 5000, statement_timeout: 5000, query_timeout: 6500,
  }));
  const roles = ["sentinel_portal_login", "sentinel_portal_session_reader", "sentinel_usage_portal"];
  const isolated = [...roles, "sentinel_usage_owner", "sentinel_usage_runtime",
    "sentinel_usage_provisioner", "sentinel_usage_reconciler", "sentinel_usage_receipt_writer",
    "sentinel_portal_login_cleanup"];
  const required = ["sentinel.end_portal_session(text)", "sentinel.authenticate_portal_session(text)",
    "sentinel.portal_usage(text,uuid,uuid)"];
  let server: ReturnType<typeof startPortal> | undefined;
  const closePools = () => Promise.allSettled(pools.map(pool => pool.end()));
  for (const pool of pools) {
    pool.on("error", () => process.stderr.write("Sentinel portal PostgreSQL pool error\n"));
  }
  try {
    for (const [index, pool] of pools.entries()) {
      const check = await pool.query(
        "SELECT rolname, rolsuper, rolbypassrls, rolcreaterole, rolcreatedb, rolreplication, has_function_privilege(current_user,$3::text,'EXECUTE') AS ready, rolinherit, pg_has_role(current_user,$1,'USAGE') AS allowed, (SELECT count(*)::int FROM unnest($2::text[]) AS r(name) WHERE pg_has_role(current_user,r.name,'MEMBER')) AS membership_count FROM pg_roles WHERE rolname=current_user",
        [roles[index], isolated, required[index]],
      );
      const row = check.rows[0];
      if (row?.rolname !== identities[index].user || row.rolsuper || row.rolbypassrls ||
          row.rolcreaterole || row.rolcreatedb || row.rolreplication || !row.ready || !row.rolinherit || !row.allowed || row.membership_count !== 1) {
        throw new Error("Unexpected portal database identity privileges");
      }
    }
    server = startPortal(config.socket, pools[1], pools[2], {
      pool: pools[0], client, issuer: client.issuer,
      callback: config.oidc.callback,
    });
    await new Promise<void>((resolve, reject) => {
      server!.once("error", reject);
      server!.once("listening", () => {
        server!.removeListener("error", reject);
        resolve();
      });
    });
    server.once("close", () => { void closePools(); });
    return server;
  } catch (error) {
    if (server?.listening) server.close();
    await closePools();
    throw error;
  }
}
