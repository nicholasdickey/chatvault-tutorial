import { readFileSync, existsSync } from "node:fs";
import { createHash } from "node:crypto";
import { validateMobileConfig } from "./src/mobile-config.js";
import { appVariant } from "./src/app-variant.js";

const raw = readFileSync("./mobile-config.json", "utf8");
const variant = process.env.APP_VARIANT || "production";
const mobile = validateMobileConfig(appVariant(validateMobileConfig(JSON.parse(raw)), variant));
if (mobile.clerkPublishableKey && process.env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY &&
    mobile.clerkPublishableKey !== process.env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY) {
  throw new Error("The build/update Clerk key must match the app snapshot");
}
mobile.clerkPublishableKey ||= process.env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY;
if (!mobile.clerkPublishableKey?.match(/^pk_(live|test)_[A-Za-z0-9_-]+$/)) {
  throw new Error("Configure the Clerk publishable key before building");
}
for (const asset of [mobile.icon, mobile.adaptiveForeground, "./assets/splash-mark.png", "./assets/splash-lockup.png"]) {
  if (!existsSync(asset)) throw new Error(`Missing generated mobile asset: ${asset}`);
}

/** @type {import('expo/config').ExpoConfig} */
const config = {
  name: mobile.displayName,
  slug: mobile.slug,
  owner: mobile.easOwner,
  version: "0.1.0",
  runtimeVersion: { policy: "fingerprint" },
  updates: {
    url: `https://u.expo.dev/${mobile.easProjectId}`,
    checkAutomatically: "ON_LOAD",
    fallbackToCacheTimeout: 0,
  },
  scheme: mobile.scheme,
  orientation: "portrait",
  icon: mobile.icon,
  ios: { bundleIdentifier: mobile.iosBundleId, supportsTablet: false },
  android: {
    package: mobile.androidApplicationId,
    adaptiveIcon: { foregroundImage: mobile.adaptiveForeground, backgroundColor: mobile.backgroundColor },
  },
  plugins: [
    ...(process.env.EXPO_PUBLIC_SENTRY_DSN && process.env.SENTRY_ORG && process.env.SENTRY_PROJECT
      ? [["@sentry/react-native/expo", {
          organization: process.env.SENTRY_ORG,
          project: process.env.SENTRY_PROJECT,
          experimental_android: {
            enableAndroidGradlePlugin: true,
            uploadNativeSymbols: true,
            autoUploadNativeSymbols: true,
            includeNativeSources: false,
            includeSourceContext: false,
          },
        }]]
      : []),
    "expo-secure-store", ["expo-dev-client", { addGeneratedScheme: variant === "development" }], ["expo-splash-screen", {
    image: "./assets/splash-mark.png", backgroundColor: "#0F172A", imageWidth: 224,
    ios: { image: "./assets/splash-lockup.png", imageWidth: 280, dark: { image: "./assets/splash-lockup.png", backgroundColor: "#0F172A" } },
    dark: { image: "./assets/splash-mark.png", backgroundColor: "#0F172A" },
  }]],
  extra: { mobile, appVariant: variant, configHash: createHash("sha256").update(JSON.stringify(mobile)).digest("hex"), eas: { projectId: mobile.easProjectId } },
};

// The build profile embeds its update channel. Never override it at runtime.
// Verified app links remain off; Clerk uses exact observed handshake paths.
export default config;
