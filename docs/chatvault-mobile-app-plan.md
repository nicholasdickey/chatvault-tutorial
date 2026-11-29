# Chat Vault by Genisent — Web and Mobile App Plan

Date: November 28, 2026

Status: Stage 1 iPhone POC complete within user-approved scope; live stale/replayed/wrong-user checks explicitly skipped  
Systems: Agentsyx Creator app setup (`findex_creator_apps`), Agentsyx web host and MCP gateway, a shared Expo shell installed as ChatVault

## Implementation checkpoint — November 22, 2026

The private spike now has a [shared Expo shell](../mobile-shell/README.md) and matching Agentsyx server routes in `/home/nick/monorepo/apps/saas-starter`. Ticket issuance is disabled without an explicit app/test-user allowlist and a verified active custom-domain record. Dedicated handoff HTML stays outside the normal app layout and consumes the ticket explicitly; completion checks cookie identity before native reveals content.

Local checks: 34 web/service/route tests, five Creator UI tests, and thirteen native/import/build-setup tests pass; the mobile shell passes TypeScript checking and exports JavaScript bundles for Android and iOS. These checks use mocked external services and a temporary local build configuration. They do not prove native compilation, real Clerk satellite cookies, real Redis script execution, signing, or physical-device behavior. The private backend was deployed on November 22, 2026 (release details below); no store submission has occurred.

Current configuration: authenticated Expo owner `nicholasdickey`, verified project `@nicholasdickey/chat-vault`, EAS project ID `20873229-109c-4703-b65e-b9f2759a12be`. The ignored local shell configuration now contains the existing ChatVault Creator App UUID `5a4abbb2-6646-42f5-bb17-9e9c983367e5` and native identifiers `com.genisent.chatvault`. The matching public Clerk key for `clerk.agentsyx.com` is configured locally without copying a server secret. Expo configuration validation passes. Apple authentication selected team `D6HGL6V3T9` (Codistics, LLC); bundle ID `com.genisent.chatvault` is registered, and an active ad hoc profile includes the test iPhone. The first cloud build failed during app-config loading. The shell now uses a plain JavaScript config/validator, pins Node 24.12.0, and includes its non-secret snapshot in the upload while excluding environment files. Configuration loading on Node 20, the upload policy, and iOS fingerprinting pass local checks. Replacement [iOS build `6967f924-b7c2-4999-923a-6853e786d57d`](https://expo.dev/accounts/nicholasdickey/projects/chat-vault/builds/6967f924-b7c2-4999-923a-6853e786d57d) finished successfully on November 21, 2026 at 6:07 PM CST. Cloud configuration loading, native compilation, signing, and artifact upload succeeded. Installation on the registered phone and native login are verified. The private server allowlist/backend deployment is live; the on-device handoff remains unverified; Android native compilation is also pending. This preview artifact is a development client and needs a reachable Metro server (`npm start`) for the first app test. The existing app/domain metadata was read in a read-only transaction; no production data or settings were changed.

Device progress: the signed iPhone app is installed, Developer Mode is enabled, and the development client has connected to Metro through a tunnel. The app reached native sign-in after addressing Clerk's Native API setup. Runtime testing exposed React 19.1.4 versus native renderer 19.1.0. The local package/lockfile now pin React/React DOM 19.1.0 and compatible Clerk Core 2 versions, with a regression test against the actual renderer source. React pinning passed TypeScript, the then-current twelve mobile tests, dependency-tree validation, and the iOS JavaScript export. Native login is now verified. The latest handshake policy fix passes TypeScript and thirteen mobile tests; its on-device retry is pending. The on-device login-to-vault flow is not yet proven.

The Creator Mobile form, admin-scoped settings API, separate `findex_creator_app_mobile_configs` table, and configuration importer are written locally for Stage 3. They are deferred: do not apply migration `0169_creator_app_mobile_configs` or deploy that UI/API as a prerequisite for Stage 1. Use local configuration and the generated local icons for the proof of concept.

## Shared end-user product scope — November 28, 2026

The canonical display name is **Chat Vault by Genisent**. Use “Chat Vault” as the main wordmark and “by Genisent” as the creator attribution. Internal identifiers, existing domains, EAS project, native IDs, connector slugs, and OAuth URLs remain stable unless explicitly migrated. The local mobile display-name/splash sources are corrected for the next native build; previously delivered binaries retain their earlier labels until replaced. Development labels place `Dev ·` first to remain distinguishable when the home-screen label truncates.

The user requires a complete end-user SaaS client **on both the website and installed apps**, not just a vault widget. This is separate from Creator onboarding/admin setup. Mobile should reuse a responsive, authenticated web product shell and the same server-side account, subscription, entitlement, and usage services wherever possible; keep the native shell responsible for device lifecycle, secure session handoff, and native navigation.

| Shared product area | Required behavior |
| --- | --- |
| Vault | Preserve the working saved-chat experience and account identity |
| My account | Profile/session access, sign-out, support and account-management entry points |
| Subscription and billing | Current plan, status, period/renewal/cancellation state, included allowance, and supported management actions using real Agentsyx end-user services |
| Usage | Actual consumed/remaining allowance, reset period, and meaningful history; explicitly identify shared creator/org allowances when that is the billing unit |
| Connect ChatGPT | App-specific setup entry point, eligible connection options, OAuth/provider actions, test instructions, and honest progress/status |
| Connect Claude | Separate provider-specific setup path with the same identity/progress model |
| Guided assistance | Optional setup assistant backed by the same maintained instructions and connection checks; a manual step-by-step path must always work |

Suggested app-level navigation: **Vault · Connect · Account**, with subscription/billing and usage under Account. Final layout should fit desktop and mobile without exposing unrelated Agentsyx creator administration or another creator’s subscriptions. The existing native toolbar must not duplicate/conflict with the shared web account navigation. Preserve WebView state on app switches and on return from a provider browser/app.

### Reuse findings and scope boundaries

Read-only source inventory identified the current Agentsyx end-user shell at `/home/nick/monorepo/apps/saas-starter/workflows/user/flows/container.tsx`, `components/subscription/MySubscriptionsCard.tsx` / `ManageMySubscription`, `components/user/Usage.tsx`, `components/user/AppDocsInChrome.tsx`, and `components/user/AppIntegrationsInChrome.tsx`. These are candidates for reuse/adaptation, not proof that the custom-domain Chat Vault surface already exposes them.

Current subscription UI is per creator/organization, and `Usage.tsx` intentionally aggregates usage across creators/apps in its present query. Establish the actual entitlement and ledger scope before adapting these screens: show the relevant Genisent subscription accurately, filter app usage where supported, and clearly label shared allowances. Do not invent app-specific balances or a second billing system. Do not reuse creator-owner billing cards or the placeholder `fakePlans` in `components/cards/user-subscription-plans-card.tsx` as customer account data.

The older `docs/end-user-saas-frontend-architecture.md` describes some components as not implemented even though current source contains them. Audit current routes/services rather than treating that historical document as an implementation-status authority. Integrate the custom-domain product entry point with the existing authenticated end-user shell and ensure role/scope checks remain server enforced; being a Creator App owner must not accidentally show the creator dashboard in the consumer experience.

Subscription/usage views can be shared across surfaces, but enabling purchase, upgrade, cancellation, and payment-management flows in native distribution requires an explicit platform/storefront payment-policy decision and verification before release. Do not blindly embed a web checkout or promise identical purchase controls on all platforms. Implementation status: account/billing code was inspected only; the shared Chat Vault UI and payment behavior remain planned. Reuse the existing pricing and entitlement model unless a change is requested.

### Shared connection setup and optional assistant

Use the Creator App’s configured ChatGPT/MCP connector URLs and verified primary/satellite OAuth configuration; do not ask users to construct connector endpoints. Keep ChatGPT and Claude instructions distinct and verify the current provider UI/account prerequisites against official documentation at implementation time. Audit `AppIntegrationsInChrome` as the initial product surface. Legacy `lib/instructions/upstream-connector/templates.ts` contains older provider steps and user-token-pasting patterns; do not copy those templates unreviewed into the new setup experience.

A guided setup should let the user choose provider/device, check prerequisites, open the appropriate provider page/app, copy only the public connection URL where needed, complete provider-required consent, return/resume, and perform an authenticated test for the same Chat Vault user. Keep login, passwords, OAuth codes/tokens, and payment credentials out of the assistant chat. The user completes provider account login/consent steps; an assistant must not claim it connected an external account solely because it displayed instructions or opened a link.

The optional assistant should explain the next step, answer setup questions from versioned/maintained provider guidance, inspect scoped non-secret setup status through bounded tools, and help retry failures. It must use the same workflow/progress state as the manual guide. Record user-reported completion separately from observed authenticated activity and a verified end-to-end test; connection status must reflect evidence actually available from the provider/server. A fallback guide remains available if the agent is unavailable. The assistant framework/model/tools are not yet selected or implemented.

### Shared product implementation sequence

1. Finish the current Android/native smoke checks without reopening the closed iPhone POC scope.
2. Audit the selected Creator App routing/context and real end-user subscription/usage APIs, then add the shared responsive product shell to the custom-domain website and mobile WebView. Deliver account, real subscription/usage visibility, and correct authorization first.
3. Add the shared Connect section and tested ChatGPT/Claude manual wizards, including provider/browser return handling and evidence-based connection status.
4. Add the optional setup assistant after the manual workflow and scoped checks are reliable; reuse the same instructions, status and tools.
5. Validate payment-management behavior for the intended store distributions/regions, cross-surface consistency, and supported release behavior before enabling public monetization flows.

Acceptance: web/iPhone/Android show the same authenticated account and authoritative plan/usage information; app context never leaks another organization’s data; guided connections produce a real, correct-user provider test; manual fallback and browser-return behavior work; visible branding reads Chat Vault by Genisent. This shared SaaS/connection work is added product scope, not completed by the native wrapper POC or the splash builds.

## Creator onboarding model

The creator identifies and connects their Apple Developer and Google Play accounts, chooses the publishing team/business, and confirms the app's branding. Agentsyx owns the technical setup workflow: derive the native identity, provision authentication and callback registration, manage the EAS project/build configuration, configure domain associations, create signed builds, and present installation and release status. An account email alone does not authorize any provider operations; the creator completes the required account connection.

The standard creator journey is **Connect accounts → Confirm app identity → Complete required provider steps → Build → Install/test → Release**. Expose the next required action and verified progress rather than making creators configure Clerk, Expo, certificates, or bundle settings in multiple dashboards. Native identifiers are generated and confirmed before registration; advanced settings remain available when needed. Existing branding/custom-domain settings are reused instead of asking for them again.

| Responsibility | Owner |
| --- | --- |
| Choose and authorize the Apple team and Google Play publishing account | Creator, through the supported provider/account connection flow |
| Complete account verification, 2FA, required agreements, and provider-required attestations | Creator, with guided instructions |
| Provision native IDs, Clerk native registrations and callbacks, domain associations, and EAS projects | Agentsyx, using authorized APIs/CLI adapters |
| Manage signing/submission credentials, builds, retries, install links, updates, and diagnostic status | Agentsyx orchestration, using scoped credential references |
| Confirm store metadata, privacy/payment declarations, and the release action | Creator, assisted by Agentsyx |
| Perform store review and grant publication approval | Apple/Google |

### Guided setup and optional AI skills

Offer an optional setup skill package (`SKILL.md` plus supporting scripts/references) for creators who use an AI coding assistant. The skill connects to the same Agentsyx provisioning jobs used by the front end; it must not become a separate implementation of onboarding. It reads the app's non-secret manifest and job state, checks prerequisites, walks the creator through required provider interactions, verifies the resulting connections, and resumes the job from its last verified step.

The package contains versioned instructions, resource identifiers, commands, and verification steps. Passwords, 2FA codes, signing private keys, and service-account secrets are entered only through the supported provider or secure credential flow, never embedded in generated skills, chat transcripts, app records, or public build configuration. Store only opaque credential references and redacted status in Agentsyx. Routine authorized provisioning continues automatically; genuinely interactive provider steps show a clear handoff and resume action.

A creator does not need their own Expo account when Agentsyx can manage a dedicated EAS project for their app under its service organization. The creator retains ownership of the Apple/Google publishing accounts and signing identity, with documented credential recovery and project handover. The personal Expo project used for this POC is a test arrangement, not a requirement for every creator.

### Clerk provisioning dependency

Enable Native API once for the shared Agentsyx Clerk instance. Register each separately installed creator app's native identity and its exact callback URLs. Agentsyx performs this registration centrally; creators should not need access to the Agentsyx Clerk Dashboard.

Clerk's documented native-settings and iOS/Android registration endpoints are in the Platform API, currently private beta, which requires separate Platform API access. Standard Backend API access supports callback URL management but must not be treated as proof of native-registration access. Confirm Platform API availability, scopes, and registration limits before promising fully automated onboarding. Until that dependency is available, any operator-assisted registration is an explicit incomplete provisioning step, not a successful automated setup. Manual ChatVault registration remains acceptable for Stage 1.

## Delivery stages

Each stage has its own exit condition. Local code and automated tests do not count as signed-device evidence. Stage 1 is closed within its user-approved scope. Active work is Stage 2 standalone iOS/update validation; later stages describe the path to a supported creator product.

| Stage | Scope | Exit condition | Status |
| --- | --- | --- | --- |
| 1. Private proof of concept | Manually configure and sign ChatVault; prove native sign-in → WebView session → saved chats on a physical iPhone | Correct-user tool data, successful cold start, basic sign-out, and the Stage 1 security checks recorded on the phone | Complete for the user-approved POC scope; live negative security checks explicitly skipped |
| 2. Mobile hardening | Validate standalone iOS/update delivery, close lifecycle gaps, test Android and iOS failures, upgrade dependencies, complete supported sign-in flows and verified app links | Both platforms pass the expanded device matrix; lifecycle cleanup and recovery are verified | Active; EAS Update configured, device delivery/rollback pending |
| 3. Creator onboarding | Connect publishing accounts, confirm branding/native identity, and guide outstanding provider setup; export a reproducible manifest | Account/team bindings and app identity are verified, required actions are visible, and the optional AI setup skill follows the same workflow | Deferred; settings UI/API exists locally |
| 4. Provisioning, builds, and updates | Automate native/Clerk registration, EAS setup, signing integration, install links, compatible OTA delivery and rollback | Connected accounts suffice for technical setup; jobs resume after required creator actions and verify each provisioned resource | Pending; Clerk Platform API access dependency |
| 5. Public release | Mobile functionality, ownership, store metadata/privacy/payments, review and release | Store requirements are satisfied and the creator completes the public release process | Pending |

### Stage 1 — Private proof of concept (current)

Use `mobile-shell/mobile-config.json` and local icon assets. Set the existing Creator App UUID, native identifiers, and Clerk publishable key manually. Keep the server-side ticket issuer restricted to that app and designated test users. Saving mobile settings through Agentsyx is not required.

1. Verify access to the existing EAS project and select the Apple signing team; register the test iPhone and configure ad hoc signing. Treat available account labels as unverified until signing confirms the team.
2. Prepare a private test deployment of the authentication routes with a functioning Clerk primary/satellite relationship. The hostname must be configured in both the shell and server; an arbitrary preview URL is not a substitute for the satellite setup. Keep the deployment limited to the POC authentication changes rather than including the deferred Creator UI/API or its migration. Record the target environment and verify the existing web experience before testing.
3. Configure native sign-in/callbacks and the private app/user allowlist. Record the exact top-level Clerk handshake paths needed by the real device; unexpected redirects remain blocked.
4. Compile and sign an iPhone build, install it from the EAS link, and run the development client with reachable Metro. A JavaScript bundle export alone does not satisfy this step.
5. Execute the Stage 1 acceptance checks below and save redacted evidence with build ID, source revision, configuration hash, device/OS, and request IDs. If the cookie handoff fails, revisit the approach before advancing.

Stage 1 is complete when the branded iPhone install signs in through a supported existing-account flow, displays the correct user's saved chats through a successful tool result, survives a cold start, signs out locally and revokes completed linked sessions while online, and rejects stale/wrong-user handoffs. Known offline and interrupted-session cleanup gaps must be recorded, not described as production-ready behavior.

Excluded from this stage: Creator Mobile form/API deployment and database migration, hosted icon upload/export, automated build jobs/install-link UI, OTA delivery, verified content links, additional sign-in flows, and store submission. Android validation is required in Stage 2; it can be attempted earlier without expanding the iPhone POC's exit condition.

### Stage 1 deployed backend and device findings

Confirmed test account: `support@genisent.com`, matched to one active Clerk user in a read-only database lookup. The single-app/single-user runtime configuration is prepared in [chatvault-mobile-poc-allowlist.json](chatvault-mobile-poc-allowlist.json); it is installed as the Production-only `MOBILE_HANDOFF_SPIKE_CONFIG` variable on Vercel project `lake-team/agentsyx` (the project serving both primary and ChatVault domains). It is active in production deployment `dpl_Cr47DpnDCQxhEeiUgpsvDMMw8huz`. The [backend PR #1079](https://github.com/findexar/monorepo/pull/1079) merged into `dev` as `afbabe73` on November 22, 2026. Its isolated checkout passed 40 unit suites / 222 tests. The [dev CI run](https://github.com/findexar/monorepo/actions/runs/45041307079) passed all checks, including integration tests. [Promotion PR #1080](https://github.com/findexar/monorepo/pull/1080) merged into `main` as `08dba713`. Vercel [production deployment](https://vercel.com/lake-team/agentsyx/Cr47DpnDCQxhEeiUgpsvDMMw8huz) is READY and serves `www.agentsyx.com`. Live checks: unauthenticated issuance returns 401 JSON (`Native session required`) instead of 405; unauthenticated cookie completion returns 401 JSON; primary and satellite handoff HTML return 200 with no-store and CSP headers; existing primary and vault homepages return 200. No authenticated ticket was minted by these checks. On-device acceptance remains pending. The Creator settings UI/API and schema migration are excluded.

The original HTTP 405 was caused by the mobile backend not yet being deployed. It is resolved by the release above. An unauthenticated HTTP 401 is now expected; the phone's authenticated issuance subsequently returned HTTP 200. The temporary allowlist applies only to the new mobile handoff, not existing web sign-in, vault access, or MCP clients. It limits the unverified initial rollout to ChatVault and the designated test user. Broader mobile access follows successful acceptance checks; the restriction is not an architectural requirement.

#### Device evidence and handshake correction

The captured mobile sequence was: `handoff-start` → `native-token` → issuance HTTP 200 → `handoff-issued` → primary `/mobile/handoff` loaded → `bridge-ready` for the primary → satellite `/mobile/complete` loaded → navigation blocked at `https://clerk.chatvault.genisent.com/v1/client/handshake`.

This establishes authenticated ticket issuance, primary bridge readiness, and navigation to the satellite completion page. The trace indicates that the primary redemption flow advanced to the satellite; it does **not** establish successful satellite cookie synchronization, cookie-authenticated completion, correct-user saved chats, or sign-out/revocation.

The shell previously allowed only primary/satellite page origins in its configuration validator, so adding a separate Clerk host to the manifest alone was insufficient. The local validator and ignored `mobile-shell/mobile-config.json` now permit exactly the satellite's derived Clerk origin (`https://clerk.<satellite hostname>`) at `/v1/client/handshake`. A subsequent device attempt reached the satellite Clerk handshake and then redirected to `https://clerk.agentsyx.com/v1/client/handshake`; this exact primary Clerk route is now also permitted by the local validator/configuration and regression test. A following device attempt passed both Clerk handshake hosts and returned to satellite `/mobile/complete`, which emitted `handoff-error` before `bridge-ready` for completion. Satellite Clerk initialization remains unresolved; targeted CSP diagnostics were added locally. Both exceptions are explicitly configured; other Clerk hosts, paths, wildcard exceptions, and unrelated origins remain blocked. Thirteen mobile tests pass, including a regression test for the observed handshake, rejection of other hosts/paths, and existing bridge identity checks. TypeScript passes. This fix is local to the mobile shell and has not changed production web or MCP authentication.

**Next device step:** restart Metro with `npm run start:logged`, scan its new QR code, and retry. This configuration change affects Expo manifest extras, so restart Metro to ensure the updated manifest is loaded. No native binary rebuild or production deployment is required for this change. Observe any further exact Clerk redirects rather than guessing broader exceptions. Keep Stage 1 open until completion, correct-user saved chats, cold start, online sign-out/revocation, and rejection checks pass.

#### Satellite initialization diagnosis and follow-up release

Subsequent phone attempts traversed both exact Clerk handshake endpoints and returned to `/mobile/complete`, then emitted `handoff-error` before satellite readiness. Targeted diagnostics categorized the Clerk initialization error as satellite/domain related. Worker CSP warnings also occurred on the primary page, which still reached readiness; they are not established as the cause of the satellite failure.

Inspection of the installed ClerkJS 5.87.0 browser bootstrap showed that `domain` and `proxyUrl` are constructor options, read from `data-clerk-domain` / `data-clerk-proxy-url` (or bootstrap globals). The handoff page supplied these only to `Clerk.load`, leaving the satellite constructor unconfigured. The follow-up correction moves them to escaped attributes on the satellite bootstrap script, retains `isSatellite` and sign-in URLs in `Clerk.load`, and leaves the primary bootstrap unchanged. [Fix PR #1081](https://github.com/findexar/monorepo/pull/1081) merged into `dev` as `006cd86b`; the isolated checkout passed 40 unit suites / 223 tests. [Dev CI](https://github.com/findexar/monorepo/actions/runs/45043705605) passed all checks. [Promotion PR #1082](https://github.com/findexar/monorepo/pull/1082) merged to `main` as `532f70d3`; production deployment [`dpl_DN7dzm8beKf724ip6qQro8pycxjQ`](https://vercel.com/lake-team/agentsyx/DN7dzm8beKf724ip6qQro8pycxjQ) is READY. Live satellite HTML returns 200/no-store and includes the expected constructor domain; primary HTML returns 200/no-store without satellite attributes. A subsequent phone attempt progressed beyond the missing-domain error but timed out: CSP `connect-src` blocked the satellite Clerk Frontend API at `https://clerk.chatvault.genisent.com` (environment/client/token requests). The standalone page policy permitted only the primary Clerk host. A narrowly scoped correction adds the exact derived satellite Clerk origin to completion-page `connect-src`, leaving the primary policy unchanged; the six mobile HTTP tests pass, and [PR #1083](https://github.com/findexar/monorepo/pull/1083) merged to `dev` as `0eff5648`. [Dev CI](https://github.com/findexar/monorepo/actions/runs/45045336825) passed all checks. [Promotion PR #1084](https://github.com/findexar/monorepo/pull/1084) merged to `main` as `ae6e933d`; production deployment [`dpl_HCSReX2GqXtXYPifWJHBevExP1jy`](https://vercel.com/lake-team/agentsyx/HCSReX2GqXtXYPifWJHBevExP1jy) is READY. Live satellite handoff HTML returns 200/no-store and its `connect-src` includes both exact Clerk origins; primary HTML remains unchanged. The authenticated physical-device retry remains pending. Creator setup must generate both the exact top-level handshake allowlist and the page resource policy from the same verified domain binding. Constructor configuration, native navigation policy, and CSP are separate requirements; validate all three before marking setup ready. Do not describe this as a proven end-to-end fix until the next physical-device attempt succeeds.

#### Repeatable diagnostics

Run from `mobile-shell`:

```bash
npm run start:logged
```

This uses `script` to display Metro output and flush it into ignored `mobile-shell/metro.log`, readable from the shared workspace. Keep Metro running during device tests. Ordinary JavaScript changes can be loaded with `r`; manifest configuration changes require a Metro restart. Do not install or replace dependencies while Metro is watching `node_modules`: that previously caused watcher ENOENT errors and stale React bundles.

Mobile diagnostics cover cookie/token/issuance phases, issuance status, WebView loads, bridge readiness, explicit handoff errors, blocked navigation, HTTP/load failures, timeouts, and completion identity mismatch. They record fixed stage names, numeric status/error codes, and URL origin/path only. Do not log query strings, bridge payloads, tickets, tokens, passwords, or exception objects. The original generic error concealed the failing step; logging the stage made the blocked satellite handshake identifiable.

Production runtime logs are available through the Vercel connection for `lake-team/agentsyx`; correlate requests by time and request ID where available. A quiet runtime log query does not prove that no request occurred: endpoints may return responses without writing application logs. Metro capture does not include every internal iPhone or WebView console message. Add targeted, redacted diagnostics when a phase remains opaque; do not describe this setup as capturing all device logs.

The [POC-only backend patch](chatvault-mobile-poc-backend.patch) is retained as the original release artifact, derived from source HEAD `2e5ff35ef91384ded42f05f8563f086effdead22`. Its contents shipped through PRs #1079 and #1080; it excludes the Creator UI/API and migration. Do not reapply it to the deployed branch. Future backend changes follow feature branch → PR to `dev` → green CI → promotion PR to `main`. Reuse existing server-side Clerk/Redis credentials; never copy them into the shell.

### Stage 2 — Mobile hardening

Close the known gaps before general creator access: automatic remote-revocation retry after offline sign-out, cleanup of sessions abandoned during redemption, expiry-based cleanup of retained session links, and verified in-page sign-out/account-switch recovery. Upgrade the pinned legacy mobile packages and re-run the handoff against the supported SDKs.

Define the supported account flows and implement the required email OTP, MFA, sign-up, and recovery paths. Run the expanded matrix on physical iPhone and Android devices, including revocation, process death, hostile navigation/messages, and interrupted networks. Implement verified content links without intercepting authentication callbacks. Exit only with recorded evidence on both platforms and no unresolved identity/data-isolation failures.

### Stage 3 — Agentsyx Creator onboarding and configuration (deferred)

Resume the existing local Mobile section and admin API implementation after the POC succeeds. Review and apply migration `0169_creator_app_mobile_configs` in the test environment, then verify organization/project/deployment authorization, draft save/reopen, revision conflicts, identifier uniqueness, and export against the current verified custom domain.

Use the current export/import path (`npm run configure -- /path/to/mobile-config.json`) internally to reproduce the tested native identity and assets. Evolve the initial technical settings form into the onboarding journey above: connect Apple/Google accounts, discover/select the authorized team, generate and confirm app identifiers, and show missing provider actions. Expo project details are managed by Agentsyx rather than required creator input. Keep signing/submission secrets outside the settings record. Hosted icon URLs are supported by the local implementation; an upload workflow remains separate work. Define the optional AI setup skill and shared provisioning/resume contract. Confirm Clerk Platform API access as a prerequisite for Stage 4. Exit when verified account bindings and a complete manifest can be produced without hand-editing configuration. Build automation follows in Stage 4.

### Stage 4 — Provisioning, build, install, and update automation

Implement authorized, idempotent provisioning jobs that register the app with Apple/Google as required, register native identities and callbacks with Clerk, create/manage its EAS project, configure domain associations, and prepare signing through the credential provider. Verify resource ownership and record provider IDs at each step. Jobs then create builds from immutable snapshots, expose status/retry and install links, and resume after account-owner interactions without duplicating resources. The front end and optional AI setup skill invoke this same orchestration. Use one EAS project per app and isolate preview/production channels and native runtime versions.

Enable compatible OTA updates only after exercising staging, deployment, and rollback on installed builds. Verify that configuration and updates for another creator cannot reach ChatVault. Exit when a creator can connect their publishing accounts and obtain the app through the guided workflow without manually setting up Clerk or Expo. Verify the complete build/install/update/recovery flow on both platforms, including repeated runs, required human handoffs, credential revocation, and cross-creator isolation.

### Stage 5 — Public release

Resolve the publishing legal entity and store-account ownership before submission; the POC signing choice does not settle public ownership. Deliver and test native share-to-vault capture, complete the public release gate below, and verify the applicable store requirements at submission time. Uploads, review, and production release are separate steps. A generic Agentsyx app/directory remains outside this plan.

## Context

Installing this app installs ChatVault. During Stage 1 its name, icon, and launch URL come from local configuration. Stage 3 moves that configuration into Agentsyx Creator. Launch opens ChatVault directly, with Clerk behind the splash.

The store listing, home-screen icon, and launch target are ChatVault. Tapping the icon opens `https://chatvault.genisent.com` and shows the ChatVault widget. There is no Agentsyx home screen, app directory, or host chooser in this binary.

The shared Expo code is how that binary is built. It is not a product the user installs. A later creator app is a separate install of the same shell. Its name, icon, and URL come from its own Creator App record.

## Target launch behavior

- The installed name, bundle id, URL scheme, and associated domain are ChatVault’s. Verified links to `chatvault.genisent.com` open this app after Stage 2 domain-link setup; Stage 1 starts from the installed icon.
- The iOS home-screen icon and the Android launcher icon use ChatVault's configured install icon. For ChatVault that resource is the vault mark in [genisent-landing/public/chat-vault.svg](/home/nick/genisent-landing/public/chat-vault.svg): a light vault dial and blue chat bubble on `#0F172A`. The splash uses the same image and background color. Stage 1 reads these from local configuration; Stage 3 uses the saved Mobile configuration.
- Cold start shows the ChatVault splash, then the ChatVault widget. The Clerk ticket hop through `www.agentsyx.com` stays behind that splash.
- Signed-out launch shows ChatVault sign-in. Signed-in launch shows ChatVault. Neither stop asks which app to open.
- Support, privacy, and terms stay on ChatVault’s existing routes. User-initiated external HTTPS links open in the system browser. The authentication handoff has a narrow WebView exception described below. Reject unknown URL schemes.

## Creator configuration details — Stage 3

Mobile identity is part of Creator App setup, on the same app record as the name, icon, connector, and custom domain. The form is [CreatorAppForm.tsx](/home/nick/monorepo/apps/saas-starter/components/cards/creator-apps/CreatorAppForm.tsx). The row is `findex_creator_apps` in [schema.ts](/home/nick/monorepo/apps/saas-starter/lib/db/schema.ts). That table already stores `name`, `appIcon`, and the connector. The public URL already lives on `findex_custom_app_routes`.

A Mobile section on that form stores the rest:

- Display name, defaulting to the creator app name. ChatVault's install name comes from here.
- Install icon, a 1024 × 1024 PNG generated from the vault SVG. The POC uses the generated local vault mark; hosted assets and an eventual upload flow belong to Creator configuration. `appIcon` stays the existing listing image. The mobile build uses the install icon for Expo `icon` and generates a separate padded Android adaptive foreground/background. Validate icon and splash assets on both platforms.
- Splash background color. ChatVault uses `#0F172A`.
- iOS bundle id, Android application id, and URL scheme.
- The start URL and associated domain are the custom domain already saved for the app, `https://chatvault.genisent.com`. The form does not ask for a second URL.

The Mobile section saves a separate configuration linked to this Creator App record. Its first implementation accepts hosted PNG image URLs, saves incomplete drafts, and exports a build snapshot only when all required fields and the saved app/login domain are ready. The shell imports that snapshot and its assets. It does not hardcode ChatVault's name, icon, or host. Saving settings alone does not trigger a build or change existing installs.

Google’s account screen can still name the Clerk OAuth client, which is the Agentsyx instance today. Native screens use the display name and icon from the creator app. A per-app OAuth client is a later branding choice, not part of the first spike.

## Clerk session the gateway already trusts

ChatVault’s widget calls same-origin `POST /api/mcp/gateway` with cookies only. [route.ts](/home/nick/monorepo/apps/saas-starter/app/api/mcp/gateway/route.ts) does `auth().getToken()` from that cookie and forwards `Authorization: Bearer` downstream. No cookie and no bearer means `401`.

`chatvault.genisent.com` is a Clerk satellite. [proxy.ts](/home/nick/monorepo/apps/saas-starter/proxy.ts) sets `isSatellite: true` and points sign-in at `https://www.agentsyx.com/sign-in`. The session is created on the primary domain, then copied onto the custom domain.

```mermaid
flowchart LR
  Creator["Local configuration; Creator setup in Stage 3"]
  Expo[Clerk Expo]
  Browser[System browser]
  Ticket[Agentsyx ticket route]
  Splash[ChatVault splash]
  Satellite["chatvault.genisent.com"]
  GW["/api/mcp/gateway"]
  Creator --> Expo
  Expo --> Browser
  Browser --> Expo
  Expo --> Ticket
  Ticket --> Splash
  Splash --> Satellite
  Satellite --> GW
```

Interactive sign-in and provider OAuth stay out of the WebView; the authenticated ticket handoff below runs inside it. Google rejects OAuth from an embedded WebView, and the satellite cookie hop is easy to drop there. Native screens use the ChatVault logo and name; the system browser only handles the provider.

## Update model — enabled in Stage 4

OTA updates are not enabled in the Stage 1 shell. Stage 4 adds updates to the JavaScript inside an installed app. The current mechanism is EAS Update (`expo-updates`). The App Store and Play Store copies are a native shell. On launch that shell downloads a new JavaScript bundle from an update channel when one is published. That is the replacement for the old `expo publish` flow.

Three layers change on different schedules:

- ChatVault's widget and tools are the website inside the WebView. A normal Agentsyx deploy updates them. No mobile release and no EAS Update.
- The shell's JavaScript, including sign-in screens and the WebView handoff, ships with EAS Update. Compatible installs download it during an update check and apply it on a subsequent restart by default; application on the first launch is not guaranteed.
- The installed binary comes from EAS Build. A direct test install and a public store release are two ways to put that binary on a phone. The home-screen name, the vault icon, the splash baked into the binary, the bundle id, and any new native module change only when the phone installs a new binary. Saving a new icon in Creator updates the next build. It does not change an icon already on a phone.

Shell fixes for a binary already on a phone go out through that build's update channel. A Creator change that only affects the loaded website does not need a new install.

## Private installation — manual in Stage 1, automated in Stage 4

The creator can install the current ChatVault build on a phone before any public listing. Stage 1 builds manually from the local configuration and uses the EAS install page directly. Stage 4 adds builds from the saved Mobile record and exposes the install link in Creator. The phone opens that link. A QR code is the same link, shown so a creator sitting at a computer can scan it. EAS already puts a QR code on its install page. In Stage 4, Creator shows that link and that QR code. There is no separate QR system.

- On Android, the internal build is an APK; the user downloads it and approves installation, allowing installation from that source if required. The Play build is an AAB.
- On iPhone, Apple still requires the build to be signed for that phone. Register the phone UDID and include it in the ad hoc provisioning profile. Adding another phone requires rebuilding or re-signing with an updated profile. Opening the link in Safari installs ChatVault on that phone. This is not an App Store review.

That installed app is ChatVault: the vault icon, the ChatVault name, and launch into `https://chatvault.genisent.com`. The creator uses it to test sign-in and the widget. During Stage 1 the development client loads shell changes from Metro or receives a new binary as needed. Stage 4 adds compatible shell fixes through an update channel. A new icon requires a new install link.

## Publishing details — Stage 5

The seller on the App Store and on Google Play is the creator, because the installed app is ChatVault. Agentsyx does not publish creator apps under the Agentsyx developer account. A farm of similar WebView apps on one account is also a review risk.

The creator keeps their own Apple Developer membership and Google Play Console account, connected through Stage 3 onboarding. Stage 4 prepares technical provisioning and signing. In Stage 5, Creator App setup collects the remaining submission metadata and connects any additional credentials through the separate credential store described below:

- A secure reference to the App Store Connect API key, plus Apple team ID
- A secure reference to Google Play service-account credentials
- Listing text, screenshots, and the privacy and support URLs already served for that app

When the creator wants a public listing, Agentsyx sends that same kind of build with EAS Submit. The creator does not open Xcode or Android Studio. They still answer review questions and own the developer accounts. Icon and installed-name changes require a new binary and submission. Treat bundle/application IDs as immutable after first store upload: a changed ID is a separate app identity. EAS Submit uploads artifacts; listing completion, review, and production release remain separate store steps. Shell JavaScript for that store binary uses its update channel.

## Authentication handoff contract

The routes below define the target contract. A private implementation now exists as described in the checkpoint above; it is not device-verified, and the remaining lifecycle gaps there must be closed before production use. Do not assume that loading the platform root with `__clerk_ticket` consumes a ticket. Provider OAuth uses the system authentication browser; ticket redemption and satellite linking stay in the WebView cookie store.

1. Establish the native session with the same production Clerk instance as the website. Select and pin the supported Expo SDK and secure token-cache integration during implementation. Register native applications and callback URLs in Clerk. Use native/custom email sign-in where supported and the system authentication browser for OAuth.
2. Native calls proposed `POST /api/mobile/handoff` with a Clerk bearer token and Creator App UUID. Verify signature, issuer, expiry, and the applicable audience/authorized-party settings. Derive the user from the verified session; never accept a body-supplied user ID. Resolve the active app and verified destination domain server-side and apply existing app/plan access rules. An app UUID alone grants no authorization.
3. Create a single-use Clerk sign-in token with explicit `expiresInSeconds: 60`, plus an opaque handoff ID bound server-side to the user, native source session, app, destination, and expiry. Rate-limit issuance by source session and IP. Use `Cache-Control: no-store`. Redact tickets, bearer tokens, and ticket-bearing URLs from logs, analytics, and crash reporting. Keep Clerk secrets server-side.
4. Load proposed `https://www.agentsyx.com/mobile/handoff` behind the splash. Deliver the ticket through an origin-checked native message after the trusted page signals readiness, rather than a query string. The page explicitly consumes the ticket using the pinned SDK's ticket strategy and activates its returned session. Reconcile any stale WebView session before activation without displaying its content. Do not reuse the existing sign-in route's early redirect for already-signed-in users. Use a restrictive CSP, no third-party scripts, and `Referrer-Policy: no-referrer` on this page.
5. Redirect to the server-resolved ChatVault domain and perform satellite linking inside the same WebView. Temporarily allow only exact HTTPS handoff/redirect paths and the specific Clerk/satellite handshake paths documented by the spike. Do not allow all platform navigation. Resource loading is distinct from top-level navigation. Block other top-level navigation until completion or timeout; end this exception afterward.
6. Proposed cookie-authenticated `POST /api/mobile/handoff/complete` on the satellite checks its user against the stored binding, confirms the source native session remains valid, and atomically consumes the handoff ID. The ID alone grants no session/data access. Native accepts completion only from the exact satellite origin and its current handoff ID. Reveal the widget only after success; abort and clear WebView auth state on identity mismatch.

Expired, reused, mismatched, or interrupted attempts require a fresh handoff. After 15 seconds replace the splash with a branded retry/sign-in screen. Network timeout alone does not sign out the native session. Tickets never reach widget JavaScript or general navigation handlers.

Native owns sign-out and account switching. Hide the WebView first, revoke native and linked web sessions when reachable, clear WebView cookies/storage for both auth domains, and clear the native token cache. Offline sign-out clears local state but must not claim remote revocation succeeded; retry pending revocation when online. Recheck native session validity on resume and recover explicitly from authentication failures without request loops. In-page sign-out must notify native through the origin-checked bridge.

Keeping [mcpWidgetHost.tsx](/home/nick/monorepo/apps/saas-starter/components/mcp-client/mcpWidgetHost.tsx) unchanged for tool authentication is a spike hypothesis, not a proven result. Retain the existing cookie gateway unless device evidence requires another approach.

## Build, update, and credential ownership — Stage 4 target

- Use one EAS project per Creator App, with separate preview and production channels. Each build records EAS owner/project ID, Creator App UUID, native IDs, profile/channel, runtime version, source revision, and an immutable Mobile configuration snapshot/hash.
- Generate builds and updates from that snapshot. CI validates app/project/channel mapping before publishing, preventing another creator's configuration from reaching ChatVault. Only authorized creator administrators can build or publish. Domain changes require verification and explicit migration of existing binaries' allowed origins.
- Select a runtime-version policy that changes for native dependency/configuration changes. Stage compatible updates in preview; record update IDs and exercise rollback to a known compatible version. Retain an embedded working bundle for unavailable update services.
- Store signing/submission secrets in a credential provider or EAS credential store, separately from ordinary Creator App fields. Store only opaque references and non-secret team/project identifiers on the app record. Restrict worker access, audit credential use, support rotation/revocation, and exclude secrets from logs, exports, public APIs, binaries, and updates.
- The creator owns store accounts and signing identity. Record ownership and recovery/export procedures for iOS certificates/profiles, Android upload and Play signing keys, and Expo project access. Submission API credentials alone do not cover build signing.

## Domain links — Stage 2

The custom domain alone does not enable app links. Serve `/.well-known/apple-app-site-association` and `/.well-known/assetlinks.json` without authentication or redirects. Bind Apple team/bundle identity and Android package/signing certificate fingerprints, including the Play signing identity. Generate native associated-domain and Android verified-link configuration from the same snapshot.

Claim content paths deliberately and exclude authentication callbacks/handoff paths from link capture to prevent recursive app launches. Preserve approved content paths through sign-in and reject off-origin destinations. Test cold/warm starts, web fallback without an installed app, and internal versus store signing identities.

## Device acceptance evidence — Stages 1 and 2

Stage 1 runs its checks on the signed physical iPhone build. Stage 2 repeats the baseline and completes the expanded checks on both iPhone and Android. Tests use the explicitly allowed POC accounts. Save redacted results and request IDs, never session credentials. Creator configuration, OTA updates, and store submission are separate later-stage gates.

| Scenario | Required result | Stage |
| --- | --- | --- |
| Existing-account password/Google launch; OAuth cancellation | Branded sign-in, successful return or usable retry, no embedded provider OAuth | 1 |
| Native user A, WebView user B | B's content never appears; completion and tool data belong to A | 1 |
| Tool call | Successful JSON-RPC result with the expected user's saved chat; a non-401 alone does not pass | 1 |
| Cold start | Valid native session restores with a checked WebView session and no chooser or redirect loop | 1 |
| Expired/reused ticket, invalid bearer, substituted app/destination | Rejected without unintended sessions or redirects | 1 |
| Online native sign-out | Web content hides, local credentials clear, completed linked sessions and native session are revoked | 1 |
| Slow network, interrupted redirect | Bounded splash and useful retry; no stale-user content; any orphan-session gap is recorded | 1; cleanup completed in 2 |
| Native OAuth callback | Returns to the intended install without a recursive launch loop | 1 |
| Resume and WebView process death | Revalidates the source session and recovers lost cookies without loops on both platforms | 2 |
| Revoked session, account switch, in-page sign-out | Content hides promptly and identity/revocation behavior remains correct | 2 |
| Offline sign-out and abandoned redemption | Local state clears; remote revocation retries and orphan-session cleanup complete when connectivity returns | 2 |
| Malicious URL/bridge message, wrong completion ID | Navigation/message rejected on both platforms without ticket disclosure or false completion | 2; automated baseline covered in 1 |
| Verified content links | Correct content after sign-in; web fallback works; authentication paths are excluded from app-link capture | 2 |

## Public release gate — Stage 5

Creator-owned accounts address publisher ownership, not guaranteed approval. A website wrapper still faces minimum-functionality review. Before public submission, demonstrate useful mobile functionality: native share-to-vault capture is the proposed first feature, with a verified save/retrieve flow. Notifications are optional.

Document account deletion, privacy/SDK data disclosures, review access/demo credentials, accessibility, and login-provider requirements including whether Sign in with Apple applies. Decide payment/subscription behavior for each target storefront before enabling payment links; external links are not automatically permitted. Complete corresponding Google Play declarations and testing requirements. Recheck current store policies at submission time.

## Later product work

- Remove visible Agentsyx platform chrome from the ChatVault frame during Stage 2.
- Deliver share-to-vault in Stage 5; notifications remain optional. Payment behavior follows the storefront decision above.
- Extend the proven creator workflow to another separately installed app after the ChatVault stages pass.

## References

- [Clerk Platform API: native settings and native application registration; access currently private beta](https://clerk.com/docs/reference/platform-api)
- [Clerk callback URL provisioning through the Backend API](https://clerk.com/docs/reference/backend/redirect-urls/create-redirect-url)

- [Clerk sign-in tokens and explicit expiry](https://clerk.com/docs/reference/backend/sign-in-tokens/create-sign-in-token)
- [Expo update matching and delivery](https://docs.expo.dev/eas-update/how-it-works/)
- [Expo internal distribution](https://docs.expo.dev/build/internal-distribution/)
- [Expo submission workflow](https://docs.expo.dev/build/automate-submissions/)
- [Universal and app links](https://expo.dev/blog/universal-and-app-links)
- [Apple review guidelines](https://developer.apple.com/app-store/review/guidelines/)
- [Apple app identity restrictions](https://developer.apple.com/help/app-store-connect/reference/app-information/app-information)

References inform this design; they do not establish that the mobile handoff or store acceptance has been verified.


Device follow-up: the user reports opening ChatVault launches Safari, which shows anonymous content. The saved Metro log has not advanced since the earlier CSP failure, so the current launch path is unverified. Inspection found that `onOpenWindow` sent even same-origin ChatVault popups to Safari. The local shell now keeps those in the authenticated WebView and logs fixed navigation decisions plus redacted origin/path for external launches. Reload/reconnect the installed development client to the current logged Metro session before drawing conclusions about handoff success. Safari anonymous content is not evidence of a successful authenticated in-app vault session.

Verified device checkpoint: the logged attempt reached satellite `bridge-ready` for completion and `handoff-complete`, then loaded the vault root. The next top-level request was the exact satellite Clerk `/v1/client/handshake`; content-stage navigation treated it as external and opened Safari. This identifies the observed Safari launch (the earlier same-origin popup flaw was separate). The local policy now preserves explicitly configured exact handshake routes inside the WebView in both handoff and content stages. Regression assertions cover both approved Clerk hosts after completion and ensure other paths/hosts remain external. Repeat device validation after a JavaScript reload; correct-user vault content remains unverified.

### Successful iPhone flow — November 22, 2026

After reloading the content-stage navigation correction, the user confirmed “everything worked!” on the installed ChatVault iPhone app. Record this as user-confirmed success of the previously failing login-to-vault experience, supported by the preceding logged `handoff-complete`. Both the initial handoff and the vault page’s later exact Clerk handshake must remain in the same WebView cookie store. Safari must not receive those authentication navigations.

The backend release trail is #1079 → #1080 (initial handoff), #1081 → #1082 (constructor-time satellite settings), and #1083 → #1084 (satellite API CSP). The local mobile shell additionally includes the exact primary/satellite handshake exceptions, content-stage handshake handling, same-origin popup handling, and redacted diagnostics. These mobile JavaScript/configuration changes ran through Metro on the installed development client; they are not evidence of a newly built standalone binary or a store release.

Remaining Stage 1 acceptance: explicitly verify correct-account saved-chat/tool data, cold start after terminating the app, online sign-out with linked-session revocation, and stale/replayed/wrong-user rejection on device. The user’s overall success report does not independently prove these individual checks. Keep the private mobile allowlist until acceptance is recorded; existing web/MCP clients remain outside that allowlist. Preserve the working configuration and capture source revision/configuration hash and device/OS with the acceptance evidence before creating a reproducible follow-up build. Stage 1 is not yet marked complete.

### App-switch performance correction — local device validation pending

The original AppState handler destroyed the WebView on every inactive/background transition and incremented the handoff attempt on every return. This deliberately conservative implementation repeated cookie clearing, ticket issuance, redirects, and page loading even for brief app switches, causing a dark loading screen and losing page state.

The local shell now preserves a completed authenticated WebView and its navigation state across app switches, covers private content while inactive, and refreshes the native Clerk token on return without changing the WebView key or cookies. Missing native sessions or refresh failures hide/unmount content and require recovery; generation checks discard stale refresh results after sign-out/restart. Existing web/server Clerk authorization remains in effect: this is not a new server-side source/linked-session binding check on every resume. Cold start, native identity change, WebView process loss, and interrupted handoff still create a fresh handoff. This replaces the earlier every-resume full-handoff behavior; explicitly test remote revocation and offline resume during hardening.

Device acceptance: after reloading JavaScript once, switch to another app and back, verify the same page/scroll/chat stays visible without another `handoff-start`, and confirm `resume-webview-preserved` / `resume-session-refreshed` diagnostics. Also test backgrounding during handoff, sign-out/account changes, and WebView process loss. No native rebuild or production deployment is needed for this local change.

### Functional iPhone acceptance confirmed — November 22, 2026

The user explicitly verified correct saved chats, switching to another app and returning without the prior reload problem, closing/reopening the app, and sign-out behavior. Combined with the successful native login and logged authenticated handoff, the functional iPhone POC is validated on the installed development client. Closing/reopening was tested in the current Metro-backed development setup; this does not establish standalone/offline launch behavior.

| Functional check | Evidence/status |
| --- | --- |
| Native login and authenticated in-app vault | User-confirmed working; logged handoff completion |
| Correct account’s saved chats | User-confirmed correct |
| App switching without full WebView reload | User-confirmed working after resume correction |
| Close and reopen | User-confirmed working in current development setup |
| Sign-out behavior | User-confirmed working |

Do not conflate observed sign-out UI/access behavior with independent confirmation that the backend revoked every linked Clerk session. Remaining security closure evidence: inspect source/linked-session revocation and verify stale/replayed/wrong-user rejection on device. Mocked regression tests cover these boundaries but are not physical-device proof. The earlier Stage 1 security exit criteria remain outstanding until this evidence is recorded; do not broaden the mobile allowlist or describe the implementation as production hardened on the basis of functional acceptance alone.

No further functional debugging is currently reported. Creator onboarding automation, Android validation, lifecycle hardening, reproducible standalone distribution, and public store release remain later-stage work. Preserve the known-working local shell changes and configuration in the next reproducible checkpoint/build.

Revocation acceptance update: the user explicitly reports revocation passed. Record this as user-confirmed revocation success, superseding the earlier pending status. Live stale/replayed/wrong-user rejection remains pending; these checks need a controlled developer harness rather than asking the user to copy tickets, cookies, or tokens. Keep mocked test evidence distinct from live backend/device evidence.

### Stage 1 closure — user-approved scope

On November 22, 2026, the user explicitly requested skipping the remaining live expired/stale, replayed, and wrong-user handoff checks. These are **skipped, not passed**. This supersedes earlier statements making those live checks blockers to POC closure. Their mocked automated coverage remains valid but is not live/device evidence.

Stage 1 is complete within this approved scope: native login, authenticated in-app vault, correct saved chats, app-switch preservation, closing/reopening, sign-out, and revocation were user-confirmed. Retain the live negative security checks in Stage 2 before broader rollout; POC completion does not establish production hardening or standalone/store-release readiness. No allowlist expansion, new deployment, or store submission is authorized by skipping these checks.

### Stage 2 update delivery setup — November 24, 2026

User authorized EAS Update configuration following POC closure. Installed and exactly pinned SDK 54-compatible `expo-updates` 29.0.20; React 19.1.0, React Native 0.81.5, and the existing Clerk Core 2 pins remain unchanged. The current `preview` profile remains a Metro development client. New `staging` (internal standalone) and `production` (store) profiles use separate same-named EAS update channels. Both use the EAS `production` environment and existing ChatVault backend; channels separate delivery, not backend data or mobile access authorization. No App Store submission or OTA group has been published.

Verified EAS account/project: `@nicholasdickey/chat-vault`, project `20873229-109c-4703-b65e-b9f2759a12be`. Created staging channel `01a20e8c-4134-7953-b7b7-e00cb2f2bfb3` and production channel `01a20e8c-4b82-7e15-9d8a-08be3c039180`, each mapped to its own branch. Update endpoint is derived from this snapshot’s EAS project UUID; other Creator apps require their own project/snapshot. The app uses fingerprint runtime compatibility, launch-time background update checks, and zero launch wait for downloads. Native channel overrides are not used. Conflicting snapshot/environment Clerk publishable keys fail configuration loading before a build/update can ship.

Local verification: native iOS configuration introspection confirms `EXUpdatesEnabled`, the correct project URL, fingerprint runtime, launch checks, and zero launch wait. TypeScript and 14 tests pass, including release-profile separation, runtime/update configuration, existing React renderer compatibility, environment/upload exclusion, and rejection of conflicting publishable keys. The iOS JavaScript bundle exports successfully (2.62 MB). Archive inspection verified 24 files with required snapshot/config/lockfile, no environment files, dependencies, or logs. Staging and production iOS fingerprints match: `d5b422cdca31aac1e7d7fa07b9b44bca91caa4c7`. This is local compatibility evidence, not cloud-native compilation or OTA delivery proof.

The existing installed POC binary predates `expo-updates` and cannot gain this native capability through a JavaScript update. Internal standalone [staging iOS build `15c2073b-786e-4648-b249-282a12d3ffa8`](https://expo.dev/accounts/nicholasdickey/projects/chat-vault/builds/15c2073b-786e-4648-b249-282a12d3ffa8) was uploaded using the existing ChatVault project and Codistics, LLC ad hoc signing credentials. The staging build FINISHED successfully on November 24, 2026 at 11:22 AM CST. EAS runtime matches the local fingerprint (`d5b422cdca31aac1e7d7fa07b9b44bca91caa4c7`), update channel is `staging`, distribution is internal, version is `0.1.0`, and build number is `1`. Native prebuild, CocoaPods, Expo Updates configuration, eager bundling, Xcode compilation/signing, and artifact upload completed. Installation and actual OTA/rollback tests remain pending. Metro was intentionally paused before dependency installation to avoid watcher corruption and restarted afterward with file logging. EAS also reported that the store export-compliance declaration is unset; resolve that before TestFlight/App Store release rather than asserting an unreviewed encryption declaration.

[UPDATES.md](../mobile-shell/UPDATES.md) defines the build matrix, staging publication, republishing the exact tested group to production with a small rollout, guided rollback to a known-good/embedded bundle, and acceptance evidence. Remaining gates: install a successful standalone staging build and test without Metro, publish/download/apply a harmless staging update, perform a staging rollback drill, and verify compatible production binary/runtime before any production promotion. Channel creation/configuration must not be reported as successful update delivery or rollback. Store policy review, broader hardening, and Stage 1’s explicitly skipped live negative security checks remain in the backlog. This early update setup implements part of the later release-automation design without claiming Creator onboarding automation is complete.

Standalone build handoff: staging iOS build `15c2073b-786e-4648-b249-282a12d3ffa8` is ready to install. Its native identifiers match the existing ChatVault POC, so installation replaces the development client on that phone. Metro was restored after installation checks and is now stopped again for the standalone-device test. No staging OTA group, production update, or rollback directive has been published; obtain device baseline confirmation before the first staging update/rollback drill.

### Standalone sign-in diagnosis — November 24, 2026

The user installed the standalone staging app but reported the generic “Sign-in did not finish. Check your details and retry” message. This is not yet a successful standalone baseline. The existing sign-in catch block hides all provider/native errors, so neither credential failure nor a native/runtime defect is established. The staging snapshot still targets `clerk.agentsyx.com` and `com.genisent.chatvault`; no production environment change was made.

A staging-only JavaScript diagnostic adds a constrained provider machine-code/HTTP-status reference and identifies storage, password, Google, or activation phase. Raw messages, identifiers, credentials, and request metadata are not displayed or logged. TypeScript and 16 tests pass, including redaction and malformed-code rejection. Its iOS fingerprint matches the installed binary (`d5b422cdca31aac1e7d7fa07b9b44bca91caa4c7`). Staging iOS OTA group `e28d82b2-1bc9-4da0-8b6e-314c96ccf785` (update `01a20f09-2f22-748f-8aa4-a24abeae864d`) was published successfully on November 24, 2026 at 1:29 PM CST with the expected runtime. It provides the actual failure reference; this is diagnostic work, not a confirmed sign-in fix or a production update. Device download/application and sign-in recovery remain pending.

### Standalone staging and first OTA confirmed — November 24, 2026

The user received `password/form_password_incorrect/422` after applying diagnostic staging OTA group `e28d82b2-1bc9-4da0-8b6e-314c96ccf785`, proving the updated error handler reached the installed app. Clerk rejected the submitted password; this evidence did not indicate a native build or handoff configuration defect. After the credential issue was addressed, the user confirmed “ok, it works.” Record standalone staging sign-in as user-confirmed working and first staging OTA download/application as confirmed through its new diagnostic behavior. Metro remained stopped during this standalone test. This supersedes the earlier pending/failed standalone sign-in checkpoint.

Remaining update-delivery acceptance: staging rollback drill and recovery verification, followed by a compatible production binary and tested promotion when production release is authorized. No rollback was executed, no production OTA group was published, and no App Store submission occurred. The rest of Stage 2 hardening and its deferred live negative security checks remain open.

### Staging rollback drill started — November 24, 2026

User authorized the rollback drill. Verified `@nicholasdickey/chat-vault` / `20873229-109c-4703-b65e-b9f2759a12be`, then published an iOS rollback-to-embedded directive to **staging only**, runtime `d5b422cdca31aac1e7d7fa07b9b44bca91caa4c7`. EAS confirmed `isRollBackToEmbedded: true`; group `fbd4fb3a-7c9c-487e-9c96-88013f7e67f3`, update/directive `01a20f10-162b-7d4f-b9ab-c524dcff3d87`, published at 1:37 PM CST. Production was not targeted.

Device confirmation is pending: download/apply on relaunch, then verify the embedded handler’s generic sign-in failure text lacks the OTA-added `Reference:` line. A single intentionally incorrect-password attempt can distinguish these versions; afterward verify normal sign-in using the correct credential. Do not collect the password or induce repeated failed attempts. Restore the exact previously tested staging group `e28d82b2-1bc9-4da0-8b6e-314c96ccf785` to staging only **after** the user confirms embedded behavior, so the recovery publication does not race the device rollback test. Record recovery group and phone confirmation separately. A published directive alone is not a passed rollback drill.

### Embedded rollback confirmed; staging recovery published — November 24, 2026

The user confirmed the embedded-bundle rollback check, including the version-discriminating generic error without the diagnostic reference. Record rollback-to-embedded on the standalone iPhone as user-confirmed passed. Then republished the exact tested diagnostic group `e28d82b2-1bc9-4da0-8b6e-314c96ccf785` to **staging iOS only**, producing recovery group `f67abd79-1480-4d63-b377-ac2c93f38314` / update `01a20f14-863a-792a-8520-397eb1991faf` at 1:42 PM CST. Remote readback confirms branch `staging`, expected runtime `d5b422cdca31aac1e7d7fa07b9b44bca91caa4c7`, and `isRollBackToEmbedded: false`. No production publication occurred. Phone confirmation that the restored reference-bearing handler applies and normal sign-in still works remains pending.

### Recovery verification follow-up — November 28, 2026

The user reports no diagnostic reference after the recovery publication, then confirms the displayed text is the original embedded generic sign-in error. They also report a separate footer: local sign-out succeeded but remote session revocation could not be confirmed. Do not mark the November 24 recovery as device-verified, and do not carry the earlier successful revocation test forward as proof of this later sign-out attempt.

Remote inspection confirms staging still points to recovery group `f67abd79-1480-4d63-b377-ac2c93f38314`; the update endpoint serves its iOS manifest for the expected fingerprint. That proves server selection, not device download/launch. The sign-in form does not dismiss the keyboard before submission and places inline errors below its buttons; errors may be obscured, but this is a hypothesis, not a proven cause. A new staging-only diagnostic dismisses the keyboard, displays failures in a native alert, labels connecting state, and adds an App information button showing native version, channel, embedded/downloaded bundle, update ID, and runtime. It also reports a canceled/empty Google flow rather than silently returning. TypeScript and the existing 16 tests pass; the new native UI behavior awaits phone validation. The runtime fingerprint is unchanged. Publication is in progress.

Use an actual iOS force-quit (swipe the app card away), not ordinary app switching, for launch-time OTA checks: warm resume intentionally preserves the WebView and does not necessarily trigger native startup update checks. App information removes the need to provoke password errors simply to identify the loaded bundle. Separately investigate the reported unconfirmed remote revocation; local lock/cache clearing does not independently establish server-side revocation.

### Working checkpoint, separate installs, and splash redesign — November 28, 2026

User authorized a reproducible checkpoint, separate development/staging installs, a splash redesign, and preparation for a physical Android phone. Working source was committed locally as `d14a4e0` (only mobile shell, plan, and EAS upload policy). A private ignored archive under `mobile-shell/.checkpoints/2026-11-28-working-ios-poc.tar.gz` includes that source plus the non-secret app snapshot; SHA256 `fc8673db278b2ccac41222aafe4cece1581afc0d0b665b39e1c1943c59630fbe`. Dependencies, environment files, logs, and signing secrets are excluded. Unrelated tutorial files and monorepo changes were not staged or published.

Development now resolves from `APP_VARIANT=development` to “ChatVault Dev”, `com.genisent.chatvault.dev` on both platforms, and `chatvault-spike-dev` callbacks. Staging/production retain the existing app identity and use `APP_VARIANT=production`. The snapshot is cloned rather than rewritten, extra.mobile reflects the selected native identity, and unknown variants fail. `npm start` selects development; the existing `preview` profile remains a development alias. Release builds disable the generated Expo dev-client scheme to prevent Metro links opening staging. Backend identity, domain, and mobile-user allowlist are unchanged. Provider/native callback setup for the new development identity is not assumed verified.

Dedicated transparent splash assets replace the install-icon tile: iOS has a vault mark/ChatVault/Genisent lockup, Android uses the centered mark for system splash constraints, and React loading uses the matching lockup with progress text. No artificial delay was added, and app-switch WebView preservation remains intact. SVG sources and `npm run assets:splash` regenerate the raster assets. [Visual preview](chatvault-splash-preview.png). Native splash/identity changes require new builds and yield new runtime fingerprints; old installed runtimes must not receive forced incompatible updates.

Validation: TypeScript and 18 tests pass, including private checkpoint upload exclusion, transparent splash corners/dimensions, native identity/scheme isolation, consistent runtime snapshot, release/development scheme registration, and prior auth/navigation/redaction boundaries. iOS and Android JS exports pass; native configuration inspection confirms the splash plugin settings. Transparent PNG metadata is verified (mark 1024×1024, lockup 1200×900). Physical native splash rendering and Android auth are pending. React review covered standalone component structure, image accessibility, loading-state labels, and retaining WebView lifecycle behavior.

Builds queued using remote EAS credentials:

| Target | EAS build | Runtime | Status at preparation |
| --- | --- | --- | --- |
| Android staging APK | `95e9714a-8c7a-46a3-ac9d-8c7a247c0600` | `f80a6c38dec57814b1bd1c905fe740a9e386e73d` | Queued; device test pending |
| iPhone staging, refreshed splash | `2353e507-ad4d-4664-bfab-1f027652a944` | `15488ba9bb1d92024b3b7d8cc01819f8b3017da4` | Queued; replaces the older staging install |
| Android development APK | `a4bed07e-44d8-4142-920e-f4aa8ad1a9ab` | `eefdf14b049783fb44e87c84248210f1283e2812` | Queued; Metro-based separate install |
| iPhone development | Signing requires a fresh local Apple login | Computed locally `4385e1744e83058049ce7ede220296933c5337ce` | Existing Apple session expired; user completing local login/build command |

Android signing keystores were generated and retained by EAS; no credentials were added to source. The Apple CLI asked whether the app uses only standard/exempt encryption. Reviewed shell functionality uses system HTTPS/SecureStore and standard authentication rather than custom data encryption, consistent with [Apple guidance](https://developer.apple.com/documentation/security/complying-with-encryption-export-regulations) and [Expo SecureStore guidance](https://docs.expo.dev/versions/latest/sdk/securestore/); answered yes for the internal development setup. Dynamic config was not automatically rewritten; formal store export-compliance metadata remains a separate release item. No App Store/Google Play submission or production web/OTA deployment occurred in this work.

Forward-looking rollback tests must use App information’s embedded/downloaded flag and actual update ID: the new binary embeds the diagnostic handler, so the presence of a Reference line no longer distinguishes its embedded bundle from OTA. The earlier password-error marker drill only applied to the November 24 binary.

### Splash/variant build results — November 28, 2026

Implementation checkpoint: local source commit `d593d3a627b224ce7b17b65a9f6297969120adb4`. A second private source/config archive is retained at `mobile-shell/.checkpoints/2026-11-28-splash-and-variants.tar.gz`, SHA256 `67b2b1795036111b04d4bccfa3badf9172364f321671deb78f5e4d90945f5e49`, with a source SHA256 manifest. No signing credentials or environment files were included; neither local commit was pushed to a remote repository.

EAS reports **FINISHED** for all three queued builds:

- [Android staging APK](https://expo.dev/accounts/nicholasdickey/projects/chat-vault/builds/95e9714a-8c7a-46a3-ac9d-8c7a247c0600): standalone, base ChatVault identity, new splash/runtime.
- [iPhone staging](https://expo.dev/accounts/nicholasdickey/projects/chat-vault/builds/2353e507-ad4d-4664-bfab-1f027652a944): standalone, replaces the earlier staging app, new splash/runtime.
- [Android development APK](https://expo.dev/accounts/nicholasdickey/projects/chat-vault/builds/a4bed07e-44d8-4142-920e-f4aa8ad1a9ab): separate `.dev` install for Metro.

Native compilation, signing, and artifact upload succeeded. Actual splash rendering, coexistence on the physical Android phone, Android login-to-vault/cookie identity, lifecycle recovery, and sign-out/revocation remain device checks. The user completed local Apple authentication/signing setup: [iPhone development build `9710677f-e95b-42d5-9999-d6d6afa61dc2`](https://expo.dev/accounts/nicholasdickey/projects/chat-vault/builds/9710677f-e95b-42d5-9999-d6d6afa61dc2) is now compiling for `com.genisent.chatvault.dev`. Final artifact and physical coexistence checks remain pending. No public store or production web/OTA release occurred.

Final native-build checkpoint: [iPhone Dev `9710677f-e95b-42d5-9999-d6d6afa61dc2`](https://expo.dev/accounts/nicholasdickey/projects/chat-vault/builds/9710677f-e95b-42d5-9999-d6d6afa61dc2) also **FINISHED**, signed for `com.genisent.chatvault.dev` with runtime `4385e1744e83058049ce7ede220296933c5337ce`. All four requested native artifacts are now available: standalone staging and separate Metro development clients for iPhone and Android. The Apple-login dependency is resolved. Assess the native splash in a staging build, not Expo’s development launcher. Device coexistence, actual splash appearance, Android authentication/lifecycle behavior, and development callback/provider registration remain explicit physical-device checks; build completion alone does not prove these.
