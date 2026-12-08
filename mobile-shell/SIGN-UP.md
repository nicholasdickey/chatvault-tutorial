# Native account registration

Implemented December 8, 2026. Email/password sign-up uses the installed Core 2 Clerk Expo SDK (`useSignUp`), with no SDK/dependency or Clerk configuration migration. Reference: https://clerk.com/docs/guides/development/custom-flows/authentication/legacy/email-password .

## Customer flow

Sign in → New here? Create account → email/password/confirmation → emailed verification code → verified complete Clerk session → existing secure native-to-web handoff and platform account/entitlement initialization. Dynamic social login options remain available on the creation screen through the existing SDK SSO flow. No custom identity merge, subscription creation or vault-account mapping is added in the native client.

Wrong code, expired code, duplicate email, weak password, connection/send/activation failure and rate limiting have constrained actionable errors and non-sensitive references. A successful creation switches to verification before attempting email delivery, so a send failure can retry without recreating the account. Resend has a 30-second UI cooldown; Clerk enforces actual rate limits. Users can change email or return to sign-in. Only a complete attempt with verified email and a session ID can activate. Password/code are held in component memory only, never persisted or logged. Existing SecureStore cache is unlocked through the same boundary as sign-in.

When Clerk restores a pending attempt, the form resumes its verification step. Actual process-death/Clerk client restoration needs device acceptance; otherwise users can restart the creation flow or sign in after completing verification. An expired restored attempt restarts at account entry. Additional requirements show an in-app recovery state with Retry setup, Change email and Sign in actions. The standard email flow does not route users to a website before requesting verification. CAPTCHA/protection, verification requirements, and duplicate-identity checks are not disabled. Public production metadata currently requires email/password, uses email codes, permits public registration, and does not require names, legal consent or MFA. Future changes to these requirements require separate native flow work and acceptance.

## Validation

TypeScript and 47 native tests pass. New tests cover incomplete/unverified activation rejection, required-field/expiry handling, verified activation, failed activation and sanitized errors. Actual EmailSignUp component browser fixture uses a React Native DOM adapter and stubbed Clerk/storage: light/dark/320px layouts, mismatch prevention, create→verify, cooldown, incorrect code, verified activation callback, resumed verification, changing email, send failure/resend without recreating account, duplicate email and return to sign-in passed without browser exceptions. This is not a substitute for actual iOS/Android email delivery, keyboard/autofill, CAPTCHA behavior, process-death restoration, vault isolation or entitlement acceptance.

## Delivery and acceptance

Dev workspace source is updated; use the fixed Metro address documented in STABLE-DEV.md. Source/runtime compatibility is verified separately for staging. The earlier stable-start command changed package scripts, which Expo includes in its fingerprint; a raw update to installed staging build 3 would target a different runtime. Do not override runtime to force delivery. Build fresh staging candidates from the reviewed main revision if retaining that command, then record install URLs/build IDs and verify on phones.

Tracked in https://github.com/nicholasdickey/chatvault-tutorial/issues/274 . Registration is one increment; native password recovery and full account lifecycle acceptance remain open. Web onboarding acceptance (#275), provider-specific registration (#276) and deletion (#277) are separate release checks.


## Email request sequencing and UX correction — December 8, 2026

The user reported a website fallback and no email. Audit found a client sequencing flaw: inspecting pending requirements before calling prepareEmailAddressVerification could skip the email request entirely. The controller now follows the installed SDK’s create → prepare email code protocol directly, unless email is already verified. It records only constrained attempt state and the successful completion of the code-request API, not delivery to the recipient’s inbox. Failed/uncertain requests preserve the attempt and expose Send code/Change email; no second account creation is needed to retry sending.

UI changes: method choices before email fields, compact app identity and purpose heading, persistent input labels, eye controls, clearer destination, explicit sending/requested/uncertain states, a short code placeholder, inline actionable errors, and keyboard insets. Previous sign-out notices clear on starting a new auth action. No verification, CAPTCHA or other service requirement is disabled.

New controller regression tests prove that code preparation is actually called after successful account creation even with unfamiliar pending metadata, is not called after rejected creation, and preserves the attempt on send failure. Activation still refuses outstanding requirements. Unit/browser tests alone do not prove email delivery or vault acceptance. The subsequent Dev user confirmation is recorded below; other device/release acceptance remains open.


## Dev acceptance and staging delivery — December 8, 2026

User confirmed **“dev signup worked”** after the email-request sequencing/UI correction. Native Dev logs show `sign-up-code-requested` followed by `vault-ready`. This confirms registration completion and vault arrival for this Dev test; it does not establish fresh-install/process-death recovery, every identity/provider, or Android/staging acceptance.

Source [PR #296](https://github.com/nicholasdickey/chatvault-tutorial/pull/296), main `0cd7317eaa068fc959c01ed909babfb6e0e6ff6b`. PR/main CI `48172383308` / `48172754451` passed. TypeScript and 47 tests pass in isolated and actual Dev workspaces. iOS/Android exports contain the latest controller/UI; browser fixture interactions and light/dark/320px checks pass with stubbed Clerk/storage.

Both internal staging version 0.1.0 build 4 candidates are FINISHED. They embed the initial signup source `d8488b394797a58e62100f7b0fdfd7ab75a3c290`; apply the latest compatible OTA before testing the repaired flow (cold-open to download, close and cold-open again to apply). No arbitrary runtime override or production-channel change was used. The final store candidate must embed the accepted source at release freeze.

| Platform | Build/install page | Runtime |
| --- | --- | --- |
| iOS | https://expo.dev/accounts/nicholasdickey/projects/chat-vault/builds/67d894c9-041a-4fc1-8187-bdca4970d1b3 | `596294739c8a675842621aec3db0bb157fd6b848` |
| Android | https://expo.dev/accounts/nicholasdickey/projects/chat-vault/builds/34bffc6e-1de5-476d-99d6-8dedf058dfbc | `5c344ca59bb0793023c6ed2531707edd05d92c16` |

Latest staging OTA publication and readback:

- ios: group `42e6488b-46c6-4f8d-ba85-f5fc6a3753c2`, update `01a257b2-4a41-7a99-b6fb-de8c00254a4a`, runtime `596294739c8a675842621aec3db0bb157fd6b848`.

- android: group `c4518414-25f4-4974-a9be-377be1aebda0`, update `01a257b2-4a41-7826-8897-1c2a33874a07`, runtime `5c344ca59bb0793023c6ed2531707edd05d92c16`.

Keep issue #274 open for native password recovery and remaining account-lifecycle acceptance. Staging/Android registration, fresh account creation after this correction, process-death recovery, wrong-user/isolation and final release acceptance require their own evidence. No email values, passwords, codes, tickets or session identifiers are included in diagnostic logs.
