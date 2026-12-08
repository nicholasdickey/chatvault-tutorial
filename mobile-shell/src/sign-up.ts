/** A session is usable only after both Clerk completion and verified email. */
export interface SignUpAttempt {
  status: string | null;
  createdSessionId: string | null;
  emailAddress: string | null;
  hasPassword: boolean;
  missingFields: string[];
  unverifiedFields: string[];
  abandonAt?: number | null;
  verifications: { emailAddress: { status: string | null } | null };
}
export function signUpStep(attempt: SignUpAttempt, now = Date.now()): "complete" | "verify" | "unsupported" | "expired" {
  if (attempt.status === "complete" && attempt.createdSessionId && attempt.missingFields.length === 0 && attempt.unverifiedFields.length === 0 && attempt.verifications.emailAddress?.status === "verified") return "complete";
  if (attempt.abandonAt && attempt.abandonAt <= now) return "expired";
  if (attempt.status === "missing_requirements" && attempt.emailAddress && attempt.hasPassword && attempt.verifications.emailAddress?.status !== "verified" && attempt.missingFields.every(field => field === "email_address" || field === "email_address_or_phone_number") && attempt.unverifiedFields.every(field => field === "email_address")) return "verify";
  return "unsupported";
}
export async function activateVerifiedSignUp(attempt: SignUpAttempt, activate: (params: { session: string }) => Promise<unknown>) {
  if (signUpStep(attempt) !== "complete" || !attempt.createdSessionId) return false;
  await activate({ session: attempt.createdSessionId });
  return true;
}
export type SignUpPhase = "storage" | "create" | "send_code" | "verify" | "activate";
export function describeSignUpError(error: unknown, phase: SignUpPhase) {
  const root = error && typeof error === "object" ? error as Record<string, unknown> : {};
  const first = Array.isArray(root.errors) && root.errors[0] && typeof root.errors[0] === "object" ? root.errors[0] as Record<string, unknown> : {};
  const candidate = first.code ?? root.code;
  const code = typeof candidate === "string" && /^[a-z][a-z_]{2,63}$/.test(candidate) ? candidate : "unknown";
  const status = typeof root.status === "number" && Number.isInteger(root.status) && root.status >= 400 && root.status <= 599 ? root.status : null;
  const message = phase === "storage" ? "The phone could not access secure account storage. Retry when the phone is unlocked."
    : status === 429 ? "Too many attempts. Wait a moment before trying again."
    : code === "form_identifier_exists" ? "An account already uses this email. Go back to sign in, or use account recovery on the website."
    : ["form_password_pwned", "form_password_not_strong_enough", "form_password_length_too_short", "form_password_validation_failed"].includes(code) ? "Choose a stronger, unique password. This password was not accepted."
    : ["form_code_incorrect", "verification_failed"].includes(code) ? "That verification code was not accepted. Check the code or request a new one."
    : ["verification_expired", "verification_code_expired"].includes(code) ? "That code has expired. Request a new verification code."
    : code === "form_param_format_invalid" ? (phase === "verify" ? "Check the verification code and retry." : "Check your email address and account details.")
    : phase === "send_code" ? "We couldn’t confirm your code request. Check your inbox, then retry below if no code arrives."
    : phase === "activate" ? "Your email is verified, but the phone could not finish signing in. Retry, or go back to sign in."
    : "Account setup did not finish. Check your connection and retry. If this continues, report the reference below.";
  return { code, status, message, reference: `signup_${phase}/${code}/${status ?? "no_status"}` };
}

export interface EmailRegistrationClient {
  create(params: { emailAddress: string; password: string }): Promise<SignUpAttempt>;
  prepareEmailAddressVerification(params: { strategy: "email_code" }): Promise<SignUpAttempt>;
}
/** Follow the SDK protocol: creation is followed by requesting the code, not by
 * guessing whether pending requirement metadata means email was already sent. */
export async function beginEmailRegistration(
  client: EmailRegistrationClient,
  params: { emailAddress: string; password: string },
  created: (attempt: SignUpAttempt) => void,
) {
  const attempt = await client.create(params);
  created(attempt);
  if (attempt.verifications.emailAddress?.status === "verified") return { attempt, codeRequested: false };
  const prepared = await client.prepareEmailAddressVerification({ strategy: "email_code" });
  return { attempt: prepared, codeRequested: true };
}
/** Only enums/presence flags are suitable for diagnostics; never identifiers or secrets. */
export function signUpDiagnostics(attempt: SignUpAttempt) {
  return {
    status: /^[a-z_]{1,40}$/.test(attempt.status || "") ? attempt.status : "unknown",
    fields: [...attempt.missingFields, ...attempt.unverifiedFields].filter(field => /^[a-z_]{1,40}$/.test(field)),
    hasPassword: attempt.hasPassword,
    emailPresent: !!attempt.emailAddress,
    emailVerified: attempt.verifications.emailAddress?.status === "verified",
    hasSession: !!attempt.createdSessionId,
  };
}

/** Display recovery is not session eligibility: let the SDK validate pending
 * email requests even if optional resource flags have not been populated. */
export function canResumeEmailRegistration(attempt: SignUpAttempt, now = Date.now()) {
  return attempt.status === "missing_requirements" && !!attempt.emailAddress && !attempt.missingFields.includes("password") && !(attempt.abandonAt && attempt.abandonAt <= now);
}
