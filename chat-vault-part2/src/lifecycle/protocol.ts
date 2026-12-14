// Lifecycle v1 wire schema. Keep identical in the dispatcher and data owner.
import { z } from "zod";
import { createHash } from "node:crypto";
export const hash = (value: string) =>
  createHash("sha256").update(value).digest("hex");
export const id = z.string().regex(/^[A-Za-z0-9._:@/-]{1,200}$/);
const uuid = z.string().uuid();
const digest = z.string().regex(/^[0-9a-f]{64}$/);
const time = z.string().datetime();
export const binding = z
  .object({
    tenantId: id,
    deploymentId: id,
    dataScopeId: id,
    bindingRevision: id,
    audience: id,
    policyRevision: id,
  })
  .strict();
export type Binding = z.infer<typeof binding>;
export const boundary = (b: Binding) => hash(JSON.stringify(binding.parse(b)));
export const operation = z
  .object({
    protocolVersion: z.literal("1"),
    requestId: uuid,
    idempotencyKey: digest,
    bindingRevision: id,
    target: z
      .object({
        tenantId: id,
        deploymentId: id,
        dataScopeId: id,
        subject: z
          .object({ namespace: z.literal("agentsyx-customer"), id: uuid })
          .strict(),
      })
      .strict(),
    authorizationEvidence: z.discriminatedUnion("origin", [
      z
        .object({
          origin: z.literal("customer-confirmation"),
          reference: uuid,
          confirmedAt: time,
          assurance: z.literal("fresh-reverification"),
        })
        .strict(),
      z
        .object({
          origin: z.literal("clerk-webhook"),
          reference: uuid,
          receivedAt: time,
          assurance: z.literal("verified-webhook"),
        })
        .strict(),
    ]),
  })
  .strict();
export const header = z
  .object({ alg: z.literal("EdDSA"), typ: z.literal("JWT"), kid: id })
  .strict();
export const claims = z
  .object({
    iss: id,
    aud: id,
    iat: z.number().int(),
    exp: z.number().int(),
    jti: uuid,
    requestId: uuid,
    bindingHash: digest,
    operationHash: digest,
    method: z.enum(["GET", "POST"]),
    path: id,
    bodyHash: digest,
  })
  .strict();
const base = {
  protocolVersion: z.literal("1"),
  bindingHash: digest,
  policyRevision: id,
};
export const capabilities = z
  .object({
    ...base,
    service: id,
    operations: z.tuple([z.literal("customer-data-deletion")]),
  })
  .strict();
const retained = z
  .array(z.object({ category: id, purpose: id, policy: id }).strict())
  .max(32);
const correlation = { ...base, requestId: uuid, operationHash: digest };
export const preflight = z
  .object({ ...correlation, ready: z.literal(true), retained })
  .strict();
export const receipt = z
  .object({
    ...correlation,
    jobId: uuid,
    createdAt: time,
    updatedAt: time,
    retryAfterSeconds: z.number().int().min(1).max(3600).optional(),
    state: z.enum(["accepted", "running", "blocked", "completed", "failed"]),
    retryable: z.boolean(),
    errorCode: id.optional(),
    verifiedAt: time.optional(),
    deleted: z.array(id).min(1).max(32).optional(),
    retained: retained.optional(),
  })
  .strict()
  .refine(
    (r) =>
      r.state !== "completed" ||
      !!(
        r.verifiedAt &&
        r.deleted &&
        r.retained &&
        !r.retryable &&
        !r.errorCode
      ),
  );
