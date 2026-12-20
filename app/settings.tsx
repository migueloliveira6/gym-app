import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { useDb } from '@/db/DbContext';
import { listBodyweight, MAX_BODYWEIGHT_KG, MIN_BODYWEIGHT_KG, setBodyweight } from '@/db/repos/bodyweight';
import { getSetting, setSetting } from '@/db/repos/settings';
import { formatLisbonDate, toLisbonDate } from '@/domain/dates';
import { formatDuration, formatKg } from '@/domain/format';
import { parseDecimal } from '@/domain/parseDecimal';
import { exportBackup, exportCsv, importBackup } from '@/services/backup';
import { pickTextFile, shareTextFile } from '@/services/backupFiles';
import { cancelRest, getDefaultRestSeconds, setDefaultRestSeconds } from '@/services/restTimer';
import { useActiveWorkoutStore } from '@/state/useActiveWorkout';
import { showAlert } from '@/ui/alert';
import { Button, ChipPicker, Stepper } from '@/ui/controls';
import { colors, spacing, tabularNums, touchTarget } from '@/ui/theme';

const INVALID_BACKUP = 'Este ficheiro não é uma cópia válida desta app. Nada foi alterado.';

const SEX_OPTIONS: [string, string][] = [
  ['male', 'Homens'],
  ['female', 'Mulheres'],
];

/** Bodyweight log, ranks table and default rest. */
export default function SettingsScreen() {
  const db = useDb();
  const [entries, setEntries] = useState<{ date: string; kg: number }[]>([]);
  const [kgText, setKgText] = useState('');
  const [kgError, setKgError] = useState<string | null>(null);
  const [sex, setSex] = useState<string | null>(null);
  const [rest, setRest] = useState<number | null>(null);
  const [backupMessage, setBackupMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const store = useActiveWorkoutStore();

  const reload = useCallback(async () => {
    const [list, savedSex, restSeconds] = await Promise.all([listBodyweight(db, 10), getSetting(db, 'sex'), getDefaultRestSeconds(db)]);
    setEntries(list);
    setSex(savedSex);
    setRest(restSeconds);
  }, [db]);

  useFocusEffect(
    useCallback(() => {
      reload();
    }, [reload]),
  );

  async function logBodyweight() {
    const kg = parseDecimal(kgText);
    if (kg === null || kg < MIN_BODYWEIGHT_KG || kg > MAX_BODYWEIGHT_KG) {
      return setKgError(`O peso corporal tem de estar entre ${MIN_BODYWEIGHT_KG} e ${MAX_BODYWEIGHT_KG} kg.`);
    }
    setKgError(null);
    await setBodyweight(db, toLisbonDate(new Date().toISOString()), kg);
    setKgText('');
    reload();
  }

  /** Today's date in the file name, e.g. treino-2026-06-16.json. */
  const fileName = (extension: string) => `treino-${toLisbonDate(new Date().toISOString())}.${extension}`;

  async function share(make: () => Promise<string>, extension: string, mimeType: string) {
    setBackupMessage(null);
    try {
      await shareTextFile(fileName(extension), await make(), mimeType);
    } catch {
      setBackupMessage({ ok: false, text: 'Não foi possível partilhar o ficheiro.' });
    }
  }

  async function replaceWith(data: unknown) {
    try {
      await importBackup(db, data);
    } catch {
      return setBackupMessage({ ok: false, text: INVALID_BACKUP });
    }
    await cancelRest(db); // a rest in progress belonged to the data that was replaced
    await store.getState().load();
    await reload();
    setBackupMessage({ ok: true, text: 'Cópia importada.' });
  }

  async function startImport() {
    setBackupMessage(null);
    let text: string | null;
    try {
      text = await pickTextFile();
    } catch {
      return setBackupMessage({ ok: false, text: 'Não foi possível ler o ficheiro.' });
    }
    if (text === null) return;
    let data: unknown;
    try {
      data = JSON.parse(text);
    } catch {
      return setBackupMessage({ ok: false, text: INVALID_BACKUP });
    }
    showAlert(
      'Importar cópia?',
      'Isto substitui todos os dados desta app (treinos, rotinas, exercícios, peso corporal e definições) pelos da cópia. Não é possível desfazer.',
      [
        { text: 'Cancelar', style: 'cancel' },
        { text: 'Importar', style: 'destructive', onPress: () => replaceWith(data) },
      ],
    );
  }

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <Text style={styles.section}>Peso corporal</Text>
      <Text style={styles.muted}>Um registo por dia: registar outra vez no mesmo dia substitui o anterior.</Text>
      <View style={styles.row}>
        <TextInput
          accessibilityLabel="Peso corporal (kg)"
          value={kgText}
          onChangeText={setKgText}
          keyboardType="decimal-pad"
          placeholder={entries[0] ? formatKg(entries[0].kg) : 'kg'}
          placeholderTextColor={colors.textMuted}
          style={[styles.input, tabularNums]}
        />
        <Button label="Registar" accessibilityLabel="Registar peso" onPress={logBodyweight} />
      </View>
      {kgError && <Text style={styles.error}>{kgError}</Text>}
      {entries.map((e) => (
        <View key={e.date} style={styles.entry}>
          <Text style={styles.muted}>{formatLisbonDate(`${e.date}T12:00:00Z`)}</Text>
          <Text style={[styles.entryKg, tabularNums]}>{`${formatKg(e.kg)} kg`}</Text>
        </View>
      ))}

      <Text style={styles.section}>Tabela dos ranks</Text>
      <Text style={styles.muted}>Os limiares dos ranks são diferentes para homens e mulheres.</Text>
      <ChipPicker
        options={SEX_OPTIONS}
        value={sex}
        required
        onChange={async (value) => {
          if (!value) return;
          setSex(value);
          await setSetting(db, 'sex', value);
        }}
      />

      <Text style={styles.section}>Descanso por defeito</Text>
      <Text style={styles.muted}>Usado nos treinos sem rotina. Nas rotinas, cada exercício tem o seu.</Text>
      {rest !== null && (
        <Stepper
          label="Descanso"
          name="por defeito"
          value={rest}
          step={15}
          min={0}
          max={600}
          format={formatDuration}
          onChange={async (seconds) => {
            setRest(seconds);
            await setDefaultRestSeconds(db, seconds);
          }}
        />
      )}

      <Text style={styles.section}>Cópia de segurança</Text>
      <Text style={styles.muted}>
        A cópia (JSON) guarda tudo e pode ser importada noutro telemóvel. O CSV tem as séries, para abrir numa folha
        de cálculo.
      </Text>
      <Button
        label="Exportar cópia (JSON)"
        onPress={() => share(async () => JSON.stringify(await exportBackup(db)), 'json', 'application/json')}
      />
      <Button label="Exportar CSV" variant="secondary" onPress={() => share(() => exportCsv(db), 'csv', 'text/csv')} />
      <Button label="Importar cópia" variant="secondary" onPress={startImport} />
      {backupMessage && (
        <Text style={backupMessage.ok ? styles.ok : styles.error} accessibilityLiveRegion="polite">
          {backupMessage.text}
        </Text>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.md, gap: spacing.sm, paddingBottom: spacing.xl * 2 },
  section: { color: colors.text, fontSize: 19, fontWeight: '600', marginTop: spacing.md },
  muted: { color: colors.textMuted, fontSize: 13 },
  row: { flexDirection: 'row', gap: spacing.sm, alignItems: 'center' },
  input: {
    flex: 1,
    minHeight: touchTarget,
    backgroundColor: colors.surface,
    color: colors.text,
    borderRadius: 12,
    paddingHorizontal: spacing.md,
    fontSize: 18,
  },
  error: { color: colors.danger, fontSize: 13 },
  ok: { color: colors.accent, fontSize: 13 },
  entry: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: spacing.xs },
  entryKg: { color: colors.text, fontSize: 15 },
});
