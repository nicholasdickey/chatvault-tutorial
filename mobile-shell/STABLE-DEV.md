# Stable phone development connection

Use `npm run start:stable` instead of an Expo/Cloudflare quick tunnel when a repeatable address is required. This is local developer tooling; it does not change staging, production, app IDs, auth callbacks or EAS configuration.

## One-time setup

Install/authenticate the ngrok agent in your own terminal. Keep its auth token in the agent configuration, never in source control. Open https://dashboard.ngrok.com/domains and select the account's fixed development domain. The current CLI quickstart documents an account-assigned development domain that stays the same across agent restarts: https://ngrok.com/docs/gateway/endpoints/agent-cli-quickstart . Older accounts may need to claim/select the domain in the dashboard. Do not assume a randomly generated hexadecimal endpoint is reserved, and do not purchase or upgrade a plan merely to run this command.

Add the assigned address to the existing ignored `mobile-shell/.env.local`:

```dotenv
MOBILE_DEV_TUNNEL_URL=https://YOUR-ASSIGNED-DOMAIN.ngrok-free.app
```

Use the exact suffix/domain displayed in your dashboard; some accounts use `.ngrok-free.dev`. Do not replace the existing Clerk public configuration. Optional `NGROK_CONFIG` selects an agent config path; the launcher reuses `~/.ngrok2/ngrok.yml` when present, otherwise the ngrok default config. Optional `MOBILE_DEV_PORT` defaults to 8081.

## Start

```bash
cd mobile-shell
npm run start:stable
```

Stop any previous Metro session on that port first. The command starts ngrok with the explicitly configured domain and starts Expo Dev Client/Metro with `EXPO_PACKAGER_PROXY_URL` set to the same origin. The manifest and bundles therefore advertise the stable HTTPS hostname. Add this URL to the phone's Dev app once; reuse its recent-server entry after restarts. The computer and command must remain running. Ctrl+C stops both child processes. Failure of either process shuts down the other.

If the ngrok CLI itself is absent, unavailable on PATH or rejects the domain/configuration, fix that error in your own terminal. Never paste credentials into chat. The command does not silently fall back to a random domain or overwrite an existing server.

The tunnel makes the development server publicly reachable at the configured address, just like the temporary tunnel. Do not point it at unrelated services. Staging works without Metro.

## Verification

Confirm local `/status` and public HTTPS `/status` return `packager-status:running`. Fetch the public iOS manifest and confirm the bundle origin uses the same HTTPS hostname. Restart the launcher and confirm the public origin is unchanged. Finally verify on the actual phone; an HTTP probe alone does not prove iPhone connectivity, as the earlier `.exp.direct` incident demonstrated.

## Session findings — December 8, 2026

The installed ngrok agent is 3.39.13 and an existing legacy agent credential is configured. Both plain `ngrok http 8081` and explicit `--url https://` received random hexadecimal endpoints. No ngrok API key is available to list account domains. Dashboard confirmation of a fixed domain is required before configuring the phone; no paid change was made. The existing Cloudflare connection was preserved during discovery. Launcher syntax and missing-URL failure were checked; fixed-domain restart and phone acceptance await dashboard configuration.
