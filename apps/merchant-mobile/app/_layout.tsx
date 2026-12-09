import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { MerchantAppProvider } from '../src/context/MerchantAppProvider';
import { MerchantThemeProvider, useMerchantTheme } from '../src/theme/ThemeProvider';

function RootNavigator() {
  const { mode } = useMerchantTheme();

  return (
    <>
      <StatusBar style={mode === 'dark' ? 'light' : 'dark'} />
      <Stack screenOptions={{ headerShown: false }} />
    </>
  );
}

export default function MerchantRootLayout() {
  return (
    <SafeAreaProvider>
      <MerchantThemeProvider>
        <MerchantAppProvider>
          <RootNavigator />
        </MerchantAppProvider>
      </MerchantThemeProvider>
    </SafeAreaProvider>
  );
}
