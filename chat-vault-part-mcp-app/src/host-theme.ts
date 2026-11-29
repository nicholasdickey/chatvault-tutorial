import { applyDocumentTheme, type App } from "@modelcontextprotocol/ext-apps";

import { updateHostSurface } from "./host-surface.js";

type Theme = "light" | "dark";

// The host controls presentation, even when its theme differs from the device.
// Context notifications can be partial: an unrelated update must retain theme.
export function installHostTheme(app: App) {
  const system = window.matchMedia("(prefers-color-scheme: dark)");
  let hostTheme: Theme | undefined;
  const apply = () => {
    const theme = hostTheme ?? (system.matches ? "dark" : "light");
    applyDocumentTheme(theme);
    document.documentElement.classList.toggle("dark", theme === "dark");
  };
  const update = (context: ({ theme?: Theme } & Record<string, unknown>) | undefined) => {
    if (context?.theme === "light" || context?.theme === "dark") hostTheme = context.theme;
    apply();
    updateHostSurface(context);
  };
  // Register before connect so early host notifications cannot be missed.
  app.onhostcontextchanged = update;
  system.addEventListener("change", apply);
  update(app.getHostContext());
  return { refresh: () => update(app.getHostContext()) };
}
