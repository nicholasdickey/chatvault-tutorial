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
