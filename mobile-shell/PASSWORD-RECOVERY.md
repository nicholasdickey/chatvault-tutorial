# Native password recovery

Implemented December 8, 2026. Real phone acceptance remains pending.

The sign-in form offers **Forgot password?**. Recovery requests an email reset code, verifies it, then asks for a new password and confirmation. Password fields have independent visibility controls. Google/Microsoft users are directed to their usual provider for provider-password recovery.

## SDK protocol and session handling

Uses installed Clerk Expo Core 2 APIs: `signIn.create({ strategy: "reset_password_email_code", identifier })` requests the code; `attemptFirstFactor` verifies the code without changing the password; `resetPassword` performs the mutation. It never creates a user. Session activation requires an acknowledged password update, complete SDK status, and a session ID. Activation retry does not repeat the password mutation.

“Sign out other devices and browsers” defaults on and explicitly controls Clerk's `signOutOfOtherSessions`. Connector access tokens have separate management; this checkbox does not claim to revoke every connector credential.

Accounts requiring MFA must finish their server-required second factor. Supported methods are authenticator, backup code, and explicitly requested SMS. Unknown methods do not bypass verification.

Pending recovery attempts can resume when Clerk preserves them. Passwords and codes are not persisted by this UI. After process death during MFA, the app cannot prove that this component acknowledged a password update; it directs the user back to sign-in/recovery rather than activating on uncertain state. Full interruption acceptance remains open.

## Validation

- TypeScript check and 54 native tests passed.
- Actual component browser fixtures with a mocked SDK passed: request/verify/reset sequence, invalid code, mismatched passwords, MFA gate, activation failure/retry without a second mutation, pending attempt resume, and light/dark/narrow layouts.
- Fixtures do not establish inbox delivery, native keyboard behavior, or fresh-install acceptance.
- Pending: real Dev recovery and new-password sign-in, iOS/Android staging recovery, and required-MFA accounts.

Logs contain event names and sanitized error references, without passwords, codes, or email addresses.
