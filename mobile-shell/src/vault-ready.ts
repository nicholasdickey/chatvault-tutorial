export function vaultReadyScript(origin: string, userId: string) {
  return `(() => {
    if (location.origin !== ${JSON.stringify(origin)} || location.pathname !== '/') return;
    if (window.__chatVaultReadyPolling) return;
    window.__chatVaultReadyPolling = true;
    const check = () => {
      if (!window.Clerk?.loaded) { setTimeout(check, 100); return; }
      if (window.Clerk.user?.id !== ${JSON.stringify(userId)} || !window.Clerk.session) return;
      requestAnimationFrame(() => requestAnimationFrame(() => {
        window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'mobile-vault-ready', origin: location.origin }));
      }));
    };
    check();
  })(); true;`;
}
export function isVaultReady(raw: string, documentUrl: string, origin: string): boolean {
  try {
    const url = new URL(documentUrl);
    const data = JSON.parse(raw);
    return url.origin === origin && url.pathname === '/' &&
      data.type === 'mobile-vault-ready' && data.origin === origin;
  } catch { return false; }
}
