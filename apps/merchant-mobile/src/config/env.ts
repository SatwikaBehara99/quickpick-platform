import Constants from 'expo-constants';
import { Platform } from 'react-native';

const DEFAULT_LOCAL_API = 'http://localhost:4000/api';

function extractHost(uri?: string | null): string | null {
  if (!uri) return null;
  const cleaned = uri.replace(/^[a-z]+:\/\//i, '').trim();
  const host = cleaned.split('/')[0]?.split(':')[0]?.trim();
  return host || null;
}

/**
 * Resolves the backend API base URL for physical devices (via Expo hostUri / debuggerHost / linkingUri LAN IP),
 * Android emulators (10.0.2.2), iOS simulators, and Expo Web builds.
 */
export function resolveApiBaseUrl(
  configuredUrl = process.env.EXPO_PUBLIC_API_URL,
  hostUri = Constants.expoConfig?.hostUri ??
    Constants.expoGoConfig?.debuggerHost ??
    Constants.linkingUri,
  platformOs = Platform.OS,
): string {
  const raw = (configuredUrl || DEFAULT_LOCAL_API).trim().replace(/\/+$/, '');

  // If user configured an explicit non-localhost LAN/production URL, use it verbatim.
  if (!/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?/i.test(raw)) {
    return raw;
  }

  // On native physical devices running via Expo Go / Dev Client, derive LAN host IP automatically.
  if (platformOs !== 'web' && hostUri) {
    const lanHost = extractHost(hostUri);
    if (lanHost && lanHost !== 'localhost' && lanHost !== '127.0.0.1') {
      return raw.replace(/\/\/(localhost|127\.0\.0\.1)/i, `//${lanHost}`);
    }
  }

  // Fallback for Android emulator loopback when hostUri is localhost/unavailable.
  if (platformOs === 'android') {
    return raw.replace(/\/\/(localhost|127\.0\.0\.1)/i, '//10.0.2.2');
  }

  return raw;
}

export const merchantEnv = {
  apiUrl: resolveApiBaseUrl(),
} as const;
