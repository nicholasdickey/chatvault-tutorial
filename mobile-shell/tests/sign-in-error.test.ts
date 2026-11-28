import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { describeSignInError } from "../src/sign-in-error.ts";

describe("redacted standalone sign-in errors", () => {
  it("keeps provider code/status without raw request details", () => {
    const result = describeSignInError({ status: 422, errors: [{ code: "form_password_incorrect", message: "secret-password", meta: { identifier: "private@example.com" } }] }, "password");
    assert.equal(result.reference, "password/form_password_incorrect/422");
    assert.match(result.message, /email or password/);
    assert.doesNotMatch(JSON.stringify(result), /secret-password|private@example/);
  });
  it("handles native storage failures and rejects credential-like codes", () => {
    assert.equal(describeSignInError(new Error("secret keychain contents"), "storage").code, "secure_storage_unavailable");
    for (const code of ["Bearer secret", "private@example.com", "https://clerk.example.com?token=secret", "x".repeat(200)]) {
      const result = describeSignInError({ code, status: 200, message: "secret" }, "google");
      assert.equal(result.code, "unknown");
      assert.equal(result.status, null);
      assert.doesNotMatch(JSON.stringify(result), /secret/);
    }
    assert.equal(describeSignInError(null, "activate").reference, "activate/unknown/no_status");
  });
});
