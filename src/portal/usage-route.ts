import { customerUsageHandler } from "../core/customer-usage-handler.js";
import type { PostgresUsageConnection } from "../core/postgres-usage.js";

type Authenticate = Parameters<typeof customerUsageHandler>[0];
const escape = (value: unknown) => String(value ?? "").replace(/[&<>"']/g, character =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character] ?? "");
const headers = {
  "Content-Type": "text/html; charset=utf-8",
  "Cache-Control": "private, no-store",
  "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
  "X-Content-Type-Options": "nosniff",
};

function page(content: string, status: number): Response {
  return new Response(`<!DOCTYPE html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>Usage | Sentinel</title>
<style>
:root{color-scheme:light dark;font:1rem system-ui;color:CanvasText;background:Canvas}
main{max-width:52rem;margin:auto;padding:clamp(1rem,5vw,4rem)}
h1{font-size:clamp(2rem,6vw,3.5rem);letter-spacing:-.05em;margin:.3em 0}
section{border:1px solid GrayText;border-radius:1rem;padding:1.25rem;margin-block:1rem}
dl{display:grid;grid-template-columns:repeat(auto-fit,minmax(10rem,1fr));gap:1rem}
dd{margin:.35rem 0 0;font-weight:650;overflow-wrap:anywhere}
</style></head><body><main><header>Sentinel <h1>Subscription and usage</h1></header>${content}</main></body></html>`,
    { status, headers });
}

export function createUsageRoutes(authenticate: Authenticate, pool: PostgresUsageConnection) {
  const api = customerUsageHandler(authenticate, pool);
  return async function route(request: Request): Promise<Response> {
    const path = new URL(request.url).pathname;
    if (path === "/api/customer/usage") return api(request);
    if (path !== "/customer/usage") return new Response(null, { status: 404 });
    if (request.method !== "GET") {
      return new Response(null, { status: 405, headers: { ...headers, Allow: "GET" } });
    }
    const summary = await api(request);
    if (!summary.ok) {
      const message = summary.status === 401 ? "Sign in to see your subscription and usage."
        : summary.status === 404 ? "Usage is unavailable for this account."
        : "Usage is temporarily unavailable. Please try again.";
      return page(`<p>${message}</p>${summary.status === 401 ? '<a href="/auth/login">Sign in</a>' : ""}`, summary.status);
    }
    const data = await summary.json();
    const label = (name: string, value: unknown) => `<div><dt>${name}</dt><dd>${escape(value)}</dd></div>`;
    const usage = data.usage
      ? `<dl>${label("Month (UTC)", data.usage.monthStart)}${label("Limit", data.usage.limit)}
          ${label("Used", data.usage.used)}${label("Reserved", data.usage.reserved)}</dl>`
      : "<p>No quota has been assigned for the current UTC month.</p>";
    return page(`<section><h2>Current plan</h2><dl>${label("Plan", data.plan)}
      ${label("Status", data.status)}${label("Expires", data.expiresAt)}</dl></section>
      <section><h2>Security checks</h2>${usage}</section>
      <form method="post" action="/auth/logout"><button>Sign out</button></form>`, 200);
  };
}
