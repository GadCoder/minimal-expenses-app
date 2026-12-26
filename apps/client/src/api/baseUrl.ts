import Constants from 'expo-constants';

// Android has no page origin. In development it goes through the Expo dev server's proxy.
export function apiBaseUrl(): string {
  const configured = process.env.EXPO_PUBLIC_API_URL;
  if (configured) return configured.replace(/\/+$/, '');

  const devServer = __DEV__ ? Constants.expoConfig?.hostUri : undefined;
  if (devServer) return `http://${devServer}`;

  throw new Error('Set EXPO_PUBLIC_API_URL when building the Android app.');
}
