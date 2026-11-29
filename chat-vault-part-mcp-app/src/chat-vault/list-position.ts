import type { App } from "@modelcontextprotocol/ext-apps";
import { z } from "zod";

export const LIST_NAVIGATION_KEY = "com.agentsyx/list-navigation";
export type ListPosition = { x: number; y: number; chatId: string; hostToken?: string };

export function supportsListNavigation(context: Record<string, unknown> | undefined): boolean {
  const capability = context?.[LIST_NAVIGATION_KEY];
  return !!capability && typeof capability === "object" && (capability as { version?: unknown }).version === 1;
}

export async function captureListPosition(app: App, chatId: string): Promise<ListPosition> {
  const saved: ListPosition = { x: window.scrollX, y: window.scrollY, chatId };
  if (supportsListNavigation(app.getHostContext())) {
    try {
      // The SDK types enumerate standard methods. This opt-in host extension
      // uses its normal correlated request transport and validated result schema.
      const request = { method: `${LIST_NAVIGATION_KEY}/capture` } as unknown as Parameters<App["request"]>[0];
      const result = await app.request(request, z.object({ token: z.string() }), { timeout: 1000 });
      saved.hostToken = result.token;
    } catch { /* Hosts without a working extension retain local scroll support. */ }
  }
  return saved;
}

export async function restoreListPosition(app: App, saved: ListPosition) {
  const row = Array.from(document.querySelectorAll<HTMLElement>("[data-chat-id]")).find((element) => element.dataset.chatId === saved.chatId);
  row?.querySelector<HTMLButtonElement>("button")?.focus({ preventScroll: true });
  window.scrollTo(saved.x, saved.y);
  if (saved.hostToken) {
    try {
      const request = { method: `${LIST_NAVIGATION_KEY}/restore`, params: { token: saved.hostToken } } as unknown as Parameters<App["request"]>[0];
      await app.request(request, z.object({ restored: z.boolean() }), { timeout: 2500 });
    } catch { /* An external host may manage its own surrounding viewport. */ }
  }
}

export async function revealChatPosition(app: App, saved: ListPosition | null) {
  const back = document.querySelector<HTMLButtonElement>("[data-chat-back]");
  if (!saved?.hostToken) { back?.focus(); return; }
  back?.focus({ preventScroll: true });
  window.scrollTo(0, 0);
  try {
    const request = { method: `${LIST_NAVIGATION_KEY}/reveal`, params: { token: saved.hostToken } } as unknown as Parameters<App["request"]>[0];
    await app.request(request, z.object({ revealed: z.boolean() }), { timeout: 1000 });
  } catch { back?.focus(); }
}
