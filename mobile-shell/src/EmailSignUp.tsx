import React, { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Keyboard, Pressable, ScrollView, StyleSheet, Text, TextInput, View, useColorScheme, type StyleProp, type TextStyle, type ViewStyle } from "react-native";
import { useSignUp } from "@clerk/clerk-expo";
import { PasswordField } from "./PasswordField";
import { LoginButton } from "./LoginButton";
import { unlockNativeCache } from "./token-cache";
import { activateVerifiedSignUp, beginEmailRegistration, canResumeEmailRegistration, describeSignUpError, signUpDiagnostics, signUpStep, type SignUpAttempt, type SignUpPhase } from "./sign-up";

type Action = "create" | "verify" | "send" | "finish" | "check";
type Delivery = "unknown" | "sending" | "requested" | "uncertain";

export function EmailSignUp({ displayName, styles, mutedColor, onBack, onAuthenticated, socialOptions, externalBusy }: {
  displayName: string;
  styles: { panel: StyleProp<ViewStyle>; title: StyleProp<TextStyle>; text: StyleProp<TextStyle>; input: StyleProp<TextStyle> };
  mutedColor: string;
  onBack(): void;
  onAuthenticated(): void;
  socialOptions(disabled: boolean): React.ReactNode;
  externalBusy: boolean;
}) {
  const { isLoaded, signUp, setActive } = useSignUp();
  const actionColor = useColorScheme() === "dark" ? "#93C5FD" : "#1D4ED8";
  const [stage, setStage] = useState<"form" | "verify" | "complete" | "help">("form");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [action, setAction] = useState<Action | null>(null);
  const [delivery, setDelivery] = useState<Delivery>("unknown");
  const scroll = useRef<ScrollView>(null);
  const inFlight = useRef(false);
  const resumed = useRef(false);
  const [resendAt, setResendAt] = useState(0);
  const [now, setNow] = useState(Date.now());
  const pending = action !== null || externalBusy;
  const resendSeconds = Math.max(0, Math.ceil((resendAt - now) / 1000));
  useEffect(() => {
    if (!isLoaded || resumed.current) return;
    resumed.current = true;
    if (!signUp.status) return;
    const step = signUpStep(signUp);
    if (step === "complete") { setEmail(signUp.emailAddress || ""); setStage("complete"); }
    else if (step === "expired") setNotice("Your previous registration expired. Start again with your email.");
    else if (canResumeEmailRegistration(signUp)) {
      setEmail(signUp.emailAddress || "");
      setStage(signUp.verifications.emailAddress?.status === "verified" ? "help" : "verify");
      setNotice("Your registration is still pending. You can continue here.");
    }
  }, [isLoaded, signUp]);
  useEffect(() => {
    const frame = requestAnimationFrame(() => scroll.current?.scrollTo({ y: 0, animated: false }));
    return () => cancelAnimationFrame(frame);
  }, [stage, error]);
  useEffect(() => {
    if (!resendAt) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [resendAt]);
  async function run(nextAction: Action) {
    if (!isLoaded || inFlight.current || externalBusy) return;
    if (nextAction === "send" && Date.now() < resendAt) return;
    if (nextAction === "create" && password !== confirmation) { setError("The passwords do not match. Check both fields and try again."); return; }
    inFlight.current = true; setAction(nextAction); setError(""); setNotice(""); Keyboard.dismiss();
    let phase: SignUpPhase = "storage";
    const requested = () => {
      setDelivery("requested"); setCode(""); setNow(Date.now()); setResendAt(Date.now() + 30000);
      console.info("[ChatVault mobile] sign-up-code-requested");
    };
    try {
      await unlockNativeCache();
      const finish = async (attempt: SignUpAttempt) => {
        const step = signUpStep(attempt);
        if (step === "complete") {
          setStage("complete"); setCode(""); phase = "activate";
          if (await activateVerifiedSignUp(attempt, setActive)) onAuthenticated();
        } else if (step === "expired") {
          setStage("form"); setCode(""); setDelivery("unknown");
          setError("This registration expired. Enter your details to start again.");
        } else if (attempt.verifications.emailAddress?.status !== "verified" && attempt.emailAddress) setStage("verify");
        else {
          const detail = signUpDiagnostics(attempt);
          console.info("[ChatVault mobile] sign-up-requirements", detail);
          setStage("help");
          setError(`Your registration needs another step. Retry setup below. If this continues, report this reference: signup_requirements/${detail.status}/${detail.fields.join(",") || "unknown"}`);
        }
      };
      if (nextAction === "create") {
        phase = "create";
        const result = await beginEmailRegistration(signUp, { emailAddress: email.trim(), password }, attempt => {
          console.info("[ChatVault mobile] sign-up-attempt-created", signUpDiagnostics(attempt));
          setPassword(""); setConfirmation(""); setCode(""); setResendAt(0);
          setEmail(attempt.emailAddress || email.trim()); setStage("verify"); setDelivery("sending");
          phase = "send_code";
        });
        if (result.codeRequested) requested();
        if (!result.codeRequested || result.attempt.verifications.emailAddress?.status === "verified") await finish(result.attempt);
      } else if (nextAction === "send") {
        phase = "send_code";
        if (signUpStep(signUp) === "expired") { await finish(signUp); return; }
        setDelivery("sending");
        const prepared = await signUp.prepareEmailAddressVerification({ strategy: "email_code" });
        requested();
        if (prepared.verifications.emailAddress?.status === "verified") await finish(prepared);
      } else if (nextAction === "verify") {
        phase = "verify";
        await finish(await signUp.attemptEmailAddressVerification({ code: code.trim() }));
      } else {
        phase = "verify";
        await finish(await signUp.reload());
      }
    } catch (cause) {
      if (phase === "send_code") setDelivery("uncertain");
      const failure = describeSignUpError(cause, phase);
      console.info("[ChatVault mobile] sign-up-failed", { phase, code: failure.code, status: failure.status });
      setError(`${failure.message}\nReference: ${failure.reference}`);
    } finally { inFlight.current = false; setAction(null); }
  }
  function changeEmail() {
    setStage("form"); setCode(""); setPassword(""); setConfirmation(""); setError(""); setNotice(""); setDelivery("unknown"); setResendAt(0);
  }
  const text = [styles.text, ui.copy];
  const providerOptions = socialOptions(pending);
  return <ScrollView ref={scroll} style={{ flex: 1 }} contentContainerStyle={[styles.panel, ui.page]} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets keyboardDismissMode="interactive">
    <Text style={[...text, { color: mutedColor }]}>{displayName}</Text>
    <Text accessibilityRole="header" style={[styles.title, ui.heading]}>{stage === "form" ? "Create account" : stage === "verify" ? "Verify your email" : stage === "complete" ? "Email verified" : "Complete account setup"}</Text>
    {!isLoaded && <Text style={text}>Connecting to account setup…</Text>}
    {error ? <View style={ui.error}><Text accessibilityRole="alert" selectable style={text}>{error}</Text></View> : null}
    {notice ? <Text accessibilityLiveRegion="polite" style={text}>{notice}</Text> : null}
    {stage === "form" ? <>
      {providerOptions ? <View style={ui.group}>{providerOptions}</View> : null}
      <Text style={[...text, ui.sectionTitle]}>Create with email</Text>
      <View style={ui.group}>
        <Text style={text}>Email</Text>
        <TextInput accessibilityLabel="Email" style={[styles.input, ui.input]} autoCapitalize="none" autoCorrect={false} autoComplete="email" keyboardType="email-address" value={email} onChangeText={setEmail} editable={!pending} placeholderTextColor={mutedColor} placeholder="you@example.com" />
      </View>
      <View style={ui.group}><Text style={text}>Password</Text><PasswordField label="New password" inputStyle={[styles.input, ui.input]} newPassword value={password} onChangeText={setPassword} editable={!pending} placeholderColor={mutedColor} placeholder="Create a password" /></View>
      <View style={ui.group}><Text style={text}>Confirm password</Text><PasswordField label="Confirm password" inputStyle={[styles.input, ui.input]} newPassword value={confirmation} onChangeText={setConfirmation} editable={!pending} placeholderColor={mutedColor} placeholder="Re-enter password" /></View>
      <LoginButton label={action === "create" ? "Creating account…" : "Create account"} primary disabled={pending || !isLoaded || !email.trim() || !password || !confirmation} onPress={() => void run("create")} />
      <Text style={[...text, { color: mutedColor }]}>Next, verify your email with a code.</Text>
    </> : stage === "verify" ? <>
      <View style={ui.group}><Text style={text}>Email address</Text><Text style={[...text, ui.destination]}>{email}</Text><ActionLink label="Change email" color={actionColor} disabled={pending} onPress={changeEmail} /></View>
      <Text accessibilityLiveRegion="polite" style={text}>{delivery === "sending" ? "Requesting your verification code…" : delivery === "requested" ? "A verification code was requested. Check your inbox and spam folder." : delivery === "uncertain" ? "You can still enter a code if it arrives, or send a new one below." : "If you haven’t received a code, request one below."}</Text>
      <View style={ui.group}><Text style={text}>Verification code</Text><TextInput accessibilityLabel="Email verification code" style={[styles.input, ui.input, ui.code]} value={code} onChangeText={value => setCode(value.replace(/\s/g, ""))} keyboardType="number-pad" autoComplete="one-time-code" textContentType="oneTimeCode" autoCapitalize="none" editable={!pending} placeholderTextColor={mutedColor} placeholder="Code" /></View>
      <LoginButton label={action === "verify" ? "Verifying…" : "Verify email and continue"} primary disabled={pending || !isLoaded || !code.trim()} onPress={() => void run("verify")} />
      <ActionLink label={resendSeconds ? `Request another code in ${resendSeconds}s` : delivery === "requested" ? "Resend code" : "Send verification code"} color={actionColor} disabled={pending || !isLoaded || resendSeconds > 0} onPress={() => void run("send")} />
    </> : stage === "complete" ? <LoginButton label={action === "finish" ? "Signing in…" : "Continue to your account"} primary disabled={pending || !isLoaded} onPress={() => void run("finish")} /> : <>
      <Text style={text}>Registration has not finished. Your account will open only after all required checks succeed.</Text>
      <LoginButton label="Retry account setup" primary disabled={pending || !isLoaded} onPress={() => void run("check")} />
      <ActionLink label="Use a different email" color={actionColor} disabled={pending} onPress={changeEmail} />
    </>}
    {stage === "complete" && <ActionLink label="Use a different email" color={actionColor} disabled={pending} onPress={changeEmail} />}
    <ActionLink label="Already have an account? Sign in" color={actionColor} disabled={pending} onPress={onBack} />
    {pending && <ActivityIndicator accessibilityLabel="Setting up account" />}
  </ScrollView>;
}
function ActionLink({ label, color, disabled, onPress }: { label: string; color: string; disabled: boolean; onPress(): void }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled }} disabled={disabled} onPress={onPress} style={({ pressed }) => [ui.link, (pressed || disabled) && { opacity: 0.5 }]}><Text style={{ color, fontSize: 15, fontWeight: "600", textAlign: "center" }}>{label}</Text></Pressable>;
}
const ui = StyleSheet.create({
  page: { flexGrow: 1, justifyContent: "flex-start", paddingTop: 28, paddingBottom: 32 },
  heading: { fontSize: 26, lineHeight: 32 },
  copy: { padding: 0, fontSize: 15, lineHeight: 22 },
  sectionTitle: { fontWeight: "600", marginTop: 4 },
  group: { gap: 8 },
  input: { fontSize: 16, minHeight: 50 },
  code: { fontSize: 20, letterSpacing: 3, textAlign: "center" },
  destination: { fontWeight: "600" },
  error: { borderWidth: 1, borderColor: "#DC2626", borderRadius: 10, padding: 12 },
  link: { minHeight: 44, justifyContent: "center", paddingHorizontal: 8, paddingVertical: 10 },
});
