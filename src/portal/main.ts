import { readFile } from "node:fs/promises";
import { launchPortal, type PortalConfig } from "./bootstrap.js";

try {
  const path = process.env.SENTINEL_PORTAL_CONFIG;
  if (!path) throw new Error("Configuration path required");
  const raw = JSON.parse(await readFile(path, "utf8")) as Omit<PortalConfig,"oidc"> & {
    oidc: Omit<PortalConfig["oidc"],"issuer"|"callback"> & { issuer: string; callback: string };
  };
  const server = await launchPortal({
    ...raw, oidc: { ...raw.oidc, issuer: new URL(raw.oidc.issuer), callback: new URL(raw.oidc.callback) },
  });
  let closing = false;
  function shutdown() {
    if (closing) return;
    closing = true;
    const deadline = setTimeout(() => server.closeAllConnections(), 10_000);
    deadline.unref();
    server.close(() => clearTimeout(deadline));
  }
  process.once("SIGTERM", shutdown);
  process.once("SIGINT", shutdown);
} catch {
  process.stderr.write("Sentinel portal startup failed. Check the protected service configuration.\n");
  process.exitCode = 1;
}
