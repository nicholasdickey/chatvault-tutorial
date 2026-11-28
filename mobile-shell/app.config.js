import { readFileSync, existsSync } from "node:fs";
import { createHash } from "node:crypto";
import { validateMobileConfig } from "./src/mobile-config.js";

const raw = readFileSync("./mobile-config.json", "utf8");
const mobile = validateMobileConfig(JSON.parse(raw));
if (mobile.clerkPublishableKey && process.env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY &&
    mobile.clerkPublishableKey !== process.env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY) {
  throw new Error("The build/update Clerk key must match the app snapshot");
}
mobile.clerkPublishableKey ||= process.env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY;
if (!mobile.clerkPublishableKey?.match(/^pk_(live|test)_[A-Za-z0-9_-]+$/)) {
  throw new Error("Configure the Clerk publishable key before building");
}
for (const asset of [mobile.icon, mobile.adaptiveForeground]) {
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
  plugins: ["expo-secure-store", ["expo-splash-screen", {
    image: mobile.icon, backgroundColor: mobile.backgroundColor, imageWidth: 160,
  }]],
  extra: { mobile, configHash: createHash("sha256").update(JSON.stringify(mobile)).digest("hex"), eas: { projectId: mobile.easProjectId } },
};

// The build profile embeds its update channel. Never override it at runtime.
// Verified app links remain off; Clerk uses exact observed handshake paths.
export default config;
