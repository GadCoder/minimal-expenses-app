import { Inter_400Regular } from '@expo-google-fonts/inter/400Regular';
import { Inter_600SemiBold } from '@expo-google-fonts/inter/600SemiBold';
import { SpaceGrotesk_600SemiBold } from '@expo-google-fonts/space-grotesk/600SemiBold';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

import { ConnectionScreen } from '../src/features/access/ConnectionScreen';
import { SessionProvider, useSession } from '../src/features/access/SessionProvider';
import { CardsProvider } from '../src/features/cards/CardsProvider';
import { CategoriesProvider } from '../src/features/categories/CategoriesProvider';
import { OfflineProvider } from '../src/offline/OfflineProvider';
import { Screen } from '../src/ui/Screen';
import { colors } from '../src/ui/tokens';

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({ Inter_400Regular, Inter_600SemiBold, SpaceGrotesk_600SemiBold });
  // A font that fails to load must not keep the app closed.
  if (!fontsLoaded && !fontError) return null;

  return (
    <SessionProvider>
      <StatusBar style="dark" />
      <OfflineProvider>
        <CategoriesProvider>
          <CardsProvider>
            <RootNavigator />
          </CardsProvider>
        </CategoriesProvider>
      </OfflineProvider>
    </SessionProvider>
  );
}

function RootNavigator() {
  const { status } = useSession();
  if (status === 'loading') return <Screen />;
  if (status === 'unreachable') return <ConnectionScreen />;

  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }}>
      <Stack.Protected guard={status === 'signedIn'}>
        <Stack.Screen name="index" />
        <Stack.Screen name="categories" />
        <Stack.Screen name="cards" />
      </Stack.Protected>
      <Stack.Protected guard={status === 'signedOut'}>
        <Stack.Screen name="login" />
      </Stack.Protected>
    </Stack>
  );
}
