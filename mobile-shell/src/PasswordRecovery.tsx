import React, { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Keyboard, Pressable, ScrollView, StyleSheet, Text, TextInput, View, useColorScheme, type StyleProp, type TextStyle, type ViewStyle } from "react-native";
import { useSignIn } from "@clerk/clerk-expo";
import { LoginButton } from "./LoginButton";
import { PasswordField } from "./PasswordField";
import { unlockNativeCache } from "./token-cache";
import { activateRecoveredSession, canResumePasswordRecovery, recoveryFactors, describeRecoveryError, requestPasswordReset, submitNewPassword, verifyPasswordResetCode, type RecoveryAttempt, type RecoveryPhase, type RecoveryFactor } from "./password-recovery";

type Action = "request" | "verify" | "password" | "send_mfa" | "verify_mfa" | "finish";
type Stage = "email" | "code" | "password" | "mfa" | "complete" | "help";
export function PasswordRecovery({ displayName, styles, mutedColor, initialEmail, onBack, onAuthenticated }: {
  displayName: string; initialEmail: string;
  styles: { panel: StyleProp<ViewStyle>; title: StyleProp<TextStyle>; text: StyleProp<TextStyle>; input: StyleProp<TextStyle> };
  mutedColor: string; onBack(email: string): void; onAuthenticated(): void;
}) {
  const { isLoaded, signIn, setActive } = useSignIn();
  const actionColor = useColorScheme() === "dark" ? "#93C5FD" : "#1D4ED8";
  const [stage, setStage] = useState<Stage>("email");
  const [email, setEmail] = useState(initialEmail);
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [signOutOthers, setSignOutOthers] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [action, setAction] = useState<Action | null>(null);
  const [factor, setFactor] = useState<RecoveryFactor | null>(null);
  const [factors, setFactors] = useState<RecoveryFactor[]>([]);
  const [mfaCode, setMfaCode] = useState("");
  const [resendAt, setResendAt] = useState(0);
  const [smsAt, setSmsAt] = useState(0);
  const [now, setNow] = useState(Date.now());
  const inFlight = useRef(false);
  const resumed = useRef(false);
  const passwordAccepted = useRef(false);
  const latestAttempt = useRef<RecoveryAttempt | null>(null);
  const scroll = useRef<ScrollView>(null);
  const busy = action !== null;
  const cooldown = Math.max(0, Math.ceil((resendAt - now) / 1000));
  const smsCooldown = Math.max(0, Math.ceil((smsAt - now) / 1000));
  const text = [styles.text, ui.copy];
  function chooseFactor(attempt: RecoveryAttempt) {
    const choices = recoveryFactors(attempt);
    setFactors(choices);
    setFactor(choices.find(item => item.strategy === "totp") || choices.find(item => item.strategy === "backup_code") || choices[0] || null);
  }
  useEffect(() => {
    if (!isLoaded || resumed.current) return;
    resumed.current = true;
    if (!canResumePasswordRecovery(signIn, initialEmail)) return;
    setEmail(signIn.identifier || initialEmail);
    latestAttempt.current = signIn;
    if (signIn.status === "needs_new_password") setStage("password");
    else if (signIn.status === "needs_second_factor") { setStage("mfa"); chooseFactor(signIn); }
    else { setStage("code"); setNotice("Continue with a reset code, or request a new one below."); }
  }, [isLoaded, signIn, initialEmail]);
  useEffect(() => {
    const frame = requestAnimationFrame(() => scroll.current?.scrollTo({ y: 0, animated: false }));
    return () => cancelAnimationFrame(frame);
  }, [stage, error]);
  useEffect(() => {
    if (!resendAt && !smsAt) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [resendAt, smsAt]);
  async function run(next: Action) {
    if (!isLoaded || inFlight.current) return;
    if (next === "request" && Date.now() < resendAt) return;
    if (next === "send_mfa" && Date.now() < smsAt) return;
    if (next === "password" && password !== confirmation) { setError("The passwords do not match. Check both fields and try again."); return; }
    inFlight.current = true; setAction(next); setError(""); setNotice(""); Keyboard.dismiss();
    let phase: RecoveryPhase = "storage";
    try {
      await unlockNativeCache();
      const advance = async (attempt: RecoveryAttempt) => {
        latestAttempt.current = attempt;
        if (attempt.status === "needs_new_password") setStage("password");
        else if (attempt.status === "needs_second_factor") {
          setStage("mfa"); chooseFactor(attempt); setMfaCode("");
        } else if (attempt.status === "complete" && attempt.createdSessionId) {
          if (!passwordAccepted.current) {
            setStage("help"); setNotice("This verification is complete, but the app could not confirm a password update. Return to sign in, or start recovery again."); return;
          }
          setStage("complete"); phase = "activate";
          if (await activateRecoveredSession(attempt, passwordAccepted.current, setActive)) {
            console.info("[ChatVault mobile] password-recovery-complete"); onAuthenticated();
          }
        } else {
          setStage("help");
          const status = /^[a-z_]{1,40}$/.test(attempt.status || "") ? attempt.status : "unknown";
          setError(`Recovery needs another step. Start again or return to sign in. Reference: recovery_state/${status}`);
        }
      };
      if (next === "request") {
        phase = "request";
        const attempt = await requestPasswordReset(signIn, email);
        latestAttempt.current = attempt;
        passwordAccepted.current = false; setCode(""); setPassword(""); setConfirmation(""); setMfaCode("");
        setEmail(attempt.identifier || email.trim()); setStage("code"); setNow(Date.now()); setResendAt(Date.now() + 30000);
        setNotice("Reset code requested. Check your inbox and spam folder.");
        console.info("[ChatVault mobile] password-reset-code-requested");
      } else if (next === "verify") {
        phase = "code";
        const attempt = await verifyPasswordResetCode(signIn, code);
        setCode(""); console.info("[ChatVault mobile] password-reset-code-verified");
        await advance(attempt);
      } else if (next === "password") {
        phase = "password";
        const attempt = await submitNewPassword(signIn, latestAttempt.current || signIn, password, signOutOthers);
        passwordAccepted.current = true; setPassword(""); setConfirmation("");
        console.info("[ChatVault mobile] password-reset-accepted");
        await advance(attempt);
      } else if (next === "send_mfa") {
        if (factor?.strategy !== "phone_code") return;
        phase = "mfa";
        await signIn.prepareSecondFactor({ strategy: "phone_code", phoneNumberId: factor.phoneNumberId });
        setMfaCode(""); setNow(Date.now()); setSmsAt(Date.now() + 30000); setNotice("Text-message code requested.");
      } else if (next === "verify_mfa") {
        if (!factor) return;
        phase = "mfa";
        const attempt = await signIn.attemptSecondFactor({ strategy: factor.strategy, code: mfaCode.trim() });
        setMfaCode(""); await advance(attempt);
      } else await advance(latestAttempt.current || signIn);
    } catch (cause) {
      const failure = describeRecoveryError(cause, phase);
      console.info("[ChatVault mobile] password-recovery-failed", { phase, code: failure.code, status: failure.status });
      setError(`${failure.message}\nReference: ${failure.reference}`);
    } finally { inFlight.current = false; setAction(null); }
  }
  function restart() { setStage("email"); setCode(""); setPassword(""); setConfirmation(""); setMfaCode(""); setError(""); setNotice(""); setResendAt(0); setSmsAt(0); passwordAccepted.current = false; latestAttempt.current = null; }
  const link = (label: string, onPress: () => void, disabled = busy) => <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled }} disabled={disabled} onPress={onPress} style={({ pressed }) => [ui.link, (pressed || disabled) && { opacity: 0.5 }]}><Text style={{ color: actionColor, fontSize: 15, fontWeight: "600", textAlign: "center" }}>{label}</Text></Pressable>;
  return <ScrollView ref={scroll} style={{ flex: 1 }} contentContainerStyle={[styles.panel, ui.page]} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets keyboardDismissMode="interactive">
    <Text style={[...text, { color: mutedColor }]}>{displayName}</Text>
    <Text accessibilityRole="header" style={[styles.title, ui.heading]}>{stage === "email" ? "Reset your password" : stage === "code" ? "Check your email" : stage === "password" ? "Choose a new password" : stage === "mfa" ? "Verify it’s you" : stage === "complete" ? "Password updated" : "Continue recovery"}</Text>
    {!isLoaded && <Text style={text}>Connecting to account recovery…</Text>}
    {error ? <View style={ui.error}><Text accessibilityRole="alert" selectable style={text}>{error}</Text></View> : null}
    {notice ? <Text accessibilityLiveRegion="polite" style={text}>{notice}</Text> : null}
    {(stage === "password" || stage === "mfa") && <Text selectable style={[...text, { color: mutedColor }]}>{email}</Text>}
    {stage === "email" ? <>
      <Text style={text}>Use the email for your app account. This does not change your Google or Microsoft password.</Text>
      <Text style={text}>Email</Text><TextInput accessibilityLabel="Recovery email" style={[styles.input, ui.input]} value={email} onChangeText={setEmail} editable={!busy} autoCapitalize="none" autoCorrect={false} autoComplete="email" keyboardType="email-address" placeholderTextColor={mutedColor} placeholder="you@example.com" />
      <LoginButton label={action === "request" ? "Requesting code…" : "Send reset code"} primary disabled={busy || !isLoaded || !email.trim()} onPress={() => void run("request")} />
      <Text style={[...text, { color: mutedColor }]}>Usually sign in with Google or Microsoft? Return to sign in and continue with that provider.</Text>
    </> : stage === "code" ? <>
      <Text selectable style={text}>Reset code for {email}</Text>{link("Change email", restart)}
      <Text style={text}>Email reset code</Text><TextInput accessibilityLabel="Password reset code" style={[styles.input, ui.input, ui.code]} value={code} onChangeText={v => setCode(v.replace(/\s/g, ""))} editable={!busy} autoCapitalize="none" autoCorrect={false} keyboardType="number-pad" autoComplete="one-time-code" textContentType="oneTimeCode" placeholderTextColor={mutedColor} placeholder="Code" />
      <LoginButton label={action === "verify" ? "Verifying…" : "Verify reset code"} primary disabled={busy || !isLoaded || !code.trim()} onPress={() => void run("verify")} />
      {link(cooldown ? `Request another code in ${cooldown}s` : "Resend reset code", () => void run("request"), busy || !isLoaded || cooldown > 0)}
    </> : stage === "password" ? <>
      <Text style={text}>New password</Text><PasswordField label="New password" newPassword inputStyle={[styles.input, ui.input]} placeholder="Create a new password" placeholderColor={mutedColor} value={password} onChangeText={setPassword} editable={!busy} />
      <Text style={text}>Confirm password</Text><PasswordField label="Confirm new password" newPassword inputStyle={[styles.input, ui.input]} placeholder="Re-enter password" placeholderColor={mutedColor} value={confirmation} onChangeText={setConfirmation} editable={!busy} />
      <Pressable accessibilityRole="checkbox" accessibilityLabel="Sign out other devices and browsers" accessibilityState={{ checked: signOutOthers, disabled: busy }} disabled={busy} onPress={() => setSignOutOthers(v => !v)} style={ui.checkboxRow}><View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[ui.checkbox, { borderColor: actionColor, backgroundColor: signOutOthers ? actionColor : "transparent" }]}>{signOutOthers && <Text style={ui.checkmark}>✓</Text>}</View><Text style={[...text, { flex: 1 }]}>Sign out other devices and browsers</Text></Pressable>
      <Text style={[...text, { color: mutedColor }]}>Recommended for recovery. Connector access tokens are managed separately.</Text>
      <LoginButton label={action === "password" ? "Updating password…" : "Update password"} primary disabled={busy || !isLoaded || !password || !confirmation} onPress={() => void run("password")} />
    </> : stage === "mfa" ? <>
      <Text style={text}>This account requires an additional verification step to finish recovery.</Text>
      {factors.map((item, index) => <React.Fragment key={`${item.strategy}-${index}`}>{link(item.strategy === "totp" ? "Use authenticator app" : item.strategy === "backup_code" ? "Use a backup code" : `Use text message ${item.safeIdentifier}`, () => { setFactor(item); setMfaCode(""); setError(""); setNotice(""); })}</React.Fragment>)}
      {factor ? <>
        <Text style={text}>{factor.strategy === "totp" ? "Authenticator code" : factor.strategy === "backup_code" ? "Backup code" : `Text-message code ${factor.safeIdentifier}`}</Text>
        <TextInput accessibilityLabel="Additional verification code" style={[styles.input, ui.input]} value={mfaCode} onChangeText={v => setMfaCode(v.replace(/\s/g, ""))} editable={!busy} autoCapitalize="none" autoCorrect={false} keyboardType={factor.strategy === "backup_code" ? "default" : "number-pad"} placeholderTextColor={mutedColor} placeholder="Verification code" />
        {factor.strategy === "phone_code" && link(smsCooldown ? `Request another text in ${smsCooldown}s` : "Send text-message code", () => void run("send_mfa"), busy || !isLoaded || smsCooldown > 0)}
        <LoginButton label="Finish verification" primary disabled={busy || !isLoaded || !mfaCode.trim()} onPress={() => void run("verify_mfa")} />
      </> : <Text style={text}>No supported verification method is available. Return to sign in or manage recovery through your account support.</Text>}
    </> : stage === "complete" ? <LoginButton label="Continue to your account" primary disabled={busy || !isLoaded} onPress={() => void run("finish")} /> : link("Start recovery again", restart)}
    {(stage === "code" || stage === "password" || stage === "mfa") && link("Start recovery again", restart)}
    {link("Back to sign in", () => onBack(email))}
    {busy && <ActivityIndicator accessibilityLabel="Recovering account" />}
  </ScrollView>;
}
const ui = StyleSheet.create({
  page: { flexGrow: 1, justifyContent: "flex-start", paddingTop: 28, paddingBottom: 32 },
  heading: { fontSize: 26, lineHeight: 32 }, copy: { padding: 0, fontSize: 15, lineHeight: 22 },
  input: { fontSize: 16, minHeight: 50 }, code: { fontSize: 20, letterSpacing: 3, textAlign: "center" },
  error: { borderWidth: 1, borderColor: "#DC2626", borderRadius: 10, padding: 12 },
  checkboxRow: { minHeight: 44, flexDirection: "row", alignItems: "center", gap: 10 },
  checkbox: { width: 22, height: 22, borderWidth: 1.5, borderRadius: 4, alignItems: "center", justifyContent: "center" },
  checkmark: { color: "#FFFFFF", fontSize: 16, fontWeight: "700" },
  link: { minHeight: 44, justifyContent: "center", paddingHorizontal: 8, paddingVertical: 10 },
});
