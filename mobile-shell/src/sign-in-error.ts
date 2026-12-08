export type SignInPhase = "storage" | "password" | "google" | "social" | "activate";

// Provider error messages/metadata can contain submitted identifiers or request
// details. Return only a constrained machine code and HTTP status, never raw text.
export function describeSignInError(error: unknown, phase: SignInPhase) {
  const root = error && typeof error === "object" ? error as Record<string, unknown> : {};
  const first = Array.isArray(root.errors) && root.errors[0] && typeof root.errors[0] === "object"
    ? root.errors[0] as Record<string, unknown> : {};
  const candidate = first.code ?? root.code;
  const code = phase === "storage" ? "secure_storage_unavailable"
    : typeof candidate === "string" && /^[a-z][a-z_]{2,63}$/.test(candidate) ? candidate : "unknown";
  const status = typeof root.status === "number" && Number.isInteger(root.status) && root.status >= 400 && root.status <= 599
    ? root.status : null;
  const message = phase === "storage" ? "The phone could not access secure sign-in storage."
    : code === "form_password_incorrect" || code === "form_identifier_not_found"
      ? "The email or password was not accepted. Check your details and retry."
      : status === 429 ? "Too many sign-in attempts. Wait a moment before trying again."
        : "Sign-in did not finish. Please report the reference below.";
  return { code, status, message, reference: `${phase}/${code}/${status ?? "no_status"}` };
}
