import { describeSignUpError } from "./sign-up.ts";

export interface RecoveryAttempt {
  status: string | null;
  identifier: string | null;
  createdSessionId: string | null;
  firstFactorVerification: { strategy: string | null; status: string | null };
  supportedSecondFactors: Array<{ strategy: string; phoneNumberId?: string; safeIdentifier?: string }> | null;
}
export interface RecoveryClient {
  create(params: { strategy: "reset_password_email_code"; identifier: string }): Promise<RecoveryAttempt>;
  attemptFirstFactor(params: { strategy: "reset_password_email_code"; code: string }): Promise<RecoveryAttempt>;
  resetPassword(params: { password: string; signOutOfOtherSessions: boolean }): Promise<RecoveryAttempt>;
}
export function canResumePasswordRecovery(attempt: RecoveryAttempt, email = "") {
  return attempt.firstFactorVerification.strategy === "reset_password_email_code"
    && ["needs_first_factor", "needs_new_password", "needs_second_factor"].includes(attempt.status || "")
    && (!email.trim() || attempt.identifier?.toLowerCase() === email.trim().toLowerCase());
}
/** In this SDK, SignIn.create with the reset strategy requests the email code.
 * It starts a recovery attempt; it never registers another user. */
export async function requestPasswordReset(client: RecoveryClient, email: string) {
  return client.create({ strategy: "reset_password_email_code", identifier: email.trim() });
}
export async function verifyPasswordResetCode(client: RecoveryClient, code: string) {
  return client.attemptFirstFactor({ strategy: "reset_password_email_code", code: code.trim() });
}
export async function submitNewPassword(client: RecoveryClient, attempt: RecoveryAttempt, password: string, signOutOfOtherSessions: boolean) {
  if (attempt.status !== "needs_new_password") throw { code: "recovery_state_invalid" };
  return client.resetPassword({ password, signOutOfOtherSessions });
}
/** Completion is authoritative in the SDK; do not infer it from an email request
 * or optional factor metadata. The password mutation must also have succeeded. */
export async function activateRecoveredSession(attempt: RecoveryAttempt, passwordAccepted: boolean, activate: (params: { session: string }) => Promise<unknown>) {
  if (!passwordAccepted || attempt.status !== "complete" || !attempt.createdSessionId) return false;
  await activate({ session: attempt.createdSessionId });
  return true;
}
export type RecoveryPhase = "storage" | "request" | "code" | "password" | "mfa" | "activate";
export function describeRecoveryError(error: unknown, phase: RecoveryPhase) {
  const safe = describeSignUpError(error, "create");
  const weak = ["form_password_pwned", "form_password_not_strong_enough", "form_password_length_too_short", "form_password_validation_failed"].includes(safe.code);
  const message = phase === "storage" ? "The phone could not access secure sign-in storage. Retry when it is unlocked."
    : safe.status === 429 ? "Too many attempts. Wait a moment before trying again."
    : ["form_code_incorrect", "verification_failed"].includes(safe.code) ? "That code was not accepted. Check it and retry, or request a new code."
    : ["verification_expired", "verification_code_expired", "form_code_expired"].includes(safe.code) ? "That code has expired. Request a new code."
    : weak ? "Choose a stronger, unique password. That password was not accepted."
    : phase === "request" ? "We couldn’t confirm the reset-code request. Check the email address and your inbox, or use your usual sign-in provider."
    : phase === "activate" ? "The password update succeeded, but sign-in did not finish. Retry or sign in with your new password."
    : safe.code === "recovery_state_invalid" ? "Verify the reset code before setting a new password. Start recovery again if the attempt expired."
    : "Password recovery did not finish. Check your connection and retry.";
  return { code: safe.code, status: safe.status, message, reference: `recovery_${phase}/${safe.code}/${safe.status ?? "no_status"}` };
}

export type RecoveryFactor = { strategy: "totp" } | { strategy: "backup_code" } | { strategy: "phone_code"; phoneNumberId: string; safeIdentifier: string };
export function recoveryFactors(attempt: RecoveryAttempt): RecoveryFactor[] {
  return (attempt.supportedSecondFactors || []).flatMap((factor): RecoveryFactor[] => {
    if (factor.strategy === "totp" || factor.strategy === "backup_code") return [{ strategy: factor.strategy }];
    if (factor.strategy === "phone_code" && factor.phoneNumberId) return [{ strategy: "phone_code", phoneNumberId: factor.phoneNumberId, safeIdentifier: factor.safeIdentifier || "your registered phone" }];
    return [];
  });
}
