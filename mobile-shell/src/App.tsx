import { reportMobileFailure } from "./monitoring";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, Alert, AppState, Button, Image, Keyboard, Linking, Platform, SafeAreaView, ScrollView, StatusBar, StyleSheet, useColorScheme, Text, TextInput, View } from "react-native";
import * as SplashScreen from "expo-splash-screen";
import Constants from "expo-constants";
import * as WebBrowser from "expo-web-browser";
import * as AuthSession from "expo-auth-session";
import { ClerkProvider, useAuth, useSSO, useSignIn, useSignUp, useUser } from "@clerk/clerk-expo";
import { lockNativeCache, tokenCache, unlockNativeCache } from "./token-cache";
import CookieManager from "@react-native-cookies/cookies";
import { WebView, type WebViewMessageEvent } from "react-native-webview";
import { validateMobileConfig } from "./config";
import { navigationDecision, parseBridgeMessage, parseHandoff, type Handoff } from "./policy";
import { isVaultReady, vaultReadyScript } from "./vault-ready";
import { describeSignInError, type SignInPhase } from "./sign-in-error";
import { loadSocialProviders, runSocialSignIn, type SocialProvider } from "./social-providers";
import { LoginButton } from "./LoginButton";
import { PasswordField } from "./PasswordField";
import { PasswordRecovery } from "./PasswordRecovery";
import { canResumePasswordRecovery } from "./password-recovery";
import { EmailSignUp } from "./EmailSignUp";
import { canResumeEmailRegistration } from "./sign-up";
import { systemThemeScript, webThemeMessage, type ColorTheme } from "./theme";
import { surfaceScript } from "./surface";
import { webSessionLifecycleScript } from "./session-lifecycle";

WebBrowser.maybeCompleteAuthSession();
SplashScreen.setOptions({ fade: true, duration: 250 });
const config = validateMobileConfig(Constants.expoConfig?.extra?.mobile);
const clerkPublishableKey = process.env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY || config.clerkPublishableKey;
// Never include query strings, bridge payloads, tickets, or exception objects.
function documentLocation(raw: string) {
  try { const url = new URL(raw); return { origin: url.origin, path: url.pathname.replace(/sess_[A-Za-z0-9]+/g, "[session]") }; }
  catch { return { origin: "invalid", path: "invalid" }; }
}
function trace(step: string, detail: Record<string, unknown> = {}) {
  console.info("[ChatVault mobile]", step, detail);
}

async function clearWebCookies() {
  await CookieManager.clearAll();
  if (Platform.OS === "ios") await CookieManager.clearAll(true);
}

async function showAppInformation() {
  const version = `${Constants.nativeAppVersion ?? "unknown"} (${Constants.nativeBuildVersion ?? "unknown"})`;
  try {
    const updates = await import("expo-updates");
    Alert.alert("App information", [
      `Version: ${version}`, `Channel: ${updates.channel ?? "development"}`,
      `Bundle: ${updates.isEmbeddedLaunch ? "embedded" : "downloaded update"}`,
      `Update: ${updates.updateId ?? "unavailable"}`,
      `Runtime: ${updates.runtimeVersion ?? "unavailable"}`,
    ].join("\n"));
  } catch {
    Alert.alert("App information", `Version: ${version}\nUpdate details unavailable in this build.`);
  }
}

export default function App() {
  const styles = mobileStyles(useColorScheme() === "dark" ? "dark" : "light");
  const key = clerkPublishableKey;
  if (!key) return <SafeAreaView style={styles.screen}><Text style={styles.text}>Configure Clerk before running this build.</Text></SafeAreaView>;
  return <ClerkProvider publishableKey={key} tokenCache={tokenCache}><MobileApp /></ClerkProvider>;
}

function VaultLoading() {
  const styles = mobileStyles("dark");
  return <View style={styles.loading} accessibilityRole="progressbar" accessibilityLabel={`Opening ${config.displayName}`}>
    <Image source={require("../assets/splash-lockup.png")} style={styles.lockup} accessible={false} resizeMode="contain" />
    <View style={styles.loadingProgress}><ActivityIndicator color="#60A5FA" size="small" />
    <Text style={styles.loadingText}>Opening {config.displayName}…</Text></View>
  </View>;
}

function SignIn({ onAuthenticated, onBegin }: { onAuthenticated(): void; onBegin(): void }) {
  const styles = mobileStyles(useColorScheme() === "dark" ? "dark" : "light");
  const { isLoaded, signIn, setActive } = useSignIn();
  const { startSSOFlow } = useSSO();
  const { isLoaded: signUpLoaded, signUp: pendingSignUp } = useSignUp();
  const [authView, setAuthView] = useState<"signin" | "signup" | "recovery">("signin");
  const resumeChecked = useRef(false);
  useEffect(() => {
    if (!isLoaded || !signUpLoaded || resumeChecked.current) return;
    resumeChecked.current = true;
    if (canResumePasswordRecovery(signIn)) { onBegin(); setAuthView("recovery"); }
    else if (canResumeEmailRegistration(pendingSignUp)) { onBegin(); setAuthView("signup"); }
  }, [isLoaded, signIn, signUpLoaded, pendingSignUp, onBegin]);
  const [providers, setProviders] = useState<SocialProvider[]>([]);
  const [providerStatus, setProviderStatus] = useState<"loading" | "ready" | "error">("loading");
  const [providerAttempt, setProviderAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    let mounted = true;
    const timer = setTimeout(() => controller.abort(), 8000);
    setProviderStatus("loading");
    void loadSocialProviders(clerkPublishableKey || "", controller.signal)
      .then(items => { if (mounted) { setProviders(items); setProviderStatus("ready"); } })
      .catch(() => { if (mounted) { setProviders([]); setProviderStatus("error"); } })
      .finally(() => clearTimeout(timer));
    return () => { mounted = false; clearTimeout(timer); controller.abort(); };
  }, [providerAttempt]);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const showError = (message: string) => {
    Keyboard.dismiss();
    setError(message);
    Alert.alert("Unable to sign in", message);
  };
  const login = async (provider?: SocialProvider) => {
    if (!isLoaded || busy) return;
    Keyboard.dismiss();
    onBegin();
    setBusy(true); setError("");
    let phase: SignInPhase = "storage";
    try {
      await unlockNativeCache();
      if (provider) {
        phase = "social";
        const result = await runSocialSignIn(
          provider.strategy,
          AuthSession.makeRedirectUri({ scheme: config.scheme, path: "oauth-callback" }),
          startSSOFlow,
          () => { phase = "activate"; },
        );
        if (result === "complete") onAuthenticated();
        else if (result === "cancelled") showError(`${provider.name} sign-in was canceled. Please try again.`);
        else showError(`${provider.name} sign-in needs another step or did not create a session. Complete account setup on the website, then retry.`);
      } else {
        phase = "password";
        const result = await signIn.create({ identifier: email.trim(), password });
        setPassword("");
        if (result.status !== "complete" || !result.createdSessionId) {
          showError("This account requires another verification step. Complete sign-in on the website, then retry.");
          return;
        }
        phase = "activate";
        await setActive({ session: result.createdSessionId });
        onAuthenticated();
      }
    } catch (error) {
      const failure = describeSignInError(error, phase);
      trace("sign-in-failed", { phase, code: failure.code, status: failure.status });
      showError(`${failure.message}\nReference: ${failure.reference}`);
    }
    finally { setPassword(""); setBusy(false); }
  };
  const socialOptions = (blocked: boolean) => providerStatus === "ready" && providers.length === 0 ? null : <>
    {providerStatus === "loading" ? <Text style={styles.text}>Loading sign-in options…</Text> : null}
    {providerStatus === "error" ? <>
      <Text style={styles.text}>Other sign-in options are temporarily unavailable. Continue with email or retry.</Text>
      <Button title="Retry sign-in options" disabled={blocked || busy} onPress={() => setProviderAttempt(value => value + 1)} />
    </> : null}
    {providers.map(provider => <LoginButton key={provider.strategy} label={`Continue with ${provider.name}`} provider={provider} disabled={blocked || busy || !isLoaded || providerStatus !== "ready"} onPress={() => void login(provider)} />)}
  </>;
  if (authView === "recovery") return <PasswordRecovery displayName={config.displayName} styles={styles} mutedColor={styles.loadingText.color} initialEmail={email} onAuthenticated={onAuthenticated} onBack={value => { setEmail(value); setPassword(""); setError(""); setAuthView("signin"); }} />;
  if (authView === "signup") return <EmailSignUp displayName={config.displayName} styles={styles} mutedColor={styles.loadingText.color} externalBusy={busy} socialOptions={socialOptions} onAuthenticated={onAuthenticated} onBack={() => { setPassword(""); setError(""); setAuthView("signin"); }} />;
  return <ScrollView style={{ flex: 1 }} contentContainerStyle={[styles.panel, { flexGrow: 1, justifyContent: "center" }]} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets keyboardDismissMode="interactive">
    <Text style={styles.title}>{config.displayName}</Text>
    <Text style={styles.text}>Sign in with your existing account.</Text>
    {!isLoaded ? <Text style={styles.text}>Connecting to sign-in…</Text> : null}
    <TextInput accessibilityLabel="Email" style={styles.input} autoCapitalize="none" autoComplete="email" keyboardType="email-address" value={email} onChangeText={setEmail} placeholderTextColor={styles.loadingText.color} placeholder="Email" />
    <PasswordField label="Password" inputStyle={styles.input} value={password} onChangeText={setPassword} placeholderColor={styles.loadingText.color} placeholder="Password" editable={!busy} />
    <LoginButton label="Sign in" primary disabled={busy || !isLoaded || !email || !password} onPress={() => void login()} />
    <Button title="Forgot password?" disabled={busy || !isLoaded} onPress={() => { onBegin(); setPassword(""); setError(""); setAuthView("recovery"); }} />
    {socialOptions(false)}
    <Button title="New here? Create account" disabled={busy || !signUpLoaded} onPress={() => { onBegin(); setPassword(""); setError(""); setAuthView("signup"); }} />
    <Button title="App information" onPress={() => { Keyboard.dismiss(); void showAppInformation(); }} />
    {busy ? <ActivityIndicator /> : null}
    {error ? <Text accessibilityRole="alert" style={styles.text}>{error}</Text> : null}
  </ScrollView>;
}

function MobileApp() {
  const systemTheme: ColorTheme = useColorScheme() === "dark" ? "dark" : "light";
  const [webTheme, setWebTheme] = useState<ColorTheme | null>(null);
  const effectiveTheme = webTheme ?? systemTheme;
  const styles = mobileStyles(effectiveTheme);
  const { user } = useUser();
  const { isLoaded, isSignedIn, sessionId, userId, getToken, signOut } = useAuth();
  const [stage, setStage] = useState<"idle" | "handoff" | "content" | "error">("idle");
  const [vaultReady, setVaultReady] = useState(false);
  const [sourceUrl, setSourceUrl] = useState("");
  const [foreground, setForeground] = useState(AppState.currentState === "active");
  const [attempt, setAttempt] = useState(0);
  const [message, setMessage] = useState("");
  const [locallySignedOut, setLocallySignedOut] = useState(false);
  const webview = useRef<WebView>(null);
  const pending = useRef<Handoff | null>(null);
  const generation = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const sent = useRef(new Set<string>());
  const stageRef = useRef(stage);
  stageRef.current = stage;
  const appStateRef = useRef(AppState.currentState);
  const getTokenRef = useRef(getToken);
  getTokenRef.current = getToken;

  useEffect(() => {
    webview.current?.injectJavaScript(systemThemeScript(systemTheme, config.startUrl));
  }, [systemTheme, sourceUrl]);

  const stop = useCallback(() => {
    generation.current++;
    pending.current = null;
    sent.current.clear();
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  }, []);
  const fail = useCallback((reason = "Unable to open your vault. Check your connection and retry.") => {
    stop(); setStage("error"); setSourceUrl("");
    setMessage(reason);
  }, [stop]);

  useEffect(() => {
    stop();
    if (!isLoaded || !isSignedIn || !sessionId || locallySignedOut) { setStage("idle"); setSourceUrl(""); return; }
    const run = generation.current;
    const controller = new AbortController();
    setVaultReady(false); setStage("handoff"); setSourceUrl("");
    let step = "cookies";
    trace("handoff-start");
    timer.current = setTimeout(() => { trace("handoff-timeout", { step }); controller.abort(); fail(); }, 15000);
    void (async () => {
      try {
        await clearWebCookies();
        step = "native-token";
        trace(step);
        const token = await getTokenRef.current({ skipCache: true });
        if (run !== generation.current) return;
        if (!token) { trace("native-token-missing"); fail(); return; }
        step = "issue";
        trace(step);
        const response = await fetch(`${config.primaryOrigin}/api/mobile/handoff`, {
          method: "POST", signal: controller.signal,
          headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
          body: JSON.stringify({ appUuid: config.appUuid }),
        });
        if (!response.ok) {
          // Log only the stage/status, never the token or request/response body.
          let reason = "unknown";
          try {
            const body = await response.json();
            const known = ["App is not enabled for this spike", "Mobile app domain is not active and verified", "Invalid handoff origin", "Session binding mismatch"];
            const index = known.indexOf(body.error);
            if (index >= 0) reason = ["app-not-enabled", "domain-not-ready", "origin-mismatch", "session-mismatch"][index];
          } catch { /* Never log arbitrary response content. */ }
          console.warn("[ChatVault mobile] Handoff request failed", { stage: "issue", status: response.status, reason });
          if (run === generation.current) {
            fail(response.status === 404 || response.status === 405
              ? "Mobile access is not ready for this app yet. Setup needs to be completed."
              : response.status === 403
                ? "Mobile access could not be verified for this app. Retry or sign out and try again."
                : response.status === 401
                  ? "Your sign-in could not be verified. Sign out and sign in again."
                  : "Mobile access is temporarily unavailable. Please try again later.");
          }
          return;
        }
        step = "parse-issue-response";
        trace("issue-response", { status: response.status });
        const handoff = parseHandoff(await response.json(), config);
        if (run !== generation.current) return;
        pending.current = handoff;
        step = "webview";
        trace("handoff-issued");
        setSourceUrl(handoff.handoffUrl);
      } catch { if (run === generation.current) { trace("handoff-exception", { step }); fail(); } }
    })();
    return () => { controller.abort(); stop(); };
  }, [isLoaded, isSignedIn, sessionId, locallySignedOut, attempt, fail, stop]);

  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => {
      const previous = appStateRef.current;
      appStateRef.current = state;
      setForeground(state === "active");
      if (state !== "active") {
        // Cover private content without destroying the authenticated WebView.
        // An interrupted ticket exchange must still restart from scratch.
        if (stageRef.current !== "content") { stop(); setStage("idle"); setSourceUrl(""); }
        return;
      }
      if (previous === "active") return;
      if (stageRef.current !== "content") {
        setAttempt((value) => value + 1);
        return;
      }
      trace("resume-webview-preserved");
      const run = generation.current;
      // Refresh native auth without clearing cookies, changing the WebView key,
      // or navigating away. Existing web requests retain their Clerk checks.
      void getTokenRef.current({ skipCache: true }).then((token) => {
        if (run !== generation.current) return;
        if (!token) { trace("resume-session-missing"); fail("Your sign-in has expired. Sign out and sign in again."); }
        else trace("resume-session-refreshed");
      }).catch(() => {
        if (run !== generation.current) return;
        trace("resume-session-refresh-unavailable");
        fail("Unable to verify your sign-in. Check your connection and retry.");
      });
    });
    return () => subscription.remove();
  }, [stop, fail]);

  const logout = async () => {
    stop(); setSourceUrl(""); setStage("idle"); setLocallySignedOut(true); setWebTheme(null);
    try {
      const token = await getTokenRef.current();
      if (token) {
        const response = await fetch(`${config.primaryOrigin}/api/mobile/sign-out`, {
          method: "POST", headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(5000),
        });
        if (!response.ok) throw new Error();
      }
      setMessage("");
    } catch { setMessage("Signed out on this phone. Remote session revocation could not be confirmed; use account session management on the website."); }
    finally {
      setLocallySignedOut(true);
      await clearWebCookies().catch(() => undefined);
      // signOut may fail offline; local persistence is still locked and cleared.
      await lockNativeCache();
      await signOut().catch(() => undefined);
    }
  };

  const receive = (event: WebViewMessageEvent) => {
    if (stage === "content") {
      const theme = webThemeMessage(event.nativeEvent.data, event.nativeEvent.url, config.startUrl);
      if (theme) { setWebTheme(theme); return; }
      if (!vaultReady && isVaultReady(event.nativeEvent.data, event.nativeEvent.url, config.startUrl)) {
        if (timer.current) clearTimeout(timer.current);
        timer.current = null;
        trace("vault-ready"); setVaultReady(true);
        return;
      }
      try {
        const data = JSON.parse(event.nativeEvent.data);
        if (new URL(event.nativeEvent.url).origin === config.startUrl && data.type === "mobile-session-ended" && data.origin === config.startUrl) void logout();
      } catch { /* Untrusted widget messages are ignored. */ }
      return;
    }
    const handoff = pending.current;
    if (!handoff || stage !== "handoff") return;
    // Inspect only the fixed error type on an explicitly allowed document.
    try {
      const location = documentLocation(event.nativeEvent.url);
      const raw = JSON.parse(event.nativeEvent.data);
      if (raw.type === "mobile-clerk-load-error" && raw.origin === location.origin &&
          ((location.origin === config.primaryOrigin && location.path === "/mobile/handoff") ||
           (location.origin === config.startUrl && location.path === "/mobile/complete"))) {
        trace("clerk-load-error", { ...location,
          code: typeof raw.code === "string" && /^[a-z_]{3,80}$/.test(raw.code) ? raw.code : "unknown",
          categories: Array.isArray(raw.categories) ? raw.categories.filter((v: unknown) => ["satellite", "domain", "handshake", "session", "network", "publishable", "signInUrl", "signUpUrl"].includes(String(v))) : [] });
        return;
      }
      if (raw.type === "mobile-csp" && raw.origin === location.origin &&
          ((location.origin === config.primaryOrigin && location.path === "/mobile/handoff") ||
           (location.origin === config.startUrl && location.path === "/mobile/complete"))) {
        const blocked = typeof raw.blocked === "string" ? documentLocation(raw.blocked) : {};
        trace("webview-csp-blocked", { ...blocked, directive: ["connect-src", "script-src-elem", "script-src", "frame-src", "worker-src"].includes(raw.directive) ? raw.directive : "other" });
        return;
      }
      if (raw.type === "handoff-error" && raw.origin === location.origin &&
          ((location.origin === config.primaryOrigin && location.path === "/mobile/handoff") ||
           (location.origin === config.startUrl && location.path === "/mobile/complete"))) {
        reportMobileFailure("handoff.failed"); trace("webview-handoff-error", location); fail(); return;
      }
    } catch { /* Ignore malformed bridge data. */ }
    const data = parseBridgeMessage(event.nativeEvent.data, event.nativeEvent.url, handoff, config);
    if (!data) return;
    if (data.type === "handoff-ready") {
      trace("bridge-ready", { stage: data.stage });
      const key = String(data.stage);
      if (sent.current.has(key)) return;
      sent.current.add(key);
      const payload = { type: "mobile-handoff", handoffId: handoff.handoffId,
        ...(data.stage === "handoff" ? { ticket: handoff.ticket } : {}) };
      // postMessage reaches only the exact document whose native URL was checked.
      webview.current?.postMessage(JSON.stringify(payload));
      if (data.stage === "handoff") handoff.ticket = "";
    } else if (data.type === "handoff-complete") {
      if (data.userId !== userId) { trace("completion-identity-mismatch"); fail(); return; }
      trace("handoff-complete");
      stop(); setStage("content"); setSourceUrl(config.startUrl);
      timer.current = setTimeout(() => { trace("vault-load-timeout"); fail(); }, 30000);
    }
  };

  return <View style={styles.screen}><StatusBar barStyle={effectiveTheme === "dark" ? "light-content" : "dark-content"} /><SafeAreaView style={styles.screen}>
    {!isLoaded ? null : !isSignedIn || locallySignedOut ? <><SignIn onBegin={() => setMessage("")} onAuthenticated={() => setLocallySignedOut(false)} />{message ? <Text style={styles.signOutNotice}>{message}</Text> : null}</> : <>
      {sourceUrl && (stage === "handoff" || stage === "content") ? <WebView
        key={`${sessionId}:${attempt}`}
        ref={webview}
        style={styles.webview}
        containerStyle={styles.webview}
        source={{ uri: sourceUrl }}
        // Route every URL through our policy. A restrictive originWhitelist
        // would let RN WebView open unmatched URLs in the system browser first.
        originWhitelist={["*"]}
        sharedCookiesEnabled={false}
        thirdPartyCookiesEnabled={false}
        javaScriptCanOpenWindowsAutomatically={false}
        setSupportMultipleWindows={true}
        allowFileAccess={false}
        mixedContentMode="never"
        injectedJavaScriptBeforeContentLoaded={`${surfaceScript(Platform.OS, config.startUrl)}
${systemThemeScript(systemTheme, config.startUrl)}
(() => {
          window.addEventListener('load', () => {
            if (!window.Clerk) return;
            const load = window.Clerk.load.bind(window.Clerk);
            window.Clerk.load = async (...args) => {
              try { return await load(...args); }
              catch (error) {
                const message = String(error?.message || '');
                const categories = ['satellite', 'domain', 'handshake', 'session', 'network', 'publishable', 'signInUrl', 'signUpUrl'].filter(word => message.toLowerCase().includes(word.toLowerCase()));
                const rawCode = error?.errors?.[0]?.code || error?.code;
                const code = typeof rawCode === 'string' && /^[a-z_]{3,80}$/.test(rawCode) ? rawCode : 'unknown';
                window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'mobile-clerk-load-error', origin: location.origin, code, categories }));
                throw error;
              }
            };
          }, { once: true });
          window.addEventListener('securitypolicyviolation', (event) => {
            let blocked = '';
            try { const url = new URL(event.blockedURI); blocked = url.origin + url.pathname; } catch {}
            window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'mobile-csp', origin: location.origin, blocked, directive: event.effectiveDirective }));
          });
        })(); true;`}
        onMessage={receive}
        onLoadStart={(event) => trace("webview-load", documentLocation(event.nativeEvent.url))}
        onLoadEnd={() => {
          webview.current?.injectJavaScript(surfaceScript(Platform.OS, config.startUrl));
          webview.current?.injectJavaScript(systemThemeScript(systemTheme, config.startUrl));
          if (stage !== "content") return;
          webview.current?.injectJavaScript(vaultReadyScript(config.startUrl, userId ?? ""));
          webview.current?.injectJavaScript(webSessionLifecycleScript(config.startUrl, userId ?? ""));
        }}
        onShouldStartLoadWithRequest={(request) => {
          if (request.isTopFrame === false) return true;
          const decision = navigationDecision(request.url, stage === "content" ? "content" : "handoff", config);
          if (decision === "external") { trace("external-navigation", documentLocation(request.url)); void Linking.openURL(request.url).catch(() => undefined); }
          if (decision === "block" && stage === "handoff") { trace("navigation-blocked", documentLocation(request.url)); fail(); }
          return decision === "allow";
        }}
        onOpenWindow={(event) => {
          if (stage !== "content") return;
          const target = event.nativeEvent.targetUrl;
          const decision = navigationDecision(target, "content", config);
          trace("window-navigation", { decision, ...documentLocation(target) });
          // Same-origin popups belong in the authenticated WebView, whose
          // cookies are separate from Safari's cookie store.
          if (decision === "allow") setSourceUrl(target);
          else if (decision === "external") void Linking.openURL(target).catch(() => undefined);
        }}
        onError={(event) => { reportMobileFailure("webview.load"); trace("webview-load-error", { code: event.nativeEvent.code, ...documentLocation(event.nativeEvent.url) }); fail(); }}
        onHttpError={(event) => { if (event.nativeEvent.statusCode >= 500) reportMobileFailure("webview.http"); trace("webview-http-error", { status: event.nativeEvent.statusCode, ...documentLocation(event.nativeEvent.url) }); fail(); }}
        onContentProcessDidTerminate={() => { reportMobileFailure("webview.terminated"); setAttempt((value) => value + 1); }}
        onRenderProcessGone={() => { reportMobileFailure("webview.terminated"); setAttempt((value) => value + 1); }}
      /> : null}
      {!foreground && stage === "content" ? <View pointerEvents="auto" accessibilityLabel="Vault hidden while app is inactive" style={styles.privacyCover} /> : null}
      {stage === "error" ? <View style={styles.panel}>
        <Text style={styles.title}>{config.displayName}</Text>
        <Text accessibilityRole="alert" style={styles.text}>{message}</Text>
        {user?.primaryEmailAddress?.emailAddress ? <Text style={styles.text}>Signed in as {user.primaryEmailAddress.emailAddress}</Text> : null}
        <Button title="Retry" onPress={() => setAttempt((value) => value + 1)} />
        <Button title="Sign out and use another account" onPress={() => void logout()} />
      </View> : null}
    </>}
  </SafeAreaView>
    {(!isLoaded || (isSignedIn && !locallySignedOut && stage !== "error" && !vaultReady)) ? <VaultLoading /> : null}
  </View>;
}

function mobileStyles(theme: ColorTheme) {
  const dark = theme === "dark";
  const background = dark ? config.backgroundColor : "#FFFFFF";
  const foreground = dark ? "#F1F5F9" : "#0F172A";
  return StyleSheet.create({
  screen: { flex: 1, backgroundColor: background },
  panel: { flex: 1, justifyContent: "center", gap: 16, padding: 24 },
  loading: { ...StyleSheet.absoluteFillObject, justifyContent: "center", alignItems: "center", backgroundColor: config.backgroundColor },
  loadingProgress: { position: "absolute", top: "50%", marginTop: 129, alignItems: "center", gap: 24 },
  lockup: { width: 280, height: 210 },
  loadingText: { color: dark ? "#94A3B8" : "#64748B", fontSize: 14 },
  title: { color: foreground, fontSize: 28, fontWeight: "700" },
  text: { color: foreground, padding: 8 },
  signOutNotice: { color: foreground, marginHorizontal: 24, marginTop: 12, marginBottom: 24, lineHeight: 20 },
  input: { backgroundColor: dark ? "#1E293B" : "#F1F5F9", color: foreground, padding: 14, borderRadius: 8 },
  webview: { flex: 1 },
  privacyCover: { ...StyleSheet.absoluteFillObject, backgroundColor: background },
});
}
