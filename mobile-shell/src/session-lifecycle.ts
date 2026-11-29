/** Register after Clerk is ready, including pages loaded after startup. */
export function webSessionLifecycleScript(origin: string, userId: string) {
  return `(() => {
    if (window.top !== window || location.origin !== ${JSON.stringify(origin)}) return;
    if (window.__agentsyxSessionWatcher) return;
    window.__agentsyxSessionWatcher = true;
    const watch = () => {
      const clerk = window.Clerk;
      if (!clerk?.loaded || typeof clerk.addListener !== 'function') { setTimeout(watch, 100); return; }
      if (clerk.user?.id !== ${JSON.stringify(userId)} || !clerk.session) return;
      clerk.addListener(({ session }) => {
        if (clerk.loaded && !session) window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'mobile-session-ended', origin: location.origin }));
      });
    };
    watch();
  })(); true;`;
}
