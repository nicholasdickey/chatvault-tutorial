import { parsePublishableKey } from "@clerk/shared/keys";
import type { OAuthStrategy } from "@clerk/types";

export interface SocialProvider { strategy: OAuthStrategy; name: string; logoUrl?: string }

export function socialProvidersFromEnvironment(value: unknown): SocialProvider[] {
  const social = value && typeof value === "object"
    ? (value as { user_settings?: { social?: unknown } }).user_settings?.social : undefined;
  if (!social || typeof social !== "object" || Array.isArray(social)) throw new Error("Invalid social settings");
  return Object.entries(social).flatMap(([strategy, raw]) => {
    if (!/^oauth_[a-z0-9_]+$/.test(strategy) || !raw || typeof raw !== "object") return [];
    const item = raw as Record<string, unknown>;
    if (item.enabled !== true || item.authenticatable !== true || item.not_selectable === true || item.deprecated === true || typeof item.name !== "string" || !item.name.trim()) return [];
    let logoUrl: string | undefined;
    if (typeof item.logo_url === "string") {
      try {
        const url = new URL(item.logo_url);
        if (url.protocol === "https:" && !url.username && !url.password) logoUrl = url.href;
      } catch { /* Keep sign-in available if provider artwork is unavailable. */ }
    }
    return [{ strategy: strategy as OAuthStrategy, name: item.name.trim(), ...(logoUrl ? { logoUrl } : {}) }];
  });
}

export function socialEnvironmentUrl(key: string): string {
  const { frontendApi } = parsePublishableKey(key, { fatal: true });
  if (!/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(frontendApi)) throw new Error("Invalid Clerk host");
  return `https://${frontendApi}/v1/environment`;
}

export async function loadSocialProviders(key: string, signal?: AbortSignal): Promise<SocialProvider[]> {
  const response = await fetch(socialEnvironmentUrl(key), { signal, cache: "no-store", redirect: "error" });
  if (!response.ok) throw new Error("Social settings unavailable");
  return socialProvidersFromEnvironment(await response.json());
}

type SocialResult = {
  createdSessionId: string | null;
  setActive?: (params: { session: string }) => Promise<unknown>;
  authSessionResult?: { type: string } | null;
};

/** Testable boundary around the installed Clerk SDK; never activate an incomplete/cancelled flow. */
export async function runSocialSignIn(
  strategy: OAuthStrategy,
  redirectUrl: string,
  start: (params: { strategy: OAuthStrategy; redirectUrl: string }) => Promise<SocialResult>,
  activating: () => void,
): Promise<"complete" | "cancelled" | "incomplete"> {
  const result = await start({ strategy, redirectUrl });
  if (result.authSessionResult?.type === "cancel" || result.authSessionResult?.type === "dismiss") return "cancelled";
  if (!result.createdSessionId || !result.setActive) return "incomplete";
  activating();
  await result.setActive({ session: result.createdSessionId });
  return "complete";
}
