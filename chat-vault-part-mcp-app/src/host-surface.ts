export const APP_SURFACE_KEY = "com.agentsyx/surface";

/** Unknown hosts and unsupported extension versions keep their existing UI. */
export function appOwnsChrome(context: Record<string, unknown> | undefined): boolean {
  const value = context?.[APP_SURFACE_KEY];
  if (!value || typeof value !== "object") return false;
  const surface = value as { version?: unknown; kind?: unknown };
  return surface.version === 1 && (surface.kind === "web-app" || surface.kind === "native-app");
}

let context: Record<string, unknown> = {};
let ownsChrome = false;
const listeners = new Set<() => void>();
export function updateHostSurface(update: Record<string, unknown> | undefined) {
  context = { ...context, ...update };
  const next = appOwnsChrome(context);
  if (next !== ownsChrome) {
    ownsChrome = next;
    listeners.forEach((listener) => listener());
  }
}
export const getAppOwnsChrome = () => ownsChrome;
export function subscribeHostSurface(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
