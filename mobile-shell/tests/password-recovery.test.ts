import assert from "node:assert/strict";
import { test } from "node:test";
import { activateRecoveredSession, canResumePasswordRecovery, describeRecoveryError, recoveryFactors, requestPasswordReset, submitNewPassword, verifyPasswordResetCode, type RecoveryAttempt } from "../src/password-recovery.ts";
const pending: RecoveryAttempt = { status: "needs_first_factor", identifier: "user@example.test", createdSessionId: null, firstFactorVerification: { strategy: "reset_password_email_code", status: "unverified" }, supportedSecondFactors: [] };
test("email reset requests the SDK reset strategy, never registration or password mutation", async () => {
  const calls: unknown[] = [];
  const client = { create: async (p: unknown) => { calls.push(p); return pending; }, attemptFirstFactor: async () => { assert.fail(); return pending; }, resetPassword: async () => { assert.fail(); return pending; } };
  assert.equal(await requestPasswordReset(client, " user@example.test "), pending);
  assert.deepEqual(calls, [{ strategy: "reset_password_email_code", identifier: "user@example.test" }]);
});
test("code verification sends only the code; no new password before server verification", async () => {
  const calls: unknown[] = [];
  const client = { create: async () => pending, attemptFirstFactor: async (p: unknown) => { calls.push(p); return { ...pending, status: "needs_new_password" }; }, resetPassword: async () => pending };
  assert.equal((await verifyPasswordResetCode(client, " 123456 ")).status, "needs_new_password");
  assert.deepEqual(calls, [{ strategy: "reset_password_email_code", code: "123456" }]);
});
test("new-password mutation requires the SDK needs_new_password state and honors session choice", async () => {
  const calls: unknown[] = [];
  const client = { create: async () => pending, attemptFirstFactor: async () => pending, resetPassword: async (p: unknown) => { calls.push(p); return { ...pending, status: "complete", createdSessionId: "session_test" }; } };
  await assert.rejects(() => submitNewPassword(client, pending, "new-test-password", true));
  assert.equal(calls.length, 0);
  await submitNewPassword(client, { ...pending, status: "needs_new_password" }, "new-test-password", true);
  await submitNewPassword(client, { ...pending, status: "needs_new_password" }, "new-test-password", false);
  assert.deepEqual(calls, [{ password: "new-test-password", signOutOfOtherSessions: true }, { password: "new-test-password", signOutOfOtherSessions: false }]);
});
test("activation requires a successful password mutation and complete session; MFA cannot be skipped", async () => {
  const calls: unknown[] = [];
  const activate = async (p: unknown) => { calls.push(p); };
  for (const state of [pending, { ...pending, status: "needs_new_password" }, { ...pending, status: "needs_second_factor", createdSessionId: "session_pending" }, { ...pending, status: "complete" }]) assert.equal(await activateRecoveredSession(state, true, activate), false);
  const complete = { ...pending, status: "complete", createdSessionId: "session_test" };
  assert.equal(await activateRecoveredSession(complete, false, activate), false);
  assert.deepEqual(calls, []);
  assert.equal(await activateRecoveredSession(complete, true, activate), true);
  assert.deepEqual(calls, [{ session: "session_test" }]);
  await assert.rejects(() => activateRecoveredSession(complete, true, async () => { throw new Error("offline"); }), /offline/);
});
test("recovery resumes only a pending reset attempt for the chosen identifier", () => {
  assert.equal(canResumePasswordRecovery(pending), true);
  assert.equal(canResumePasswordRecovery(pending, "USER@example.test"), true);
  assert.equal(canResumePasswordRecovery(pending, "other@example.test"), false);
  assert.equal(canResumePasswordRecovery({ ...pending, firstFactorVerification: { strategy: "password", status: "verified" } }), false);
  assert.equal(canResumePasswordRecovery({ ...pending, status: "complete" }), false);
});
test("only recognized factors with server-provided phone identifiers can be selected", () => {
  assert.deepEqual(recoveryFactors({ ...pending, supportedSecondFactors: [{ strategy: "unknown" }, { strategy: "phone_code" }, { strategy: "totp" }, { strategy: "backup_code" }, { strategy: "phone_code", phoneNumberId: "phone_test", safeIdentifier: "***12" }] }), [{ strategy: "totp" }, { strategy: "backup_code" }, { strategy: "phone_code", phoneNumberId: "phone_test", safeIdentifier: "***12" }]);
});
test("recovery errors never echo submitted identifiers, passwords or codes", () => {
  const result = describeRecoveryError({ status: 422, errors: [{ code: "form_code_incorrect", message: "private@example.test password code123456" }] }, "code");
  assert.match(result.message, /not accepted/); assert.equal(result.reference, "recovery_code/form_code_incorrect/422");
  assert.ok(!JSON.stringify(result).includes("private"));
  assert.match(describeRecoveryError({ status: 429 }, "request").message, /Wait/);
  assert.match(describeRecoveryError({ errors: [{ code: "form_password_pwned" }] }, "password").message, /stronger/);
  assert.equal(describeRecoveryError({ errors: [{ code: "private@example.test" }] }, "request").code, "unknown");
});
