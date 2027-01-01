# Chat Vault crash reporting

## Backend and widget

Set the public project ingestion address in `SENTRY_DSN` on each intended MCP backend deployment. Build tokens do not belong in application runtime settings. Unexpected handler and startup failures use fixed operation names. Validation failures and invalid requests are excluded from the handler report. Reports are throttled per operation for 30 seconds in each process. Verify delivery locally from `chat-vault-part2` with `node --import tsx --test scripts/test-monitoring.ts`.

Inside the Web App and mobile WebView, the widget can send its parent a fixed failure signal without chat content or exception text. The host must check the sender against the active frame. ChatGPT, Claude and unrecognized hosts receive no telemetry message. The widget adds no external telemetry domain. Check both tool profiles and the actual host permissions before publishing a changed host integration.

## Native builds

In the EAS environment for the target build, set `EXPO_PUBLIC_SENTRY_DSN` to the public ingestion address, and set `SENTRY_ORG` and `SENTRY_PROJECT` to the matching project slugs. Store `SENTRY_AUTH_TOKEN` only as a private build secret for source maps and native symbols. Never put it in the app snapshot, Expo public variables or source control. Keep separate QA and store release channels. Check source map uploads separately for every over-the-air update.

The SDK adds native code. Build a new binary before shipping JS that imports it. Use the existing fingerprint runtime policy. Local development skips initialization. Release builds with no DSN skip initialization too.

## Acceptance before distribution

- Confirm the privacy disclosures cover diagnostics and incident retention. Use synthetic data for crash checks.
- For both platforms, test a release-like internal build with a deliberate JS exception, a native crash followed by relaunch and a WebView failure. Check symbolication, app version, environment, update identity and normal recovery.
- Confirm screenshots, replay, chat text, login details, request URLs, tickets and user identity are absent. Inspect native events separately because JS filtering cannot sanitize a native crash before JavaScript starts.
- Verify the app still opens with the service offline. Remove the DSN and rebuild to disable reporting. Do not publish a crash trigger in a store build.
