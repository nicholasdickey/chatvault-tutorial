// Shared plain-JavaScript validator for native code and Expo/EAS config readers.
export function validateMobileConfig(value) {
  if (!value || typeof value !== "object") throw new Error("Mobile configuration required");
  const config = value;
  if (config.clerkPublishableKey !== undefined && (typeof config.clerkPublishableKey !== "string" || !/^pk_(live|test)_[A-Za-z0-9_-]+$/.test(config.clerkPublishableKey))) {
    throw new Error("Invalid Clerk publishable key");
  }
  const fields = ["appUuid", "displayName", "slug", "scheme", "iosBundleId", "androidApplicationId", "primaryOrigin", "startUrl", "backgroundColor", "icon", "adaptiveForeground", "easProjectId", "easOwner"];
  for (const field of fields) {
    if (typeof config[field] !== "string" || !config[field] || config[field].includes("REPLACE_WITH")) {
      throw new Error(`Configure ${field} before building`);
    }
  }
  for (const origin of [config.primaryOrigin, config.startUrl]) {
    const url = new URL(origin);
    if (url.protocol !== "https:" || url.origin !== origin) throw new Error("Mobile URLs must be exact HTTPS origins");
  }
  if (config.primaryOrigin !== "https://www.agentsyx.com" || config.startUrl === config.primaryOrigin) throw new Error("Invalid satellite configuration");
  if (!/^[a-z][a-z0-9-]+$/.test(config.scheme)) throw new Error("Invalid URL scheme");
  for (const id of [config.iosBundleId, config.androidApplicationId]) {
    if (!/^[a-zA-Z][a-zA-Z0-9_]*(\.[a-zA-Z][a-zA-Z0-9_]*)+$/.test(id)) throw new Error("Invalid native application ID");
  }
  if (!Array.isArray(config.handshakePaths) || config.handshakePaths.some((entry) =>
    (![config.primaryOrigin, config.startUrl].includes(entry.origin) &&
      !( ["https://clerk.agentsyx.com", `https://clerk.${new URL(config.startUrl).hostname}`].includes(entry.origin) && entry.path === "/v1/client/handshake")) ||
    !entry.path.startsWith("/") || entry.path.includes("*") || entry.path.includes("?") || entry.path.includes("#")
  )) throw new Error("Handshake paths require exact trusted origins and paths");
  return config;
}
