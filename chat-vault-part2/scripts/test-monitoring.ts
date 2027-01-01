import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:http";
import { gunzipSync } from "node:zlib";
import { test } from "node:test";
import { reportBackendFailure } from "../src/monitoring.js";

test("only configured backends emit bounded, payload-free failure events", async () => {
  const events: string[] = [];
  const server = createServer(async (req, res) => {
    const buffers = [];
    for await (const chunk of req) buffers.push(chunk);
    const bytes = Buffer.concat(buffers);
    const body = (req.headers["content-encoding"] === "gzip" ? gunzipSync(bytes) : bytes).toString();
    if (body.includes('"type":"event"')) events.push(body);
    res.end("{}");
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  try {
    const address = server.address();
    assert(address && typeof address !== "string");
    process.env.NODE_ENV = "production";
    delete process.env.SENTRY_DSN;
    await reportBackendFailure("mcp.bootstrap");
    process.env.SENTRY_DSN = `http://test@127.0.0.1:${address.port}/1`;
    await reportBackendFailure("mcp.handler");
    await reportBackendFailure("mcp.handler");
    assert.equal(events.length, 1);
    assert.match(events[0], /"surface":"backend"/);
    assert.match(events[0], /"operation":"mcp.handler"/);
    assert.doesNotMatch(events[0], /"request":|"user":|"breadcrumbs":|mcp.bootstrap/);
  } finally {
    server.close();
    server.closeAllConnections();
  }
});
