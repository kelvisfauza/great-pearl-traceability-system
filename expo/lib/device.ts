import AsyncStorage from "@react-native-async-storage/async-storage";
import Constants from "expo-constants";
import { randomUUID } from "expo-crypto";
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";

const DEVICE_ID_KEY = "gac_device_id";

let cached: Promise<string> | null = null;

async function readOrCreate(): Promise<string> {
  // Quick view has no secure store; the phone keeps the ID in the keychain so it survives app updates.
  if (Platform.OS === "web") {
    const saved = await AsyncStorage.getItem(DEVICE_ID_KEY);
    if (saved) return saved;
    const created = `m-${randomUUID()}`;
    await AsyncStorage.setItem(DEVICE_ID_KEY, created);
    return created;
  }
  const saved = await SecureStore.getItemAsync(DEVICE_ID_KEY);
  if (saved) return saved;
  const created = `m-${randomUUID()}`;
  await SecureStore.setItemAsync(DEVICE_ID_KEY, created);
  return created;
}

/** A random ID made once per install: it is how this phone is recognised for new-device approval. */
export function getDeviceId(): Promise<string> {
  if (!cached) {
    cached = readOrCreate();
    cached.catch(() => {
      cached = null;
    });
  }
  return cached;
}

/** What the approval screen shows an administrator about this phone. */
export function deviceDetails(): { platform: string; osVersion?: string; deviceName?: string } {
  const osVersion = Platform.OS === "web" ? "" : String(Platform.Version ?? "");
  const deviceName = Constants.deviceName ?? "";
  return {
    platform: Platform.OS,
    ...(osVersion ? { osVersion } : {}),
    ...(deviceName ? { deviceName } : {}),
  };
}
