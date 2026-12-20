import { Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import type { Db } from '@/db/Db';
import { DbProvider } from '@/db/DbContext';
import { openAppDb } from '@/db/openAppDb';
import { configureNotificationHandler } from '@/services/restTimer';
import { registerServiceWorker } from '@/services/serviceWorker';
import { colors, navigationTheme, spacing } from '@/ui/theme';

SplashScreen.preventAutoHideAsync();
configureNotificationHandler();
registerServiceWorker();

export default function RootLayout() {
  const [db, setDb] = useState<Db | null>(null);
  const [failed, setFailed] = useState<string | null>(null);

  useEffect(() => {
    openAppDb()
      .then(setDb, (e: unknown) => setFailed(e instanceof Error ? e.message : String(e)))
      .finally(() => SplashScreen.hideAsync());
  }, []);

  if (failed) {
    return (
      <View style={styles.error}>
        <Text style={styles.errorTitle}>Não foi possível abrir os dados da app.</Text>
        <Text style={styles.errorText}>Fecha a app e volta a abri-la. Os teus dados não foram apagados.</Text>
        <Text style={styles.errorDetail}>{`Detalhe técnico: ${failed}`}</Text>
      </View>
    );
  }
  if (!db) return null;

  return (
    <DbProvider db={db}>
      <ThemeProvider value={navigationTheme}>
        <StatusBar style="light" />
        <Stack
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: colors.background },
            headerStyle: { backgroundColor: colors.surface },
            headerTintColor: colors.text,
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
  error: { flex: 1, backgroundColor: colors.background, justifyContent: 'center', padding: spacing.lg, gap: spacing.sm },
  errorTitle: { color: colors.text, fontSize: 18, fontWeight: '600' },
  errorText: { color: colors.text, fontSize: 15 },
  errorDetail: { color: colors.textMuted, fontSize: 13 },
});
