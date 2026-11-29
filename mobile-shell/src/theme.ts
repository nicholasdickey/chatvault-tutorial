export type ColorTheme = "light" | "dark";

export function systemThemeScript(theme: ColorTheme, origin: string) {
  return `(() => {
    if (window.top !== window || location.origin !== ${JSON.stringify(origin)}) return;
    window.__agentsyxSystemTheme = ${JSON.stringify(theme)};
    window.dispatchEvent(new Event('agentsyx:system-theme'));
  })(); true;`;
}

// Presentation only: this message never changes authentication or navigation.
export function webThemeMessage(raw: string, documentUrl: string, origin: string): ColorTheme | null {
  try {
    const data = JSON.parse(raw);
    return new URL(documentUrl).origin === origin && data.origin === origin &&
      data.type === "mobile-theme-changed" && (data.theme === "light" || data.theme === "dark")
      ? data.theme : null;
  } catch { return null; }
}
