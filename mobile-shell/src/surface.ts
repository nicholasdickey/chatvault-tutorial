/** Native runtime is the authority for OS identity; never infer it in the widget. */
export function surfaceScript(os: string, origin: string) {
  if (os !== "ios" && os !== "android") return "true;";
  return `(() => {
    if (window.top !== window || location.origin !== ${JSON.stringify(origin)}) return;
    window.__agentsyxSurface = ${JSON.stringify({ version: 1, kind: "native-app", os })};
    window.dispatchEvent(new Event('agentsyx:surface-changed'));
  })(); true;`;
}
