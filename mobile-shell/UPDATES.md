# ChatVault build and update workflow

Configured November 24, 2026 for `@nicholasdickey/chat-vault`, EAS project
`20873229-109c-4703-b65e-b9f2759a12be`. Update configuration is not evidence of a
tested update or rollback. The existing POC binary predates this setup and must
be replaced to exercise release-build updates.

## Build targets

| Profile | Distribution | Update channel | Metro needed |
| --- | --- | --- | --- |
| `preview` | Internal development client (existing workflow) | None pinned | Yes for local development |
| `staging` | Internal standalone release | `staging` | No |
| `production` | Store release | `production` | No |

Staging and production use the EAS `production` environment and the same verified
ChatVault backend and public snapshot. Channels isolate **update delivery**, not
backend data or the production mobile-user allowlist. Staging has the same native
identifiers as production and may replace another ChatVault install on the test
phone. Other Creator apps must have their own project, identifiers, and snapshot.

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
