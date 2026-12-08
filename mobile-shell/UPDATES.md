# ChatVault build and update workflow

Configured November 24, 2026 for `@nicholasdickey/chat-vault`, EAS project
`20873229-109c-4703-b65e-b9f2759a12be`. Update configuration is not evidence of a
tested update or rollback. The original development POC predates update support. The November 24 standalone staging build supports it; the November 28 splash builds introduce a new native runtime.

## Build targets

| Profile | Distribution | Update channel | Metro needed |
| --- | --- | --- | --- |
| `development` (`preview` alias) | Internal development client, `com.genisent.chatvault.dev` | None pinned | Yes for local development |
| `staging` | Internal standalone release | `staging` | No |
| `production` | Store release | `production` | No |

Staging and production use the EAS `production` environment and the same verified
ChatVault backend and public snapshot. Channels isolate **update delivery**, not
backend data or the production mobile-user allowlist. Staging and production retain `com.genisent.chatvault`. Development uses `.dev` identifiers, the label “ChatVault Dev”, and `chatvault-spike-dev` callbacks, so it can coexist with staging. Release builds no longer register the generated Expo development-client scheme. Install the refreshed staging build to remove that scheme from the old installation. Other Creator apps must have their own project, identifiers, and snapshot.

Both release profiles use the `fingerprint` runtime policy. Only a matching
platform/runtime can receive an update. Native dependencies or configuration
changes can require a new binary; never override the runtime to force delivery.
Fingerprints can also change conservatively for configuration changes. Keep the
snapshot, lockfile, environment, Node version, and source revision reproducible.
Do not edit the native channel or use runtime channel switching.

## First standalone iPhone test

From `mobile-shell`:

```bash
npm run check
npm test
npm run eas -- whoami
npm run eas -- project:info
npm run eas -- build --platform ios --profile staging
```

Verify the owner/project above before any remote command. Use the existing Apple
team and registered test phone for internal signing. Enter provider credentials
only in the provider/CLI prompts. Install the finished staging build, stop Metro,
and test login, correct saved chats, switching apps, reopening, sign-out, and
revocation. A successful JS export does not prove native compilation or signing.

Build the store binary separately when ready:

```bash
npm run eas -- build --platform ios --profile production
```

This builds a binary; it does not submit it or obtain App Store approval. Before
promoting an update, compare staging and production iOS runtime fingerprints in
the build records. If they differ, create compatible test/build artifacts first.

## Publish and verify staging

Use the same reviewed source/snapshot and environment as the target binary.
Keep the Clerk publishable key consistent between the snapshot and environment;
configuration loading rejects conflicting keys. Server secrets never belong in
an update, app snapshot, or EXPO_PUBLIC variable.

```bash
npm run eas -- update --channel staging --environment production --platform ios --message "Describe the reviewed change"
```

Record the returned update group ID, iOS runtime, source revision, configuration
hash, and previous known-good group. Make a small visible, harmless change for
the first delivery test. On the staging build, launch online to download, then
close/reopen to apply; an additional launch may be needed. Verify the actual
update ID through Expo's update/build records and device evidence, not only its
publication status. Updates download at startup without waiting before showing
the embedded/cached app (`fallbackToCacheTimeout: 0`); do not force reload while
the user is using the vault. Metro/Fast Refresh is not an OTA test.

## Promote the tested group

Promote the exact staging group after device acceptance rather than bundling the
working directory again. Verify that the selected group belongs to this EAS
project, passed staging, and matches the production iOS runtime.

```bash
npm run eas -- update:republish --group TESTED_STAGING_GROUP_ID --destination-channel production --platform ios --rollout-percentage 10 --message "Promote tested ChatVault update"
```

Replace the example ID; keep the returned production group ID in the release
record. Monitor Expo update launch/crash data and application errors, and expand
the rollout through Expo's update controls only after checking it. Do not send a
fresh update merely to expand an existing rollout. There are currently no App
Store users; the production channel being present does not constitute a release.

## Rollback drill and recovery

Start with a staging-only rollback drill. Keep a known-good group or use the
binary's embedded bundle if this is the first update. The pinned CLI provides
guided selection:

```bash
npm run eas -- update:rollback
```

Select this project, **staging**, the affected iOS runtime, and either the
previous tested group or embedded update. Verify on the phone after download and
relaunch. Record the rollback group/directive and device result. Repeat the same
selection process for **production** during an incident, explicitly checking
channel/runtime and the active rollout before confirming. Deleting a bad update
is not a rollback for devices that cached it. A remote rollback also requires
network access and an opportunity to download/apply; it does not instantly repair
every running/offline app. Keep an App Store binary release path for native or
unrecoverable failures.

## Acceptance record

| Evidence | Status |
| --- | --- |
| Project verified; isolated channel mappings created | Configured |
| Local config, policy tests, and JS bundle export | TypeScript, 14 tests, iOS export, native config introspection, matching staging/production fingerprints, and upload exclusion checks passed |
| Standalone staging iOS build/install without Metro | [Build finished](https://expo.dev/accounts/nicholasdickey/projects/chat-vault/builds/15c2073b-786e-4648-b249-282a12d3ffa8); Installed; standalone sign-in user-confirmed working with Metro stopped |
| Staging OTA group downloaded and applied | Confirmed: diagnostic group `e28d82b2-1bc9-4da0-8b6e-314c96ccf785` applied; user received its new reference and then confirmed sign-in works |
| Staging rollback to known-good or embedded bundle | Embedded rollback user-confirmed; recovery group `f67abd79-1480-4d63-b377-ac2c93f38314` published to staging, phone recovery confirmation pending |
| Compatible production binary and tested promotion | Pending |

Updates must comply with App Store rules; JavaScript delivery is not a way around
review or native compatibility. New native libraries, permissions, and SDK/runtime
changes require an appropriate new build. Preserve the Stage 1 skipped live
negative security checks in the Stage 2 backlog.

References: [Expo setup](https://docs.expo.dev/eas-update/getting-started/),
[runtime compatibility](https://docs.expo.dev/eas-update/runtime-versions/),
[deployment](https://docs.expo.dev/eas-update/deployment/),
[rollback](https://docs.expo.dev/eas-update/rollbacks/).

## November 28 development and splash checkpoint

The pre-change working baseline is local Git commit `d14a4e0`; a private, ignored archive plus public app snapshot is stored under `mobile-shell/.checkpoints/2026-11-28-working-ios-poc.tar.gz` with its SHA256 file. No environment secrets, log files, signing credentials, or dependencies are included. The archive is excluded from EAS uploads.

Use `npm start` / `npm run start:logged` for the **development variant** and build it using `npm run eas -- build --profile development --platform ios` (or Android). The legacy `preview` profile remains a development alias. The `.dev` native identities require their own signing credentials and provider registrations where required; Google callback allowlisting must include `chatvault-spike-dev://oauth-callback` before that provider is claimed verified. The primary/satellite backend and mobile-user allowlist are unchanged.

Staging/production build profiles explicitly set `APP_VARIANT=production`. For manual exports, fingerprinting, or OTA publication, use the same variant, for example:

```bash
APP_VARIANT=production npm run eas -- update --channel staging --environment production --platform ios --message "Reviewed change"
```

Unknown variants fail configuration loading. Development and release identifiers, schemes, native options, and fingerprints differ; do not override fingerprints to send one variant’s update to another.

The redesigned splash has dedicated transparent vector/PNG assets. iOS uses the vault mark plus ChatVault/Genisent wordmark; Android uses the centered mark to fit its system splash constraints. A matching React loading view covers auth/handoff startup without adding a fixed artificial delay. Regenerate native artwork with `npm run assets:splash`. [Preview](../docs/chatvault-splash-preview.png). Native splash and scheme changes require a new binary.

The refreshed native build embeds the current diagnostic handler and App information button. Therefore **Reference text no longer distinguishes embedded versus OTA on that build**. Use App information’s Bundle/Update/Runtime fields for future delivery/rollback tests. The earlier generic-message drill applies only to the November 24 build. Android staging is a directly installable APK and needs no Play Store submission; Android native auth, cookie handoff, app-switch recovery, and sign-out/revocation still require phone evidence.

Fresh native artifacts (November 28): [Android staging](https://expo.dev/accounts/nicholasdickey/projects/chat-vault/builds/95e9714a-8c7a-46a3-ac9d-8c7a247c0600), [iPhone staging](https://expo.dev/accounts/nicholasdickey/projects/chat-vault/builds/2353e507-ad4d-4664-bfab-1f027652a944), and [Android Dev](https://expo.dev/accounts/nicholasdickey/projects/chat-vault/builds/a4bed07e-44d8-4142-920e-f4aa8ad1a9ab) finished successfully. [iPhone Dev](https://expo.dev/accounts/nicholasdickey/projects/chat-vault/builds/9710677f-e95b-42d5-9999-d6d6afa61dc2) also finished after the user completed fresh local Apple authentication. Device tests are still required for the refreshed splash, side-by-side installs, and Android authentication/lifecycle behavior.

## November 29 native toolbar removal

Removed the persistent native app-name/Sign out toolbar. The hosted Web App now
provides the normal navigation/account controls. Error recovery still offers native
sign-out. A guarded, delayed-Clerk session listener keeps website sign-out connected
to the native session even when Clerk is not ready at document load.

Published reviewed JS commit `f52c639` to **staging** on both platforms:

| Platform | Group | Update | Matching installed runtime |
| --- | --- | --- | --- |
| iOS | c35ee7c8-a822-4c0c-bf17-f7d4c292e861 | 01a2292e-967e-7b00-be21-4c4364dd5984 | 2c4bde33c9c853fda58c5b66b97a65572d3633a0 |
| Android | 5074aef8-7a10-45ad-9516-12e65cd536ba | 01a2292f-ab47-7e3b-8654-14b97088a37c | bbab25316460a34c9b38eab0f76c467a2f321ec8 |

Release used the installed canonical native configuration, lockfile and assets in
an isolated checkout. Fingerprints were generated normally and matched the build
records; no runtime override. It includes the already-authorized JS readiness,
account-switching, theme/surface bridge work. The pending generic native splash,
automatic native appearance config and expo-system-ui dependency remain separate
for new binaries; this OTA does not introduce an unsupported native module.

Both platforms exported and published successfully; TypeScript and 25 tests pass.
The normal test command now runs in a dedicated mobile GitHub Actions workflow.
Expo API readback verifies publication separately from physical-device acceptance.
A direct automated manifest probe was denied by the CDN's Cloudflare browser-signature
rule; that probe is not evidence of a device delivery failure or success. Device
confirmation remains required. Launch online, close fully and reopen to apply;
a second cycle may be needed. Dev loads the updated workspace source through Metro.
Production-channel promotion still follows staging device acceptance.

## Dynamic native social login — December 8, 2026

The native sign-in form now discovers the configured Clerk instance's enabled social login providers from its public environment metadata. Google/Microsoft are not a fixed list; linked-account-only, disabled, hidden and deprecated connections are excluded. Every enabled provider uses the installed SDK's browser-based `useSSO` flow with the app variant's exact `oauth-callback` URL. Email sign-in stays available if discovery fails, with a retry action; the sign-in screen scrolls as the list grows. This does not add native Apple capabilities or complete email registration/recovery.

Validation: TypeScript and 34 native tests pass; Android/iOS Hermes bundles export. Computed staging fingerprints match the installed November 28 build-3 runtimes: iOS `2c4bde33c9c853fda58c5b66b97a65572d3633a0`, Android `bbab25316460a34c9b38eab0f76c467a2f321ec8`. No native dependency, package/lockfile, assets or Expo configuration changes. Publishing and device acceptance must be recorded separately; fingerprint compatibility alone does not prove delivery or real provider sign-in.

## Native login button polish — December 8, 2026

Login uses a filled primary email action and rounded social buttons with provider artwork, centered labels, pressed/disabled feedback and accessible touch targets. Enabled providers still come from Clerk. Google/Microsoft PNG artwork is embedded locally for reliable offline display; other providers use validated HTTPS metadata artwork with an initial fallback on missing/failed images. No native dependencies/config/assets or authentication behavior change. Browser review uses the actual LoginButton with a React Native DOM adapter (not physical-device proof). TypeScript and 35 native tests pass; native iOS/Android exports pass. Staging publication and phone visual acceptance are recorded separately.


## Native email registration — December 8, 2026

Added Create account, email verification/resend, password confirmation, safe error references, pending-attempt continuation and verified-session activation using the installed Clerk SDK. Dev source updated. TypeScript/39 tests and actual-component browser fixture pass; physical delivery/vault/entitlement acceptance remains open. See SIGN-UP.md for scope, limitations and staging fingerprint considerations. No account identity or billing model changed.

## December 8, 2026 — native password recovery

Added in-app email-code password recovery, password confirmation/visibility, explicit other-session sign-out choice, and required MFA handling. See [PASSWORD-RECOVERY.md](PASSWORD-RECOVERY.md) for protocol, validation, and pending device acceptance.
