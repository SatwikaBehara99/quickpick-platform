import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

export default function RootLayout() {
  return (
    <>
      <StatusBar style="dark" />
      <Stack screenOptions={{ headerShown: true }}>
        <Stack.Screen name="index" options={{ title: 'Quick Pick' }} />
        <Stack.Screen name="(customer)/index" options={{ title: 'Customer Mode' }} />
        <Stack.Screen name="(merchant)/index" options={{ title: 'Merchant Mode' }} />
      </Stack>
    </>
  );
}
