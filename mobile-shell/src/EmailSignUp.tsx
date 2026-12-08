import React, { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Button, Keyboard, ScrollView, Text, TextInput, type StyleProp, type TextStyle, type ViewStyle } from "react-native";
import { useSignUp } from "@clerk/clerk-expo";
import { PasswordField } from "./PasswordField";
import { LoginButton } from "./LoginButton";
import { unlockNativeCache } from "./token-cache";
import { activateVerifiedSignUp, describeSignUpError, signUpStep, type SignUpAttempt, type SignUpPhase } from "./sign-up";

export function EmailSignUp({ displayName, styles, mutedColor, onBack, onAuthenticated, socialOptions, openWebsite, externalBusy }: {
  displayName: string;
  styles: { panel: StyleProp<ViewStyle>; title: StyleProp<TextStyle>; text: StyleProp<TextStyle>; input: StyleProp<TextStyle> };
  mutedColor: string;
  onBack(): void;
  onAuthenticated(): void;
  socialOptions(disabled: boolean): React.ReactNode;
  externalBusy: boolean;
  openWebsite(): void;
}) {
  const { isLoaded, signUp, setActive } = useSignUp();
  const [stage, setStage] = useState<"form" | "verify" | "complete" | "unsupported">("form");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);
  const resumed = useRef(false);
  const [resendAt, setResendAt] = useState(0);
  const [now, setNow] = useState(Date.now());
  const pending = busy || externalBusy;
  const resendSeconds = Math.max(0, Math.ceil((resendAt - now) / 1000));
  useEffect(() => {
    if (!isLoaded || resumed.current) return;
    resumed.current = true;
    if (signUp.status) {
      const step = signUpStep(signUp);
      if (step === "verify" || step === "complete") {
        setEmail(signUp.emailAddress || ""); setStage(step);
        setNotice(step === "verify" ? "Continue with the code already sent, or request a new one." : "Your email is verified. Finish signing in to continue.");
      } else if (step === "expired") setNotice("The previous sign-up attempt expired. Enter your details to start again.");
    }
  }, [isLoaded, signUp]);
  useEffect(() => {
    if (!resendAt) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [resendAt]);
  async function run(action: "create" | "verify" | "resend" | "finish") {
    if (!isLoaded || inFlight.current || externalBusy) return;
    if (action === "resend" && Date.now() < resendAt) return;
    if (action === "create" && password !== confirmation) { setError("The passwords do not match."); return; }
    inFlight.current = true; setBusy(true); setError(""); setNotice(""); Keyboard.dismiss();
    let phase: SignUpPhase = "storage";
    try {
      await unlockNativeCache();
      const finish = async (attempt: SignUpAttempt) => {
        const step = signUpStep(attempt);
        if (step === "complete") {
          setStage("complete"); phase = "activate";
          if (await activateVerifiedSignUp(attempt, setActive)) onAuthenticated();
        } else if (step === "verify") setStage("verify");
        else if (step === "expired") { setStage("form"); setCode(""); setError("This sign-up attempt expired. Enter your details to start again."); }
        else {
          const fields = [...attempt.missingFields, ...attempt.unverifiedFields].filter(field => /^[a-z_]{1,40}$/.test(field));
          const status = /^[a-z_]{1,40}$/.test(attempt.status || "") ? attempt.status : "unknown";
          console.info("[ChatVault mobile] sign-up-requirements", { status, fields, hasPassword: attempt.hasPassword, emailVerified: attempt.verifications.emailAddress?.status === "verified", hasSession: !!attempt.createdSessionId });
          setStage("unsupported"); setError(`Account setup needs another step. Reference: signup_requirements/${status}/${fields.join(",") || "unknown"}. You can finish setup on the website, then return to sign in.`);
        }
        return step;
      };
      if (action === "create") {
        phase = "create";
        const attempt = await signUp.create({ emailAddress: email.trim(), password });
        setPassword(""); setConfirmation(""); setCode(""); setResendAt(0);
        setEmail(attempt.emailAddress || email.trim());
        if (await finish(attempt) === "verify") {
          phase = "send_code";
          await signUp.prepareEmailAddressVerification({ strategy: "email_code" });
          setNotice("We sent a verification code to your email."); setNow(Date.now()); setResendAt(Date.now() + 30000);
        }
      } else if (action === "verify") {
        phase = "verify";
        await finish(await signUp.attemptEmailAddressVerification({ code: code.trim() }));
        setCode("");
      } else if (action === "resend") {
        phase = "send_code";
        if (signUpStep(signUp) === "expired") { await finish(signUp); return; }
        await signUp.prepareEmailAddressVerification({ strategy: "email_code" });
        setCode(""); setNotice("A new verification code was sent. Use the newest code."); setNow(Date.now()); setResendAt(Date.now() + 30000);
      } else await finish(signUp);
    } catch (cause) {
      const failure = describeSignUpError(cause, phase);
      // No email, password, code, session identifier, or provider exception is logged.
      console.info("[ChatVault mobile] sign-up-failed", { phase, code: failure.code, status: failure.status });
      setError(`${failure.message}\nReference: ${failure.reference}`);
    } finally { inFlight.current = false; setBusy(false); }
  }
  function changeEmail() {
    setStage("form"); setCode(""); setPassword(""); setConfirmation(""); setError(""); setNotice(""); setResendAt(0);
  }
  return <ScrollView style={{ flex: 1 }} contentContainerStyle={[styles.panel, { flexGrow: 1, justifyContent: "center" }]} keyboardShouldPersistTaps="handled">
    <Text style={styles.title}>{displayName}</Text>
    <Text accessibilityRole="header" style={styles.text}>{stage === "form" ? "Create your account" : stage === "complete" ? "Email verified" : "Verify your email"}</Text>
    {!isLoaded && <Text style={styles.text}>Connecting to account setup…</Text>}
    {stage === "form" ? <>
      <TextInput accessibilityLabel="Email" style={styles.input} autoCapitalize="none" autoComplete="email" keyboardType="email-address" value={email} onChangeText={setEmail} editable={!pending} placeholderTextColor={mutedColor} placeholder="Email" />
      <PasswordField label="New password" inputStyle={styles.input} newPassword value={password} onChangeText={setPassword} editable={!pending} placeholderColor={mutedColor} placeholder="Password" />
      <PasswordField label="Confirm password" inputStyle={styles.input} newPassword value={confirmation} onChangeText={setConfirmation} editable={!pending} placeholderColor={mutedColor} placeholder="Confirm password" />
      <Text style={styles.text}>Use a strong, unique password. We’ll email you a code to verify your address.</Text>
      <LoginButton label="Create account" primary disabled={pending || !isLoaded || !email.trim() || !password || !confirmation} onPress={() => void run("create")} />
      {socialOptions(pending)}
    </> : stage === "verify" ? <>
      <Text style={styles.text}>Enter the verification code sent to {email}.</Text>
      <TextInput accessibilityLabel="Email verification code" style={styles.input} value={code} onChangeText={value => setCode(value.replace(/\s/g, ""))} keyboardType="number-pad" autoComplete="one-time-code" textContentType="oneTimeCode" autoCapitalize="none" editable={!pending} placeholderTextColor={mutedColor} placeholder="Verification code" />
      <LoginButton label="Verify email and continue" primary disabled={pending || !isLoaded || !code.trim()} onPress={() => void run("verify")} />
      <Button title={resendSeconds ? `Resend code in ${resendSeconds}s` : "Resend code"} disabled={pending || !isLoaded || resendSeconds > 0} onPress={() => void run("resend")} />
      <Button title="Use a different email" disabled={pending} onPress={changeEmail} />
    </> : stage === "complete" ? <LoginButton label="Finish signing in" primary disabled={pending || !isLoaded} onPress={() => void run("finish")} /> : <Button title="Finish setup on website" disabled={pending} onPress={openWebsite} />}
    {stage === "complete" && <Button title="Use a different email" disabled={pending} onPress={changeEmail} />}
    <Button title="Already have an account? Sign in" disabled={pending} onPress={onBack} />
    {pending && <ActivityIndicator accessibilityLabel="Setting up account" />}
    {notice ? <Text accessibilityLiveRegion="polite" style={styles.text}>{notice}</Text> : null}
    {error ? <Text accessibilityRole="alert" style={styles.text}>{error}</Text> : null}
  </ScrollView>;
}
