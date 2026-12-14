import { describe, it, expect, afterAll } from "@jest/globals";
import { generateKeyPairSync, randomUUID, sign } from "node:crypto";
import { client, closeDatabaseConnection } from "../src/db/index.js";
import { handleLifecycle } from "../src/lifecycle/service.js";
import { hash, boundary, receipt } from "../src/lifecycle/protocol.js";
const enabled = process.env.DELETION_BACKEND_TESTS === "1";
if (
  enabled &&
  !/^postgres(ql)?:\/\/([^/]*@)?(127\.0\.0\.1|localhost)(:\d+)?\/deletion_\w+$/.test(
    process.env.DATABASE_URL || "",
  )
)
  throw Error("Isolated test DB required");
(enabled ? describe : describe.skip)("signed lifecycle", () => {
  afterAll(closeDatabaseConnection);
  const { publicKey, privateKey } = generateKeyPairSync("ed25519");
  const binding = {
    tenantId: "tenant",
    deploymentId: "prod",
    dataScopeId: "scope",
    bindingRevision: "rev",
    audience: "service",
    policyRevision: "r1",
  };
  const cfg = {
    binding,
    issuer: "test",
    keys: { current: publicKey.export({ format: "pem", type: "spki" }) },
    backupPolicy: "test-policy",
  };
  const owner = randomUUID(),
    requestId = randomUUID();
  const payload = {
    protocolVersion: "1",
    requestId,
    idempotencyKey: hash(requestId),
    bindingRevision: "rev",
    target: {
      tenantId: "tenant",
      deploymentId: "prod",
      dataScopeId: "scope",
      subject: { namespace: "agentsyx-customer", id: owner },
    },
    authorizationEvidence: {
      origin: "customer-confirmation",
      reference: requestId,
      confirmedAt: new Date().toISOString(),
      assurance: "fresh-reverification",
    },
  };
  const raw = JSON.stringify(payload);
  const encode = (o: unknown) =>
    Buffer.from(JSON.stringify(o)).toString("base64url");
  function request(
    path: string,
    body = raw,
    overrides = {},
    cleanup = async (_ids: string[]) => {},
  ) {
    const method = body ? "POST" : "GET";
    const iat = Math.floor(Date.now() / 1000);
    const unsigned =
      encode({ alg: "EdDSA", typ: "JWT", kid: "current" }) +
      "." +
      encode({
        iss: "test",
        aud: "service",
        iat,
        exp: iat + 45,
        jti: randomUUID(),
        requestId,
        bindingHash: boundary(binding),
        operationHash: hash(body || raw),
        method,
        path,
        bodyHash: hash(body),
        ...overrides,
      });
    const token =
      unsigned +
      "." +
      sign(null, Buffer.from(unsigned), privateKey).toString("base64url");
    return (input = body) =>
      handleLifecycle(client, cfg, cleanup, method, path, token, input);
  }
  it("rejects replay, substitution, stale evidence tokens and another tenant", async () => {
    const get = request("/capabilities", "");
    expect((await get()).status).toBe(200);
    expect((await get()).status).toBe(401);
    for (const change of [
      { exp: 1 },
      { aud: "other" },
      { method: "GET" },
      { path: "/deletion-preflights" },
      { bindingHash: hash("other") },
    ]) {
      expect((await request("/deletions", raw, change)()).status).toBe(401);
    }
    expect((await request("/deletions")(raw + " ")).status).toBe(401);
    expect(
      (await request("/deletions", raw.replace('"tenant"', '"other"'))())
        .status,
    ).toBe(403);
    expect(
      await client`select 1 from lifecycle_deletions where request_id=${requestId}`,
    ).toHaveLength(0);
  });
  it("preflights read-only, resumes after cleanup failure and returns a bound receipt", async () => {
    const alias = randomUUID();
    await client`insert into user_id_merges(from_user_id,to_user_id) values(${alias},${owner})`;
    await client`insert into chats(user_id,title,turns) values(${alias},'synthetic','[]')`;
    expect((await request("/deletion-preflights")()).status).toBe(200);
    expect(
      await client`select 1 from chats where user_id=${alias}`,
    ).toHaveLength(1);
    await expect(
      request("/deletions", raw, {}, async () => {
        throw Error("offline");
      })(),
    ).rejects.toThrow("offline");
    const [job] =
      await client`select * from lifecycle_deletions where request_id=${requestId}`;
    const path = "/deletions/" + job.job_id;
    expect((await request(path, "")()).body).toMatchObject({
      state: "running",
    });
    expect(
      (await request(path, "", { operationHash: hash("another") })()).status,
    ).toBe(404);
    let ids: string[] = [];
    const done = await request("/deletions", raw, {}, async (list) => {
      ids = list;
    })();
    expect(ids.sort()).toEqual([owner, alias].sort());
    expect(receipt.parse(done.body)).toMatchObject({
      state: "completed",
      jobId: job.job_id,
    });
    expect(await request("/deletions")()).toEqual(done);
    expect(await request(path, "")()).toEqual(done);
    expect(
      (await request("/deletions", raw.replace(owner, randomUUID()))()).status,
    ).toBe(409);
  });
});
