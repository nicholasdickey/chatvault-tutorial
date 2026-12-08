import assert from "node:assert/strict";
import { test } from "node:test";
import { activateVerifiedSignUp, describeSignUpError, signUpStep, type SignUpAttempt } from "../src/sign-up.ts";
const pending: SignUpAttempt = { status: "missing_requirements", createdSessionId: null, emailAddress: "example@example.test", hasPassword: true, missingFields: [], unverifiedFields: ["email_address"], verifications: { emailAddress: { status: "unverified" } } };
test("email registration can continue verification but never activate an unverified/incomplete account", async () => {
  assert.equal(signUpStep(pending), "verify");
  for (const attempt of [pending, { ...pending, status: "complete", createdSessionId: "session_unverified" }, { ...pending, verifications: { emailAddress: { status: "verified" } } }]) {
    let activated = false;
    assert.equal(await activateVerifiedSignUp(attempt, async () => { activated = true; }), false);
    assert.equal(activated, false);
  }
});
test("only a verified complete session is activated, and activation failures propagate", async () => {
  const complete = { ...pending, status: "complete", createdSessionId: "session_verified", unverifiedFields: [], verifications: { emailAddress: { status: "verified" } } };
  const calls: unknown[] = [];
  assert.equal(await activateVerifiedSignUp(complete, async p => { calls.push(p); }), true);
  assert.deepEqual(calls, [{ session: "session_verified" }]);
  await assert.rejects(() => activateVerifiedSignUp(complete, async () => { throw new Error("offline"); }), /offline/);
});
test("additional required fields, missing passwords and expired attempts cannot bypass account setup", () => {
  assert.equal(signUpStep({ ...pending, missingFields: ["first_name"] }), "unsupported");
  assert.equal(signUpStep({ ...pending, hasPassword: false }), "unsupported");
  assert.equal(signUpStep({ ...pending, unverifiedFields: ["email_address", "phone_number"] }), "unsupported");
  assert.equal(signUpStep({ ...pending, abandonAt: 100 }, 101), "expired");
});
test("registration errors are actionable and never expose provider payloads", () => {
  for (const [code, phrase] of [["form_identifier_exists", "already uses"], ["form_password_pwned", "stronger"], ["form_code_incorrect", "not accepted"], ["verification_expired", "expired"]]) {
    const failure = describeSignUpError({ status: 422, errors: [{ code, message: "secret@example.test password123 code123" }] }, "verify");
    assert.ok(failure.message.includes(phrase!));
    assert.ok(!JSON.stringify(failure).includes("secret@example.test"));
    assert.equal(failure.status, 422);
  }
  assert.match(describeSignUpError({ status: 429 }, "send_code").message, /Wait/);
  assert.equal(describeSignUpError({ errors: [{ code: "secret@example.test" }] }, "create").code, "unknown");
  assert.equal(describeSignUpError({ status: 200 }, "create").status, null);
});

test("email-only pending requirements can proceed to verification without activating a session", async () => {
  const attempt = { ...pending, missingFields: ["email_address"] };
  assert.equal(signUpStep(attempt), "verify");
  let activated = false;
  assert.equal(await activateVerifiedSignUp(attempt, async () => { activated = true; }), false);
  assert.equal(activated, false);
});

test("email verification can be prepared before Clerk populates the unverified field list", () => {
  assert.equal(signUpStep({ ...pending, unverifiedFields: [], verifications: { emailAddress: null } }), "verify");
  assert.equal(signUpStep({ ...pending, missingFields: ["email_address_or_phone_number"] }), "verify");
});

test("successful creation always requests email verification before interpreting other pending requirements", async () => {
  const { beginEmailRegistration } = await import("../src/sign-up.ts");
  const calls: string[] = [];
  const unknownRequirements = { ...pending, missingFields: ["protect_check"], unverifiedFields: [] };
  const result = await beginEmailRegistration({
    create: async () => { calls.push("create"); return unknownRequirements; },
    prepareEmailAddressVerification: async params => { assert.deepEqual(params, { strategy: "email_code" }); calls.push("request-code"); return pending; },
  }, { emailAddress: "example@example.test", password: "not-a-real-password" }, () => { calls.push("created"); });
  assert.deepEqual(calls, ["create", "created", "request-code"]);
  assert.equal(result.codeRequested, true);
  assert.equal(result.attempt.createdSessionId, null);
});
test("a failed code request preserves the created attempt and does not create a second account", async () => {
  const { beginEmailRegistration } = await import("../src/sign-up.ts");
  let created = 0; let preserved = false; let requested = 0;
  await assert.rejects(() => beginEmailRegistration({
    create: async () => { created++; return pending; },
    prepareEmailAddressVerification: async () => { requested++; throw new Error("offline"); },
  }, { emailAddress: "example@example.test", password: "not-a-real-password" }, () => { preserved = true; }), /offline/);
  assert.equal(created, 1); assert.equal(requested, 1); assert.equal(preserved, true);
});
test("a rejected account creation never requests an email", async () => {
  const { beginEmailRegistration } = await import("../src/sign-up.ts");
  let requested = false;
  await assert.rejects(() => beginEmailRegistration({
    create: async () => { throw new Error("duplicate"); },
    prepareEmailAddressVerification: async () => { requested = true; return pending; },
  }, { emailAddress: "example@example.test", password: "not-a-real-password" }, () => {}), /duplicate/);
  assert.equal(requested, false);
});
test("diagnostics contain only field enums and presence flags", async () => {
  const { signUpDiagnostics } = await import("../src/sign-up.ts");
  const result = signUpDiagnostics({ ...pending, emailAddress: "private@example.test", createdSessionId: "sess_private", missingFields: ["first_name", "private@example.test"] });
  assert.deepEqual(result.fields, ["first_name", "email_address"]);
  assert.ok(!JSON.stringify(result).includes("private"));
});

test("requesting a code cannot bypass additional requirements during activation", async () => {
  let activated = false;
  assert.equal(await activateVerifiedSignUp({ ...pending, status: "complete", createdSessionId: "session_test", unverifiedFields: [], missingFields: ["protect_check"], verifications: { emailAddress: { status: "verified" } } }, async () => { activated = true; }), false);
  assert.equal(activated, false);
});

test("pending-email recovery does not require optional password metadata or imply authentication", async () => {
  const { canResumeEmailRegistration } = await import("../src/sign-up.ts");
  const attempt = { ...pending, hasPassword: false };
  assert.ok(canResumeEmailRegistration(attempt));
  assert.ok(!canResumeEmailRegistration({ ...attempt, missingFields: ["password"] }));
  assert.ok(!canResumeEmailRegistration({ ...attempt, abandonAt: 1 }, 2));
  assert.equal(await activateVerifiedSignUp(attempt, async () => { assert.fail("unverified session"); }), false);
});
