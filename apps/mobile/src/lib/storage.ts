import * as FileSystem from 'expo-file-system/legacy';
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

function getAppDataFileUri(key: string): string | null {
  const baseDir = FileSystem.documentDirectory;
  if (!baseDir) return null;
  const safeKey = key.replace(/[^a-zA-Z0-9._-]/g, '_');
  return `${baseDir}qp_app_${safeKey}.json`;
}

// Per-key FIFO async operation queue ensuring native writes, deletes, and reads never settle out of order.
const appDataQueues = new Map<string, Promise<unknown>>();

function enqueueAppDataOp<T>(key: string, op: () => Promise<T>): Promise<T> {
  const prev = appDataQueues.get(key) ?? Promise.resolve();
  const next = prev.then(op, op);
  const tail = next.then(
    () => undefined,
    () => undefined,
  );
  appDataQueues.set(key, tail);
  void tail.finally(() => {
    if (appDataQueues.get(key) === tail) {
      appDataQueues.delete(key);
    }
  });
  return next;
}

/**
 * Stores sensitive auth tokens in Expo SecureStore on iOS/Android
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

/**
 * Stores non-sensitive app preferences and cart state in serialized Expo FileSystem document storage
 * on native iOS/Android (never used for auth tokens or secrets) and localStorage on Web.
 */
export function getAppDataItem(key: string): Promise<string | null> {
  return enqueueAppDataOp(key, async () => {
    if (Platform.OS === 'web') {
      try {
        return getWebStorage()?.getItem(key) ?? null;
      } catch {
        return null;
      }
    }
    const uri = getAppDataFileUri(key);
    if (!uri) return null;
    try {
      const info = await FileSystem.getInfoAsync(uri);
      if (!info.exists) return null;
      return await FileSystem.readAsStringAsync(uri);
    } catch {
      return null;
    }
  });
}

export function setAppDataItem(
  key: string,
  value: string,
  shouldStillWrite?: () => boolean,
): Promise<void> {
  return enqueueAppDataOp(key, async () => {
    if (shouldStillWrite && !shouldStillWrite()) {
      return;
    }
    if (Platform.OS === 'web') {
      try {
        getWebStorage()?.setItem(key, value);
      } catch {
        // ignore storage failure
      }
      return;
    }
    const uri = getAppDataFileUri(key);
    if (!uri) return;
    try {
      await FileSystem.writeAsStringAsync(uri, value);
    } catch {
      // ignore storage failure
    }
  });
}

export function removeAppDataItem(key: string): Promise<void> {
  return enqueueAppDataOp(key, async () => {
    if (Platform.OS === 'web') {
      try {
        getWebStorage()?.removeItem(key);
      } catch {
        // ignore storage failure
      }
      return;
    }
    const uri = getAppDataFileUri(key);
    if (!uri) return;
    try {
      await FileSystem.deleteAsync(uri, { idempotent: true });
    } catch {
      // ignore storage failure
    }
  });
}
