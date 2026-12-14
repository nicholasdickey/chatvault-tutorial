import type { IncomingMessage, ServerResponse } from "node:http";
import { client } from "../../src/db/index.js";
import { handleLifecycle } from "../../src/lifecycle/service.js";
import { clearPrivateData } from "../../src/lifecycle/cleanup.js";
import { getRedis } from "../../src/utils/redis.js";
export default async function handler(
  req: IncomingMessage & { body?: unknown },
  res: ServerResponse,
) {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Content-Type", "application/json");
  const respond = (status: number, data: unknown) => {
    res.statusCode = status;
    res.end(JSON.stringify(data));
  };
  if (
    process.env.LIFECYCLE_ENABLED !== "1" ||
    process.env.CUSTOMER_DELETION_GUARDS_ENABLED !== "1"
  )
    return respond(404, {});
  try {
    const token = req.headers.authorization?.match(/^Bearer ([\w.-]+)$/)?.[1];
    if (!token) return respond(401, { errorCode: "UNAUTHORIZED" });
    const path = (req.url || "")
      .split("?")[0]
      .replace(/^\/api\/lifecycle\//, "/");
    const raw =
      req.method === "GET" || req.body == null
        ? ""
        : typeof req.body === "string"
          ? req.body
          : JSON.stringify(req.body);
    if (Buffer.byteLength(raw) > 8192)
      return respond(413, { errorCode: "INVALID_REQUEST" });
    const config = JSON.parse(process.env.LIFECYCLE_CONFIG || "");
    const result = await handleLifecycle(
      client,
      config,
      clearPrivateData,
      req.method || "",
      path,
      token,
      raw,
    );
    if (result.status === 200 && path === "/deletion-preflights")
      await getRedis().ping();
    respond(result.status, result.body);
  } catch {
    respond(503, { errorCode: "DEPENDENCY_UNAVAILABLE" });
  }
}
