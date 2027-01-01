import { reportBackendFailure } from "../src/monitoring.js";
import type { IncomingMessage, ServerResponse } from "node:http";

/**
 * Vercel Serverless Function: /api/mcp
 * - Also supports /mcp via vercel.json rewrite
 */
export default async function handler(req: IncomingMessage, res: ServerResponse) {
  const apiStartedAt = Date.now();
  // CORS for external callers (ChatGPT, Findexar, etc.)
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader(
    "Access-Control-Allow-Headers",
    "content-type, mcp-session-id, authorization, x-a6-canonical-user-id, x-a6-user-uuid"
  );

  if (req.method === "OPTIONS") {
    res.writeHead(204);
    res.end();
    return;
  }

  if (req.method !== "POST") {
    res.writeHead(404, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ error: "Not found" }));
    return;
  }

  const moduleImportStartedAt = Date.now();
  const mod = await import("../src/server.js").catch(async (error) => {
    await reportBackendFailure("mcp.bootstrap");
    throw error;
  });
  const moduleImportMs = Date.now() - moduleImportStartedAt;
  await mod.handleMcpRequest(req, res).catch(async (error) => {
    await reportBackendFailure("mcp.request");
    throw error;
  });
  console.log(JSON.stringify({
    level: "info",
    event: "chatvault.performance.api_request",
    totalMs: Date.now() - apiStartedAt,
    phasesMs: { moduleImport: moduleImportMs },
  }));
}
