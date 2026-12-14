import { createPublicKey, verify } from "node:crypto";
import type { Sql } from "postgres";
import { z } from "zod";
import {
  binding,
  boundary,
  header,
  claims,
  operation,
  hash,
  id,
  receipt,
} from "./protocol.js";
import { purgeChatVaultData } from "./purge.js";
const config = z
  .object({ binding, issuer: id, keys: z.record(z.string()), backupPolicy: id })
  .strict();
type Config = z.infer<typeof config>;
const decode = (input: string) =>
  JSON.parse(Buffer.from(input, "base64url").toString("utf8"));
const error = (status: number, errorCode: string) => ({
  status,
  body: { errorCode },
});
function authenticate(
  c: Config,
  token: string,
  method: string,
  path: string,
  body: string,
) {
  const [h, p, s, ...extra] = token.split(".");
  if (!h || !p || !s || extra.length || token.length > 4096) return;
  const { kid } = header.parse(decode(h));
  if (!Object.hasOwn(c.keys, kid)) return;
  const key = createPublicKey(c.keys[kid]);
  if (
    key.asymmetricKeyType !== "ed25519" ||
    !verify(null, Buffer.from(h + "." + p), key, Buffer.from(s, "base64url"))
  )
    return;
  const a = claims.parse(decode(p)),
    now = Math.floor(Date.now() / 1000);
  if (
    a.method !== method ||
    a.path !== path ||
    a.bodyHash !== hash(body) ||
    a.iss !== c.issuer ||
    a.aud !== c.binding.audience ||
    a.bindingHash !== boundary(c.binding) ||
    a.iat > now + 5 ||
    a.exp <= now ||
    a.exp <= a.iat ||
    a.exp - a.iat > 60
  )
    return;
  return a;
}
export async function handleLifecycle(
  sql: Sql,
  options: unknown,
  cleanup: (ids: string[]) => Promise<void>,
  method: string,
  path: string,
  token: string,
  body: string,
) {
  const c = config.parse(options),
    b = c.binding;
  let auth;
  try {
    auth = authenticate(c, token, method, path, body);
  } catch {
    return error(401, "UNAUTHORIZED");
  }
  if (!auth) return error(401, "UNAUTHORIZED");
  const { requestId, operationHash, bindingHash, jti } = auth;
  await sql`delete from lifecycle_nonces where expires_at < now()-interval '2 minutes'`;
  const [rate] =
    await sql`select count(*) n from lifecycle_nonces where expires_at>now()-interval '1 minute'`;
  if (Number(rate.n) >= 300) return error(429, "RETRY_LATER");
  const consumed =
    await sql`insert into lifecycle_nonces(jti,expires_at) values(${jti},to_timestamp(${auth.exp})) on conflict do nothing returning jti`;
  if (!consumed.length) return error(401, "UNAUTHORIZED");
  const base = {
    protocolVersion: "1",
    bindingHash,
    policyRevision: b.policyRevision,
  };
  if (method === "GET" && path === "/capabilities")
    return {
      status: 200,
      body: {
        ...base,
        service: b.audience,
        operations: ["customer-data-deletion"],
      },
    };
  const correlation = { ...base, requestId, operationHash };
  const retained = [
    {
      category: "suppression-ledger",
      purpose: "prevent-restoration",
      policy: b.policyRevision,
    },
    {
      category: "job-receipt",
      purpose: "idempotency",
      policy: b.policyRevision,
    },
    {
      category: "backup",
      purpose: "disaster-recovery",
      policy: c.backupPolicy,
    },
    {
      category: "transient-metadata",
      purpose: "queue-deduplication",
      policy: b.policyRevision,
    },
  ];
  const reply = (job: Record<string, any>) => {
    const done = job.verified_at
      ? new Date(job.verified_at).toISOString()
      : undefined;
    return {
      status: 200,
      body: receipt.parse({
        ...correlation,
        jobId: job.job_id,
        createdAt: new Date(job.created_at).toISOString(),
        updatedAt: done || new Date(job.created_at).toISOString(),
        state: done ? "completed" : "running",
        retryable: !done,
        ...(done
          ? {
              verifiedAt: done,
              deleted: [
                "chats",
                "embeddings",
                "topics",
                "save-payloads",
                "aliases",
                "export-tokens",
              ],
              retained,
            }
          : {}),
      }),
    };
  };
  if (method === "GET" && path.startsWith("/deletions/")) {
    const result = z.string().uuid().safeParse(path.slice(11));
    if (!result.success) return error(400, "INVALID_REQUEST");
    const [job] =
      await sql`select * from lifecycle_deletions where job_id=${result.data} and request_id=${requestId} and operation_hash=${operationHash} and binding_hash=${bindingHash}`;
    return job ? reply(job) : error(404, "SCOPE_NOT_SUPPORTED");
  }
  if (
    method !== "POST" ||
    !["/deletion-preflights", "/deletions"].includes(path) ||
    operationHash !== hash(body)
  )
    return error(400, "INVALID_REQUEST");
  let op;
  try {
    op = operation.parse(JSON.parse(body));
  } catch {
    return error(400, "INVALID_REQUEST");
  }
  const { target, authorizationEvidence, idempotencyKey } = op;
  if (
    op.requestId !== requestId ||
    authorizationEvidence.reference !== requestId ||
    op.bindingRevision !== b.bindingRevision ||
    target.tenantId !== b.tenantId ||
    target.deploymentId !== b.deploymentId ||
    target.dataScopeId !== b.dataScopeId
  )
    return error(403, "SCOPE_NOT_SUPPORTED");
  const owner = target.subject.id;
  const evidenceTime =
    authorizationEvidence.origin === "clerk-webhook"
      ? authorizationEvidence.receivedAt
      : authorizationEvidence.confirmedAt;
  if (Date.parse(evidenceTime) > Date.now() + 60000)
    return error(400, "INVALID_REQUEST");
  const [guards] =
    await sql`select count(*) n from pg_trigger where tgenabled in ('O','A') and (tgrelid,tgname) in (('chats'::regclass,'chats_deletion_guard'),('topics'::regclass,'topics_deletion_guard'),('chat_save_jobs'::regclass,'save_jobs_deletion_guard'),('user_id_merges'::regclass,'user_merges_deletion_guard'))`;
  if (Number(guards.n) !== 4) return error(503, "DEPENDENCY_UNAVAILABLE");
  const [foreign] =
    await sql`select 1 from user_id_merges where from_user_id=${owner} and to_user_id<>${owner} limit 1`;
  if (foreign) return error(409, "OWNERSHIP_ACTION_REQUIRED");
  if (path === "/deletion-preflights")
    return { status: 200, body: { ...correlation, ready: true, retained } };
  // Store no raw customer payload. Repeating start resumes either side of the
  // database/Redis boundary, even after a crash or a lost response.
  await sql`insert into lifecycle_deletions(request_id,idempotency_key,operation_hash,binding_hash) values(${requestId},${idempotencyKey},${operationHash},${bindingHash}) on conflict do nothing`;
  const [job] =
    await sql`select * from lifecycle_deletions where request_id=${requestId} and idempotency_key=${idempotencyKey} and operation_hash=${operationHash} and binding_hash=${bindingHash}`;
  if (!job) return error(409, "IDEMPOTENCY_CONFLICT");
  if (job.verified_at) return reply(job);
  const { ids } = await purgeChatVaultData(sql, job.job_id, owner);
  await cleanup(ids);
  const [completed] =
    await sql`update lifecycle_deletions set verified_at=coalesce(verified_at,now()) where job_id=${job.job_id} returning *`;
  return reply(completed);
}
