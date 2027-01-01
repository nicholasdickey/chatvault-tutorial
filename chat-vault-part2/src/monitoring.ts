// Load only on an unexpected failure. No SDK or request context on the success path.
type Failure = "mcp.handler" | "mcp.bootstrap" | "mcp.request";
let client: Promise<typeof import("@sentry/node")> | undefined;
const last = new Map<Failure, number>();

export async function reportBackendFailure(operation: Failure) {
  const dsn = process.env.SENTRY_DSN;
  if (!dsn || process.env.NODE_ENV !== "production") return;
  try {
    const now = Date.now();
    if (now - (last.get(operation) ?? 0) < 30000) return;
    last.set(operation, now);
    client ??= import("@sentry/node").then((sdk) => {
      sdk.init({
        dsn, release: process.env.VERCEL_GIT_COMMIT_SHA,
        environment: process.env.VERCEL_ENV ?? "production",
        defaultIntegrations: false, skipOpenTelemetrySetup: true,
        sendDefaultPii: false, maxBreadcrumbs: 0,
        beforeSend(event) {
          delete event.request;
          delete event.user;
          delete event.breadcrumbs;
          delete event.extra;
          delete event.contexts;
          return event;
        },
      });
      return sdk;
    });
    const sdk = await client;
    sdk.captureException(new Error(operation), {
      tags: { surface: "backend", operation },
      fingerprint: ["backend", operation],
    });
    await sdk.flush(500);
  } catch { /* Preserve the original MCP response. */ }
}
