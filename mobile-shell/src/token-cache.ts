import * as SecureStore from "expo-secure-store";

const LOCK = "mobile.local-sign-out";
const keys = new Set<string>();
let locked = false;
const storageKey = (key: string) => `mobile.clerk.${key}`;

// The lock survives offline sign-out and process death. It also prevents an
// in-flight Clerk response from restoring credentials after local sign-out.
export const tokenCache = {
  async getToken(key: string) {
    keys.add(key);
    if (locked || await SecureStore.getItemAsync(LOCK) === "1") {
      await SecureStore.deleteItemAsync(storageKey(key));
      return null;
    }
    const token = await SecureStore.getItemAsync(storageKey(key));
    return locked ? null : token;
  },
  async saveToken(key: string, token: string) {
    keys.add(key);
    if (locked || await SecureStore.getItemAsync(LOCK) === "1") return;
    await SecureStore.setItemAsync(storageKey(key), token, { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY });
    if (locked) await SecureStore.deleteItemAsync(storageKey(key));
  },
};

export async function lockNativeCache() {
  locked = true;
  await SecureStore.setItemAsync(LOCK, "1");
  await Promise.all([...keys].map((key) => SecureStore.deleteItemAsync(storageKey(key))));
}

export async function unlockNativeCache() {
  await SecureStore.deleteItemAsync(LOCK);
  locked = false;
}
