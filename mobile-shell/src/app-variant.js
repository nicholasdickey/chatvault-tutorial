// Keep this module plain JS: Expo/EAS evaluates config outside the RN runtime.
export function appVariant(snapshot, variant = "production") {
  if (!["development", "production"].includes(variant)) throw new Error("Unknown APP_VARIANT");
  if (variant === "production") return { ...snapshot };
  return {
    ...snapshot,
    displayName: `Dev · ${snapshot.displayName}`,
    iosBundleId: `${snapshot.iosBundleId}.dev`,
    androidApplicationId: `${snapshot.androidApplicationId}.dev`,
    scheme: `${snapshot.scheme}-dev`,
  };
}
