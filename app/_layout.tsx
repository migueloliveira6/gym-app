import { Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import type { Db } from '@/db/Db';
import { DbProvider } from '@/db/DbContext';
import { openAppDb } from '@/db/openAppDb';
import { configureNotificationHandler } from '@/services/restTimer';
import { registerServiceWorker } from '@/services/serviceWorker';
import { useAppFonts } from '@/ui/fonts';
import { Text } from '@/ui/Text';
import { colors, navigationTheme, spacing } from '@/ui/theme';

SplashScreen.preventAutoHideAsync();
configureNotificationHandler();
registerServiceWorker();

export default function RootLayout() {
  const fontsReady = useAppFonts();
  const [db, setDb] = useState<Db | null>(null);
  const [failed, setFailed] = useState<string | null>(null);

  useEffect(() => {
    openAppDb().then(setDb, (e: unknown) => setFailed(e instanceof Error ? e.message : String(e)));
  }, []);

  const ready = fontsReady && (db !== null || failed !== null);
  useEffect(() => {
    if (ready) SplashScreen.hideAsync();
  }, [ready]);

  if (!ready) return null;
  if (failed) {
    return (
      <View style={styles.error}>
        <Text size={28} weight={800} color={colors.ink}>
          Não foi possível abrir os dados da app.
        </Text>
        <Text color={colors.ink}>Fecha a app e volta a abri-la. Os teus dados não foram apagados.</Text>
        <Text size={14} color={colors.sageMuted}>{`Detalhe técnico: ${failed}`}</Text>
      </View>
    );
  }
  if (!db) return null;

  return (
    <DbProvider db={db}>
      <ThemeProvider value={navigationTheme}>
        <StatusBar style="dark" />
        <Stack
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: colors.ink },
            headerStyle: { backgroundColor: colors.sage },
            headerTintColor: colors.ink,
            headerShadowVisible: false,
          }}
        >
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="exercise/new" options={{ headerShown: true, title: 'Novo exercício' }} />
          <Stack.Screen name="exercise/[id]" options={{ headerShown: true, title: 'Exercício' }} />
          <Stack.Screen name="history/[id]" options={{ headerShown: true, title: 'Treino' }} />
          <Stack.Screen name="settings" options={{ headerShown: true, title: 'Definições' }} />
          <Stack.Screen name="routine/[id]" options={{ headerShown: true, title: 'Rotina' }} />
          <Stack.Screen name="workout/[id]" options={{ headerShown: true, title: 'Treino' }} />
          <Stack.Screen name="summary" options={{ gestureEnabled: false }} />
        </Stack>
      </ThemeProvider>
    </DbProvider>
  );
}

const styles = StyleSheet.create({
  error: { flex: 1, backgroundColor: colors.sage, justifyContent: 'center', padding: spacing.lg, gap: spacing.sm },
});
