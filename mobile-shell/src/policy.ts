import type { MobileConfig } from "./config";

export type NavigationDecision = "allow" | "external" | "block";
export function navigationDecision(raw: string, stage: "handoff" | "content", config: MobileConfig): NavigationDecision {
  let url: URL;
  try { url = new URL(raw); } catch { return "block"; }
  if (url.protocol !== "https:" || url.username || url.password) return "block";
  // The normal vault page can synchronize Clerk again after completion.
  // Keep only the explicitly approved authentication routes in this cookie jar.
  const isHandshake = config.handshakePaths.some((entry) => entry.origin === url.origin && entry.path === url.pathname);
  if (stage === "content") return url.origin === config.startUrl || isHandshake ? "allow" : "external";
  if ((url.origin === config.primaryOrigin && url.pathname === "/mobile/handoff") ||
      (url.origin === config.startUrl && url.pathname === "/mobile/complete") ||
      isHandshake) return "allow";
  return "block";
}

export interface Handoff {
  handoffId: string;
  ticket: string;
  expiresAt: number;
  handoffUrl: string;
  completionUrl: string;
}
export function parseHandoff(value: unknown, config: MobileConfig): Handoff {
  const handoff = value as Handoff;
  if (!handoff || !/^[a-f0-9]{64}$/.test(handoff.handoffId) || typeof handoff.ticket !== "string" || !handoff.ticket ||
      !Number.isFinite(handoff.expiresAt) || handoff.expiresAt <= Date.now() ||
      handoff.handoffUrl !== `${config.primaryOrigin}/mobile/handoff` || handoff.completionUrl !== `${config.startUrl}/mobile/complete`) {
    throw new Error("Invalid server handoff");
  }
  return handoff;
}

// Both the WebView-reported URL and the message's claimed origin are required.
// A widget cannot impersonate a completion page by forging only its payload.
export function parseBridgeMessage(raw: string, documentUrl: string, handoff: Handoff, config: MobileConfig): Record<string, unknown> | null {
  try {
    const data = JSON.parse(raw);
    const url = new URL(documentUrl);
    if (data.origin !== url.origin) return null;
    if (url.origin === config.primaryOrigin && url.pathname === "/mobile/handoff" && data.type === "handoff-ready" && data.stage === "handoff") return data;
    if (url.origin !== config.startUrl || url.pathname !== "/mobile/complete") return null;
    if (data.type === "handoff-ready" && data.stage === "complete") return data;
    if (data.type === "handoff-complete" && data.handoffId === handoff.handoffId && data.startUrl === config.startUrl && typeof data.userId === "string") return data;
  } catch { /* Ignore malformed/untrusted messages without logging credentials. */ }
  return null;
}
