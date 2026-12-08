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

New controller regression tests prove that code preparation is actually called after successful account creation even with unfamiliar pending metadata, is not called after rejected creation, and preserves the attempt on send failure. Activation still refuses outstanding requirements. Real device/email-delivery and final vault acceptance remain unconfirmed; no claim of inbox delivery follows from unit/browser tests.
