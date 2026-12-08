import React, { useState } from "react";
import { Image, Pressable, StyleSheet, Text, View } from "react-native";
import type { SocialProvider } from "./social-providers";
import { bundledProviderIcons } from "./provider-icons";

/** Consistent touch target; enabled providers stay dynamic while common logos work offline. */
export function LoginButton({ label, provider, primary = false, disabled, onPress }: {
  label: string;
  provider?: SocialProvider;
  primary?: boolean;
  disabled: boolean;
  onPress(): void;
}) {
  const [failedLogo, setFailedLogo] = useState<string | undefined>();
  const logo = provider ? bundledProviderIcons[provider.strategy] ?? provider.logoUrl : undefined;
  const showLogo = logo && logo !== failedLogo;
  return <Pressable
    accessibilityRole="button"
    accessibilityLabel={label}
    accessibilityState={{ disabled }}
    disabled={disabled}
    onPress={onPress}
    style={({ pressed }) => [styles.button, primary ? styles.primary : styles.social, pressed && !disabled && styles.pressed, disabled && styles.disabled]}
  >
    {provider ? <View style={styles.icon} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {showLogo ? <Image source={{ uri: logo }} style={styles.image} resizeMode="contain" accessible={false} onError={() => setFailedLogo(logo)} />
        : <Text style={styles.initial}>{provider.name.slice(0, 1).toUpperCase()}</Text>}
    </View> : null}
    <Text style={[styles.label, primary && styles.primaryLabel]}>{label}</Text>
    {provider ? <View style={styles.icon} pointerEvents="none" /> : null}
  </Pressable>;
}

const styles = StyleSheet.create({
  button: { minHeight: 54, borderRadius: 12, borderWidth: 1, paddingHorizontal: 18, paddingVertical: 14, flexDirection: "row", alignItems: "center", gap: 12 },
  social: { backgroundColor: "#FFFFFF", borderColor: "#CBD5E1", shadowColor: "#0F172A", shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.05, shadowRadius: 3, elevation: 1 },
  primary: { backgroundColor: "#2563EB", borderColor: "#2563EB" },
  label: { flex: 1, color: "#182230", fontSize: 16, lineHeight: 22, fontWeight: "600", textAlign: "center" },
  primaryLabel: { color: "#FFFFFF" },
  icon: { width: 24, height: 24, alignItems: "center", justifyContent: "center" },
  image: { width: 22, height: 22 },
  initial: { color: "#475569", fontSize: 17, fontWeight: "700" },
  pressed: { opacity: 0.8 },
  disabled: { opacity: 0.45 },
});
