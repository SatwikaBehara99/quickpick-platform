import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

interface WebStorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

function getWebStorage(): WebStorageLike | null {
  const candidate = (globalThis as { localStorage?: WebStorageLike }).localStorage;
  return candidate ?? null;
}

/**
 * Stores merchant JWT tokens in Expo SecureStore on iOS/Android
 * and falls back safely to browser localStorage when running on Expo Web.
 */
export async function getSecureItem(key: string): Promise<string | null> {
  if (Platform.OS === 'web') {
    try {
      return getWebStorage()?.getItem(key) ?? null;
    } catch {
      return null;
    }
  }
  try {
    return await SecureStore.getItemAsync(key);
  } catch {
    return null;
  }
}

export async function setSecureItem(key: string, value: string): Promise<void> {
  if (Platform.OS === 'web') {
    try {
      getWebStorage()?.setItem(key, value);
    } catch {
      // ignore storage failure
    }
    return;
  }
  try {
    await SecureStore.setItemAsync(key, value);
  } catch {
    // ignore storage failure
  }
}

export async function removeSecureItem(key: string): Promise<void> {
  if (Platform.OS === 'web') {
    try {
      getWebStorage()?.removeItem(key);
    } catch {
      // ignore storage failure
    }
    return;
  }
  try {
    await SecureStore.deleteItemAsync(key);
  } catch {
    // ignore storage failure
  }
}

const nativePreferences = new Map<string, string>();

/**
 * Stores non-sensitive UI preferences outside SecureStore.
 */
export async function getPreferenceItem(key: string): Promise<string | null> {
  if (Platform.OS === 'web') {
    try {
      return getWebStorage()?.getItem(key) ?? null;
    } catch {
      return null;
    }
  }
  return nativePreferences.get(key) ?? null;
}

export async function setPreferenceItem(key: string, value: string): Promise<void> {
  if (Platform.OS === 'web') {
    try {
      getWebStorage()?.setItem(key, value);
    } catch {
      // ignore storage failure
    }
    return;
  }
  nativePreferences.set(key, value);
}
