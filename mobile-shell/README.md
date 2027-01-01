# Chat Vault by Genisent — mobile shell

This is a private Expo development shell for the [mobile plan](../docs/chatvault-mobile-app-plan.md). It signs in natively, redeems a short-lived ticket in an isolated WebView page, and exposes ChatVault only after the server confirms the web and native identities match. The original POC uses a development client. Standalone staging/store profiles and EAS Update configuration are now available; see [UPDATES.md](UPDATES.md) for build, staging, promotion, and rollback steps. The initial staging delivery and embedded rollback were device-confirmed; new native variants/splash screens and Android still require device checks.

The matching web changes are in `/home/nick/monorepo/apps/saas-starter`: `lib/mobile`, `app/api/mobile`, `app/mobile`, and the reserved `mobile` custom-domain route prefix. They must be deployed together to the existing primary and satellite web host before a phone can exercise this flow. The backend was deployed through PRs #1079–#1084 during the iPhone POC. No store submission has occurred.

## Configure a private test

### Creator setup status

The Creator Mobile form/API and migration exist locally in the monorepo but are deferred to Stage 3; they are not deployed prerequisites for this package. Use the ignored, verified `mobile-config.json` for the current ChatVault build. Future Creator setup must export native identity, EAS project identity, verified custom-domain binding, and the exact observed Clerk handshake routes. The importer is available internally:

```bash
npm run configure -- /path/to/downloaded/mobile-config.json
```

It validates the downloaded icons and replaces the local non-secret snapshot/assets. Importing settings does not deploy a backend, enable access, build a binary, or publish an update. Each app must use its own EAS project, native identifiers, and verified snapshot.

### Connect and build the private shell

EAS CLI is pinned as a project development dependency. After `npm ci`, use `npm run eas -- <command>` so the CLI does not depend on a temporary directory or global installation:

```bash
npm run eas -- whoami
# If authentication is needed:
npm run eas -- login
# Register the test phone, if not already registered:
npm run eas -- device:create
# Start the private iPhone build interactively:
npm run eas -- build --platform ios --profile development
```

Enter Apple/Expo credentials directly in the terminal prompts. This preview build is not an App Store submission.

Use Node 24 and `npm ci`. The lockfile pins the spike dependencies. Expo SDK 54 and Clerk Expo Core 2 are deliberately isolated here to match the existing website's Clerk Core 2 flow; these are legacy dependencies, not the production stack recommendation. Upgrade to supported mobile packages and re-run the device matrix before public release. React and React DOM are pinned to 19.1.0, exactly matching the renderer bundled with React Native 0.81.5. Clerk Core 2 dependencies are pinned to a compatible set whose peer ranges accept that release. Do not independently bump React patch versions on this native runtime; the renderer compatibility test checks this requirement.

1. For the current POC, keep the verified local snapshot. For a new manually configured app, copy `mobile-config.example.json` to the ignored `mobile-config.json` and fill in the real Creator App UUID, owned native application identifiers, and ChatVault's own Expo owner/project UUID. Do not put credentials in this public configuration. The generated icons already live in `assets/`; regenerate with `node scripts/generate-assets.mjs` or supply the path to the original vault SVG as its argument.
2. Set `clerkPublishableKey` in the ignored `mobile-config.json` to the **publishable** key from the same Clerk instance as the web app. This non-secret value travels with the build snapshot. `.env.local` can also supply `EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY` for local development, but environment files are excluded from EAS uploads. No Clerk secret, store signing credential, or API secret belongs in this package.
3. Configure the web server's existing Clerk and Upstash Redis credentials, and add `MOBILE_HANDOFF_SPIKE_CONFIG` as a JSON string:

   ```json
   {
     "appUuid": "the-real-creator-app-uuid",
     "startUrl": "https://chatvault.genisent.com",
     "primaryOrigin": "https://www.agentsyx.com",
     "userIds": ["user_the_explicit_test_user"],
     "authorizedParties": ["https://www.agentsyx.com"]
   }
   ```

   This enables only this app and the listed existing users. The server also checks the live Creator App and an enabled, verified custom route with verified Clerk provisioning. All routes return an unavailable error without valid spike configuration. This private allowlist is not a replacement for public end-user app/plan authorization. Native Clerk tokens may omit `azp`; when present, Clerk verifies it against `authorizedParties`. Confirm the actual production native token behavior during the spike rather than adding broad origins to bypass errors.
4. Enable the native API and register the shell callback (`<configured-scheme>://oauth-callback`) and the Google provider in the Clerk instance. Use an existing allowlisted account. This first UI supports email/password and Google sign-in; email OTP, MFA, sign-up, and password reset are not implemented.
5. Build the preview profile using your existing EAS account: `npm run eas -- build --profile preview --platform android` or `--platform ios`. Android produces an APK. iOS requires a valid developer team, a registered phone, and ad hoc signing. Install from the EAS link, then run `npm start` for this development-client profile. Metro must be reachable from the phone; this profile is not a standalone production release.

`handshakePaths` starts empty intentionally. The native policy permits `/mobile/handoff` on the primary and `/mobile/complete` on the satellite. Record any additional exact top-level paths required by the actual Clerk satellite handshake and add only those exact trusted host/path pairs supported by the validator. An unexpected redirect fails closed. The current ChatVault snapshot explicitly permits `/v1/client/handshake` on `https://clerk.agentsyx.com` and `https://clerk.chatvault.genisent.com` in both handoff and content stages. No wildcard exceptions or verified app links are enabled. OTA channels and standalone profiles are configured separately in [UPDATES.md](UPDATES.md).

## Flow and limits

- `POST /api/mobile/handoff` accepts only a verified bearer session plus `appUuid`; it ignores cookies and rejects client-supplied user IDs and redirect destinations. It issues a single-use Clerk ticket with a 60-second lifetime and a server-side Redis binding. Issuance limits are five per source session and twenty per trusted IP per minute. Non-Vercel environments share a conservative fallback IP bucket.
- `/mobile/handoff` serves standalone nonce-protected HTML without the application layout, analytics, or widget. Native checks the WebView document URL before passing the ticket by message; the ticket never enters a URL. The page explicitly consumes the ticket and activates the returned web session, then performs the satellite redirect.
- `/mobile/complete` uses the satellite cookie for `POST /api/mobile/handoff/complete`. The server checks the bound user, app, domain, active native source session, and active web session, then atomically consumes the ID and registers the web-session linkage. Native also compares the returned user to its current Clerk user before displaying the widget.
- The native shell clears WebView cookies before each fresh handoff. It preserves a completed WebView across app switches, covers content while inactive, and refreshes native auth on return without reloading the vault. Failed navigation or a 15-second timeout produces a retry screen. It never displays a stale WebView account during handoff.
- Native sign-out requests revocation of completed linked sessions and the source session, then clears local WebView cookies and locks/clears secure native credential storage. Failed remote revocation is reported as unconfirmed. Automatic retry of remote revocation after an offline sign-out is **not implemented**; use Clerk account-session management for recovery. A crash after ticket redemption but before completion can also leave an unlinked web session; exercise cleanup/recovery in the device spike before productionizing the protocol.
- Completed session links are retained in Redis until explicit successful sign-out; there is no expiry that silently loses revocation linkage. A source-session-expiry cleanup job is still needed before public operation.
- In-page Clerk sign-out is observed through a native bridge listener once content loads. Verify that listener against the real widget host. SecureStore and cookie-manager failure modes, Android/iOS cookie separation, SDK satellite redirects, and provider callbacks all require device evidence.

The ticket endpoint reads the existing app/domain records, not a client-selected destination. The native snapshot must match that domain. A Creator form and separate additive table migration exist locally for later onboarding work; their rollout and automated provisioning remain deferred.

## Verification

```bash
npm run check
npm test
EXPO_NO_TELEMETRY=1 EXPO_OFFLINE=1 npx expo config --type public
EXPO_NO_TELEMETRY=1 EXPO_OFFLINE=1 npx expo export --platform android --output-dir /tmp/chatvault-android-export
EXPO_NO_TELEMETRY=1 EXPO_OFFLINE=1 npx expo export --platform ios --output-dir /tmp/chatvault-ios-export
```

Run the web boundary tests from the monorepo's `apps/saas-starter`:

```bash
pnpm exec jest --selectProjects unit --runInBand --testPathPatterns='creator-app-mobile-settings|mobile-(handoff|http)|durable-custom-app-route'
pnpm exec jest --config jest.react.config.cjs --runInBand --testPathPatterns=creator-app-mobile-settings
```

The HTTP tests mock Clerk, Redis, and the database. They prove request validation and service orchestration, not real cookie propagation, real Redis Lua execution, native module compilation, or store acceptance. JavaScript exports do not build or sign an IPA/APK. Complete the plan's physical-device acceptance matrix before enabling Creator publishing automation.

## Cloud configuration and upload checks

The preview profile pins Node 24.12.0. `app.config.js` and its shared validator are plain JavaScript, so configuration loading and fingerprinting do not depend on native TypeScript parsing or loader hooks when the EAS reader uses an older runtime. The app can read the publishable Clerk key from its public configuration when no build environment file is present.

The repository-root `.easignore` uploads only `mobile-shell`, including the Git-ignored `mobile-config.json`, and excludes environment files, dependencies, and generated native directories. Keep only non-secret app settings in that snapshot. Verify upload contents without starting a build:

```bash
npm run eas -- build:inspect --platform ios --stage archive --profile preview --output /tmp/chatvault-upload-check
```

Use a new output directory for each inspection. Confirm `mobile-shell/mobile-config.json`, `app.config.js`, the validator, and icon assets are present; environment files must be absent. Cloud-build regression tests cover this inclusion policy and loading without native TypeScript parsing or environment files.

### Reloading after dependency corrections

After changing JavaScript dependencies, stop the running Metro process with Ctrl+C and restart it with a cleared cache:

```bash
npm start -- --tunnel --clear
```

Scan the newly displayed development-build QR code. Aligning React/Clerk JavaScript versions does not require rebuilding this installed native client while Expo SDK, React Native, and native modules remain unchanged.

## EAS Update and standalone builds

See [UPDATES.md](UPDATES.md) for the staged release workflow. The `preview` profile remains the Metro-based development client. `staging` is an internal standalone build on the staging channel; `production` is a store build on the production channel. Both use the existing ChatVault backend/EAS production environment and native fingerprint compatibility. Updates are isolated by EAS project, channel, platform, and runtime. Configuration alone does not establish successful OTA delivery or rollback. The installed POC binary must be rebuilt to include `expo-updates`.

## Separate development install and refreshed splash

Development (`development`, with `preview` retained as an alias) now uses the name **ChatVault Dev**, native IDs `com.genisent.chatvault.dev`, and the `chatvault-spike-dev` callback scheme. `npm start` and `npm run start:logged` select that variant automatically. Its new iPhone identity requires a separate ad hoc provisioning profile; enter Apple credentials locally if the stored session expired. Register/verify the development callback with the authentication provider before claiming Google sign-in support.

Staging and production keep the existing native identity and backend. Their development-client generated scheme is disabled so Metro links target the development app after the refreshed native builds are installed. The new splash uses dedicated transparent artwork rather than the install-icon tile, with a matching in-app loading view. Android’s system splash uses the mark alone; iOS adds the wordmark. See [preview](../docs/chatvault-splash-preview.png) and [update/build workflow](UPDATES.md). These are native changes requiring the new binaries; a JavaScript OTA cannot update the old splash or native app IDs.

For Android testing, install the **staging APK** directly from its EAS build page. It opens without Metro; no Google Play Developer account is needed for this internal install. The development APK is separate and needs Metro for local coding. Test native email/password login, correct saved chats, app switching, closing/reopening, sign-out, and server-side revocation on the physical phone. Android Google sign-in/provider registration and platform-specific failures must be checked separately.

Canonical product branding is **Chat Vault by Genisent**. The next development build uses the prefix **Dev ·** so the development label remains distinguishable when a home-screen name is truncated. Native IDs, project IDs, URLs, schemes, and existing installed-build evidence are unchanged. Display-name/splash corrections are prepared in source for the next native build; the previously delivered November 28 binaries retain their earlier branding.

See [crash reporting and verification](../docs/crash-reporting.md) before building a release candidate.
