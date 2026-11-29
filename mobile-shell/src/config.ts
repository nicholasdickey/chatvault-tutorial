import { validateMobileConfig as validate } from "./mobile-config.js";

export interface MobileConfig {
  appUuid: string;
  displayName: string;
  slug: string;
  scheme: string;
  iosBundleId: string;
  androidApplicationId: string;
  primaryOrigin: string;
  startUrl: string;
  backgroundColor: string;
  icon: string;
  adaptiveForeground: string;
  easProjectId: string;
  easOwner: string;
  clerkPublishableKey?: string;
  handshakePaths: Array<{ origin: string; path: string }>;
}

export function validateMobileConfig(value: unknown): MobileConfig {
  return validate(value) as MobileConfig;
}
