import * as Sentry from "@sentry/react-native";
import * as Updates from "expo-updates";
import { redactCrash, type Failure } from "./crash-policy";

const dsn = process.env.EXPO_PUBLIC_SENTRY_DSN;
let enabled = false;
if (!__DEV__ && dsn) {
  try {
    Sentry.init({
      dsn,
      environment: Updates.channel || "internal",
      sendDefaultPii: false,
      maxBreadcrumbs: 0,
      attachScreenshot: false,
      attachViewHierarchy: false,
      enableAutoPerformanceTracing: false,
      enableCaptureFailedRequests: false,
      beforeSend(event) {
        redactCrash(event);
        if (Updates.updateId) event.tags = { ...event.tags, update: Updates.updateId };
        return event;
      },
    });
    enabled = true;
  } catch { /* Monitoring must not prevent startup. */ }
}

const last = new Map<Failure, number>();
export function reportMobileFailure(operation: Failure) {
  if (!enabled) return;
  try {
    const now = Date.now();
    if (now - (last.get(operation) ?? 0) < 30000) return;
    last.set(operation, now);
    Sentry.captureException(new Error(operation), { tags: { operation } });
  } catch { /* Preserve WebView recovery. */ }
}
