import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { MobileAppProvider } from '../src/context/MobileAppProvider';
import { MobileThemeProvider, useMobileTheme } from '../src/theme/ThemeProvider';

function RootNavigator() {
  const { mode, colors } = useMobileTheme();
  return (
    <>
      <StatusBar style={mode === 'dark' ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: colors.canvas },
        }}
      >
        <Stack.Screen name="index" />
        <Stack.Screen name="(customer)" />
        <Stack.Screen name="(merchant)/index" options={{ headerShown: true, title: 'Merchant Mode' }} />
      </Stack>
    </>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <MobileThemeProvider>
        <MobileAppProvider>
          <RootNavigator />
        </MobileAppProvider>
      </MobileThemeProvider>
    </SafeAreaProvider>
  );
}
