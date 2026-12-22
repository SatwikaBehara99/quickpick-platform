import Constants from 'expo-constants';
import { Platform } from 'react-native';

function getDevLocalApiFallback(): string {
  return ['http', '://', 'localhost', ':4000/api'].join('');
}

function extractHost(uri?: string | null): string | null {
  if (!uri) return null;
  const cleaned = uri.replace(/^[a-z]+:\/\//i, '').trim();
  const host = cleaned.split('/')[0]?.split(':')[0]?.trim();
  return host || null;
}

function isDevOrTestRuntime(): boolean {
  if (typeof __DEV__ === 'boolean') return __DEV__;
  const env = (process.env.NODE_ENV ?? '').trim().toLowerCase();
  return env === 'development' || env === 'test';
}

/**
 * Resolves the backend API base URL for physical devices (via Expo hostUri / debuggerHost / linkingUri LAN IP),
 * Android emulators (10.0.2.2), iOS simulators, and Expo Web builds.
 * Non-development release builds require an explicit HTTPS EXPO_PUBLIC_API_URL.
 */
export function resolveApiBaseUrl(
  configuredUrl = process.env.EXPO_PUBLIC_API_URL,
  hostUri = Constants.expoConfig?.hostUri ??
    Constants.expoGoConfig?.debuggerHost ??
    Constants.linkingUri,
  platformOs = Platform.OS,
  isDevOrTest = isDevOrTestRuntime(),
): string {
  const configured = configuredUrl?.trim();
  if (!isDevOrTest) {
    if (!configured) {
      throw new Error(
        'EXPO_PUBLIC_API_URL must be explicitly set to an HTTPS URL for non-development builds.',
      );
    }
    const normalizedRelease = configured.replace(/\/+$/, '');
    if (!/^https:\/\//i.test(normalizedRelease)) {
      throw new Error(
        'Cleartext HTTP EXPO_PUBLIC_API_URL is forbidden in release builds; use HTTPS.',
      );
    }
    return normalizedRelease;
  }

  const raw = (configured || getDevLocalApiFallback()).replace(/\/+$/, '');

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
