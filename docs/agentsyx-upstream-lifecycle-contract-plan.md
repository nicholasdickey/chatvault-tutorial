# Agentsyx upstream lifecycle contract and deletion migration plan

Created: December 10, 2026. Status: local v1 implementation under test. Production activation remains on hold.

Related release work: [account deletion #277](https://github.com/nicholasdickey/chatvault-tutorial/issues/277), [Phase 1 tracker #273](https://github.com/nicholasdickey/chatvault-tutorial/issues/273), [release roadmap and tracking](https://github.com/nicholasdickey/chatvault-tutorial/issues/273).

## Decision and immediate rollout status

Agentsyx owns customer consent, identity verification and lifecycle orchestration. An upstream MCP service owns its application data and the implementation of its lifecycle operations. Agentsyx must not inspect Chat Vault tables, resolve Chat Vault aliases or connect to its database to perform deletion.

The initial implementation crossed this boundary: platform PRs #1140/#1142, promoted through #1141, added a Chat Vault purge adapter and application UUID registry to the platform worker. Backend PR #299 added upstream write barriers. The Render worker is confirmed on platform main `f73ea6427f3b4082418f1f4448d9a73640aa9b48`. Its last reported status showed both deletion schemas absent, guards/processing disabled, and application binding / live Clerk configuration checks false.

**Activation is on hold.** The previous instructions to configure `CHATVAULT_DELETION_APP_UUIDS` and run the cross-database migration helper are superseded. Do not use that helper to activate deletion. Verify actual settings before rollout: the owner may have changed them since the last status report. Preserve unrelated existing worker configuration and jobs.

This document proposes a private Agentsyx protocol, not an existing MCP standard. Phase 1 implements only customer-data deletion; Creator provisioning UX remains Phase 2. Export, suspension and other lifecycle capabilities can extend the protocol later without becoming release prerequisites.

## Documentation ownership and rollout

Creator reference pages: [Application lifecycle and data ownership](https://docs.agentsyx.com/mcp-integration-reference/application-lifecycle) and [Draft customer-data deletion contract](https://docs.agentsyx.com/mcp-integration-reference/customer-data-deletion).

The Creator documentation is a separate site backed by `findexar/docs` (local checkout `/home/nick/docs`), not the deprecated documentation apps in the monorepo. Proposed reference pages now live in that source at:

- `pages/mcp-integration-reference/application-lifecycle.mdx`: Creator-facing ownership, terminology, scope and preparation.
- `pages/mcp-integration-reference/customer-data-deletion.mdx`: draft v1 technical contract, service trust, operations, idempotency, states, retention and conformance gates.

Both pages must retain their proposal/not-implemented notice until compatible code and executable schemas exist. Existing trust-boundary, connector-architecture, versioning and connector-setup pages should link to them without implying new settings are available. Sidebar and overview entries must identify the draft status. Public documentation uses the established terms: Agentsyx exposes an upstream connector; the Creator's MCP service is downstream from Agentsyx.

Documentation sequence: review existing behavior and terminology; add the two draft pages and contextual links; validate MDX rendering, navigation, JSON examples and internal links; review the design; implement executable schemas and conformance tests; update the pages with verified behavior and migration guidance before activation. Publishing a proposal is separate from enabling the protocol. The private deployment runbook must supersede its old cross-database instructions before any future activation.

Documentation validation, December 10: Creator docs production build passed and generated both new pages. The changed-page internal-link check validated 41 links, the synthetic JSON example parsed, and both navigation entries were verified. Documentation was initially prepared locally; publication status is recorded below. The protocol itself remains unimplemented. Existing unrelated documentation edits were preserved.

Documentation publication, December 14: lifecycle-only changes merged through [findexar/docs PR #1](https://github.com/findexar/docs/pull/1), commit `1f192c9ce7cf13710c936c070298cb10dd101a0a`. An isolated production build, 42 internal-link checks, the synthetic JSON example and Vercel preview all passed. Production deployment `dpl_E5vKyAQufaVtEFSgKDQt1WgVjsgM` is READY; both public reference pages returned HTTP 200 with draft notices and cross-navigation verified. This publication does not implement or enable the lifecycle protocol; deletion activation remains on hold.

## Responsibility boundary

| Agentsyx platform | Upstream service, initially Chat Vault |
| --- | --- |
| Show application-only versus whole-account consequences and collect explicit confirmation. | Resolve its own internal/legacy identities from the trusted subject. |
| Require fresh verification and validate the live customer session. | Enforce tenant, deployment and dataset ownership. |
| Persist a durable request, consent evidence, grace period and progress receipts. | Persist idempotent jobs, durable status and retry checkpoints where needed. |
| Manage platform sessions, credentials, connections, personal billing and platform-owned records. | Delete its chats, turns, embeddings, topics, files, caches and private job payloads. |
| Resolve all affected upstream data scopes from trusted saved bindings. | Fence its writes, queues, aliases and restores so deleted content cannot return. |
| Authenticate service requests and aggregate upstream results. | Verify removal and report retained records and blockers accurately. |
| Retry remote operations without assuming that a network timeout means failure. | Return structured status without exposing customer content or infrastructure secrets. |

Deleting the shared Agentsyx identity is a platform action. Upstream services never receive authority to delete Clerk users or alter shared Creator subscriptions.

## Contract v1

### Binding and data boundaries

Store a generic lifecycle binding with the upstream connector/deployment, referenced by Applications. It contains the protocol version, lifecycle base URL, authenticated service identity/audience, key reference, capability verification status, and an opaque upstream-issued `dataScopeId`. No product name, app UUID allowlist or database URL belongs in platform orchestration code.

An Application may use multiple connectors; record which binding owns customer data for each connection. A lifecycle binding must explicitly cover the connector's data. A connector endpoint alone is not proof that it implements deletion.

`dataScopeId` describes an actual customer-data boundary, not a UI Application label. The upstream must confirm the allowed association with the Agentsyx tenant, connector and deployment during configuration. Separate tenants or environments cannot share a binding by accident.

When two Applications share one dataset, deleting it can affect both. Agentsyx must disclose the affected Applications during confirmation. Deduplicate whole-account requests by authenticated upstream service, tenant, deployment, data scope and subject. Never silently treat a shared dataset as isolated app data. If a requested boundary cannot be honored, return a scope blocker before mutation.

Snapshot the binding revision and exact target set with each confirmed request. Changing a connector URL or data scope must not redirect an in-progress deletion. If the affected target set changes before dispatch, require a new review rather than widening consent.

### Identity and confirmation evidence

The request identifies the subject using a stable Agentsyx customer UUID plus a configured identity namespace and tenant/deployment binding. The upstream maps that identity to its own records and aliases. Email addresses are not the canonical identity. Do not send Clerk secret keys, passwords, provider tokens or browser-selected aliases.

Agentsyx records the authenticated actor, confirmed scope, affected bindings, confirmation timestamp and verification assurance. The upstream receives a signed service assertion referencing the durable request and its purpose. The typed `DELETE` phrase is enforced by the platform; it is not a shared upstream authorization secret.

A service retry remains authorized after the customer's sessions are revoked. Authorization is bound to the original confirmed request, not a fresh customer login for each retry. Verified external identity-deletion webhooks use an explicitly recorded reconciliation origin; they must not fabricate an interactive confirmation event.

### Transport and authorization

Use authenticated HTTPS alongside the MCP endpoint. Lifecycle operations are not AI-visible MCP tools and must not appear in `tools/list`, ChatGPT/Claude manifests, widget bridges or end-user API-key permissions.

Proposed v1 authentication: short-lived, asymmetrically signed service JWTs using a dedicated lifecycle signing key. Pin issuer, exact upstream audience, binding/tenant, allowed operation, request ID, expiry and signing key ID. Use a fresh token ID for each attempt, bounded clock skew and replay protection. Keep idempotency independent of token freshness. Support overlapping key rotation through configured verification keys; never follow an arbitrary token-provided key URL.

Only the dispatching backend can access the signing key. Register keys and endpoints through trusted configuration, not customer request bodies or model arguments. Restrict endpoints to validated HTTPS destinations; reject private/link-local/metadata destinations, unsafe redirects and untrusted returned job URLs. Apply response size/time limits and rate limits. Bind returned job IDs to their original tenant, subject and request.

The signing-key provisioning and rotation design must be finalized in the contract implementation; do not reuse an ordinary user MCP credential as a substitute.

### Operations

Paths below are proposed fixed paths relative to the saved lifecycle base URL. Clients do not follow response-supplied callback URLs.

| Operation | Proposed endpoint | Behavior |
| --- | --- | --- |
| Describe | `GET /capabilities` | Authenticated protocol version, service identity, supported operations, scope semantics and retention-policy revision. No customer data. |
| Preflight | `POST /deletion-preflights` | Validate subject/binding/scope and report blockers, affected data boundary and retention categories. Read-only; not authorization to mutate. |
| Start or recover deletion | `POST /deletions` | Validate a confirmed request and idempotency key. Return the existing matching job on retry, or persist a new job before acknowledging it. |
| Read status | `GET /deletions/{jobId}` | Return tenant-bound durable status, retry guidance, completion verification and retained-data summary. |

Start requests carry `protocolVersion`, `requestId`, `idempotencyKey`, `bindingRevision`, the tenant/deployment/data-scope tuple, the subject tuple, and confirmation evidence reference/time. Specify all fields and validation in JSON Schema/OpenAPI before coding adapters. Use synthetic examples only.

The same idempotency key with a different subject, scope, binding or operation returns `IDEMPOTENCY_CONFLICT` and performs no new work. A lost response is recovered by repeating the same start operation, never by creating a new destructive request. Return `202` only after durable acceptance; a synchronously completed operation may return `200` with the same receipt shape.

Do not copy the whole-account platform action into an upstream-wide "delete everything" permission. Agentsyx fans out separately authorized customer-data deletions for each registered boundary.

### Job states and results

Use `accepted`, `running`, `blocked`, `completed` and `failed`. `blocked` requires an explicit prerequisite; `failed` indicates an unsuccessful attempt and declares whether it can be retried. A transport failure means status is unknown, not that deletion failed or completed.

Responses include job/request IDs, protocol version, state, timestamps, `retryable`, optional `retryAfterSeconds`, stable error code, safe user-action guidance, and retention-policy revision. Completion includes a verified-removal timestamp and a summary of deleted categories, residual retention categories/purposes and expiry or bounded retention policy. Never return deleted content, raw SQL, database URLs, file URLs, tokens or provider error bodies.

Initial error vocabulary: `INVALID_REQUEST`, `UNAUTHORIZED`, `SCOPE_NOT_SUPPORTED`, `SHARED_DATA_SCOPE`, `IDEMPOTENCY_CONFLICT`, `OWNERSHIP_ACTION_REQUIRED`, `RETENTION_POLICY_REQUIRED`, `DEPENDENCY_UNAVAILABLE`, `RETRY_LATER`, `VERIFICATION_FAILED`, `PROTOCOL_VERSION_UNSUPPORTED`. Document the HTTP mapping and distinguish retryable dependency failures from permanent configuration or scope blockers.

A blocked/failed upstream job never counts as whole-account completion. Preserve platform progress and expose a truthful customer status. If any required upstream is missing or unsupported, block acceptance/preflight before mutation where possible; if capability is lost after processing starts, pause and retry without claiming completion.

### Cancellation, writers and retention

Keep the grace period and cancellation in Agentsyx **before the first remote start or irreversible platform action**. Dispatch and cancellation must compete through one atomic state transition. Preflight is safe during the grace period. After dispatch begins, do not advertise cancellation: remote work might have started even when its response was lost. Remote cancellation is deliberately outside v1.

The upstream's execution boundary must reject stale writes before erasure, resolve all trusted aliases, purge owned data, and verify absence. A job cannot complete while an in-flight writer or queue can restore its data. Temporary outages or deployments must not disable enforcement. A new verified account must not inherit erased aliases or old content.

Backups, external attachments and provider logs need explicit policies. Restoring a backup must reapply deletion fences before serving traffic or accepting writes. Missing attachment deletion or an unidentified retention rule blocks completion; it is not silently omitted. Keep only minimal receipts/tombstones necessary for retries, accounting and restore enforcement, with documented retention. Upstream job snapshots containing customer identifiers must be minimized and scrubbed after completion.

## Orchestration order

1. Verify intent and identity; resolve the exact target set and preflight all required upstreams plus platform billing/ownership.
2. Persist confirmation, target/binding revisions and grace period. Permit cancellation until atomic dispatch begins.
3. Freeze relevant platform access and capabilities. For whole-account scope, settle personal billing and shared ownership preconditions before destructive upstream steps; preserve Creator-wide subscriptions for app-only deletion.
4. Start each upstream job idempotently and poll durable status. Retry with backoff; honor bounded retry hints. Do not delete the platform identity while required upstream work is outstanding.
5. Clean platform-owned data and verify platform outcomes. Delete/verify the Clerk identity last for whole-account scope.
6. Mark the customer request completed only when every required platform and upstream operation is verified and retained-data disclosures are available.

Provider ordering and recovery checkpoints must remain explicit in code. Revoking customer sessions must not remove the service authority needed to finish an accepted job.

## Local implementation, December 14

Both repositories implement the strict v1 validators in `protocol.ts`. Platform migration 0172 fingerprints the binding registry and actual connector graph at enqueue. The worker rechecks the fingerprint before dispatch and saves verified receipts. Shared app-only datasets block pending a disclosure and consent design. Whole-account discovery depends on historical platform records. Review coverage before activation.

Chat Vault migration 0006 adds replay protection and durable job receipts alongside the existing 0005 write barriers. This service serves **one isolated database and Redis namespace per configured data scope**. Do not point multiple unrelated deployments at the same storage. The private handlers live under `/api/lifecycle`, outside MCP. They run synchronously. Repeating a signed start resumes database or Redis cleanup after an interrupted request. A running status alone does not restart work. No background runner or asynchronous 202 is advertised.

Set server-only `LIFECYCLE_CONFIG` to a JSON object containing the matching `binding` from the platform registry, `issuer`, a `keys` map from key ID to Ed25519 public PEM, and a reviewed `backupPolicy` identifier. Use the same policy revision for tombstones, receipts and transient metadata on both sides. Keep `LIFECYCLE_ENABLED` off pending rollout review. The endpoint also requires `CUSTOMER_DELETION_GUARDS_ENABLED=1`. Confirm both queue names and Redis storage match the existing save worker before enabling. The save worker still owns its old save and merge jobs. Do not remove its database access.

Isolated tests exercised real pgvector migrations, concurrent writes, stale aliases, replay, conflict handling, recovery after interrupted cleanup, and signed dispatcher-to-service requests with real Redis queue, DLQ and export cleanup. Live HTTPS routing, providers, backup replay, historical coverage, save-worker migration and physical-device acceptance remain open. No real customer deletion or deployment was performed.

## Shared vault decision and production readiness, December 14

Chat Vault has one logical vault per customer across current and historical clients. The storage schema identifies a customer without an application ownership column. Deleting the shared vault removes that customer's saved data and access across the covered routes. It preserves the Agentsyx identity, Creator subscription, unrelated apps and independent copies in external chats. Whole-account deletion remains a separate choice.

The production inventory found 12 current and 13 retired connector IDs associated with six application records. Two Genisent app records can initiate the shared request. Only one connector showed recent activity in the seven-day sample. Activity alone does not establish ownership. Keep the private mapping outside source control and revalidate it against the live route graph before deployment.

The original v1 releases reached production through backend PR #301 and platform PR #1144. Vault migrations 0005–0006 and platform migrations 0171–0172 were applied and verified with no jobs or deletion blocks. The shared-scope extension is a subsequent local change. Read-only checks of both Genisent entry points resolved one operation per synthetic subject. No deletion was dispatched. Pending work includes retention policy approval, trust provisioning, deployment of the shared-scope extension, and controlled device acceptance. Keep public intake and dispatch disabled until reviewed.

## Implementation stages

### Stage 0 — freeze and inventory

- [ ] Verify actual production flags/settings; retain the activation hold. Record whether any new secrets or migrations were applied after the last reported status.
- [x] Inventory every product dependency in deletion orchestration: Chat Vault database clients, SQL, aliases, UUID registry, queues, credentials and cross-database migration helper.
- [x] Inventory existing Chat Vault save/merge workers and private caches. Those already use shared infrastructure; account for them in late-write guarantees rather than assuming moving the purge function is sufficient.
- [ ] Identify all Phase 1 data scopes and affected Applications; resolve the shared-dataset consent behavior before enabling app-only deletion.

### Stage 1 — publish executable contract artifacts

- [x] Add a platform-neutral contract package/spec in the monorepo, with JSON schemas/OpenAPI, version negotiation, state/error definitions and synthetic examples.
- [ ] Finalize service signing, key rotation, endpoint validation, binding registration and identity namespace rules.
- [x] Add a generic fake upstream for conformance tests. It must have no Chat Vault schemas or application UUIDs.
- [ ] Document compatibility: additive fields within v1; unsupported major versions block execution. Pin a negotiated version and binding revision per job.

### Stage 2 — generic Agentsyx orchestration

- [x] Replace product-specific preflight/purge calls with describe/preflight/start/status operations against saved bindings.
- [x] Persist upstream targets, idempotency keys, job IDs, version/binding revisions and safe results; deduplicate shared datasets.
- [x] Preserve deliberate confirmation, fresh verification, receipts, cancellation grace, retry leases and platform-only cleanup/billing/session safeguards.
- [x] Treat unsupported upstreams and incomplete outcomes as visible blockers. Keep the public browser deletion entry point and native WebView flow consistent.
- [x] Remove the Chat Vault UUID registry and deletion-specific database/SQL imports from platform orchestration. Replace the cross-database helper with independently owned platform/upstream migration paths.

### Stage 3 — Chat Vault lifecycle implementation

- [x] Implement the versioned private endpoints and service authorization in the Chat Vault backend repository.
- [ ] Move Chat Vault purge, alias resolution, deletion tombstones, attachment handling, queue cleanup and verification into upstream-owned modules and migrations. Retain/reuse the backend write barriers from #299 after review.
- [x] Choose and document durable execution. Fast transactional operations may finish synchronously; asynchronous acceptance requires an upstream-owned runner or recovery mechanism that survives HTTP function termination. Returning `202` without a runner is not implementation.
- [ ] Move product-specific save/merge execution to upstream-owned runtime, or define a generic shared-worker dispatch contract that executes no Chat Vault SQL. Stage 0 determines the smallest migration that proves the late-write guarantee. Shared queue hosting alone does not transfer data ownership to Agentsyx.
- [ ] Migrate queue producers/consumers with one owner and explicit cutover/drain rules; prevent old workers from writing after cutover. Cover failed jobs, retries, caches, attachments and restores.
- [ ] Return verified results and retention summaries. Keep unsupported attachments/provider operations blocked until implemented.

### Stage 4 — CI and acceptance

- [ ] Run the same conformance cases against the fake upstream and Chat Vault: auth/audience/tenant isolation, stable identity, schema/version validation and idempotency conflict handling.
- [ ] Test timeouts before/after durable acceptance, duplicate delivery, concurrent starts, lost responses, restart recovery, blocked/retry states and retained-record disclosures.
- [ ] Test atomic cancellation versus dispatch, changed bindings, shared dataset disclosure/deduplication and multi-upstream partial failure.
- [ ] Prove late save/merge/queue/DLQ writes and restored backups cannot recreate erased content; preserve another customer, tenant and unrelated app.
- [ ] Verify lifecycle endpoints cannot be invoked through AI-visible MCP tools or ordinary user credentials.
- [x] Verify platform orchestration against the fake upstream with no Chat Vault database URL or product modules loaded. Check the deletion path contains no Chat Vault SQL/UUID registry.
- [ ] Verify fresh throwaway accounts end to end on Web/iOS/Android, including platform billing/session/identity effects and user confirmation. Record actual provider/device evidence separately from mock CI.

### Stage 5 — independent deployment and controlled activation

- [x] Update/supersede the existing monorepo deletion runbook and its migration helper before giving new activation commands.
- [ ] Deploy the upstream capability disabled; apply only its migrations through the upstream deployment path. Deploy compatible generic platform code with intake/processing still off.
- [ ] Configure the generic binding and service credentials, then verify authenticated discovery and read-only preflight. Confirm database/credential access has the intended ownership boundary.
- [ ] Apply platform-only migrations independently. Verify any previously applied migration history rather than blindly rerunning or removing it.
- [ ] Enable upstream enforcement and execution, then platform enforcement/execution and finally customer intake. Exercise controlled synthetic accounts before declaring release readiness.
- [ ] Remove obsolete deletion-specific cross-database credentials/configuration only after checking other jobs. Existing Chat Vault chat-save work may still depend on those credentials until its cutover; do not break unrelated production queues.

Rollback pauses new intake and new dispatch; it must not remove tombstones, disable enforcement or report accepted remote jobs as cancelled. Keep reconciling jobs already handed to an upstream, or explicitly pause execution with truthful status and resume recovery. Do not revert to a version that can restore deleted access/data. Keep source/deployment/binding revisions with release evidence.

## Completion gates and tracking

Phase 1 gate: generic Agentsyx orchestration plus a conforming Chat Vault upstream, independently owned migrations/credentials, verified deletion and retention outcomes, deliberate customer confirmation and physical-device acceptance. Apple token revocation, attachment cleanup and other existing release gaps remain explicit; this architectural refactor does not mark them complete.

Phase 2 adds Creator setup UX: verify lifecycle capability and scope while configuring an upstream, show readiness/blockers in Issues, provision service trust and expose recovery without routine terminal work. The Application/upstream choice precedes Web/iOS/Android provisioning, as agreed in the roadmap.

Track implementation/status in #277 and linked platform/backend work items. Keep this document as the design and migration plan; do not duplicate live completion state across multiple checklists. See the implementation record above for local progress.
