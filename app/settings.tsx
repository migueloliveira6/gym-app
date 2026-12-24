import { useCallback, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';

import { useDb } from '@/db/DbContext';
import { listBodyweight, MAX_BODYWEIGHT_KG, MIN_BODYWEIGHT_KG, setBodyweight } from '@/db/repos/bodyweight';
import { getSetting, setSetting } from '@/db/repos/settings';
import { formatLisbonDate, formatShortDay, toLisbonDate } from '@/domain/dates';
import { formatDuration, formatKg } from '@/domain/format';
import { parseDecimal } from '@/domain/parseDecimal';
import { exportBackup, exportCsv, importBackup } from '@/services/backup';
import { pickTextFile, shareTextFile } from '@/services/backupFiles';
import { cancelRest, getDefaultRestSeconds, setDefaultRestSeconds } from '@/services/restTimer';
import { useActiveWorkoutStore } from '@/state/useActiveWorkout';
import { showAlert } from '@/ui/alert';
import { Button, Segmented, Stepper } from '@/ui/controls';
import { fontFamily } from '@/ui/fonts';
import { HalvesScroll, TopBar } from '@/ui/Halves';
import { Icon } from '@/ui/Icon';
import { Text } from '@/ui/Text';
import { colors, gutter, tabularNums } from '@/ui/theme';

const INVALID_BACKUP = 'Este ficheiro não é uma cópia válida desta app. Nada foi alterado.';

const SEX_OPTIONS: [string, string][] = [
  ['male', 'Homens'],
  ['female', 'Mulheres'],
];

/** Bodyweight log, ranks table, default rest and backups. */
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
    <HalvesScroll
      bar={<TopBar back title="Definições" />}
      top={
        <>
          <Text color={colors.sageMuted} style={styles.caption}>
            Peso corporal
          </Text>
          <View style={styles.weight}>
            <View style={styles.weightField}>
              <TextInput
                accessibilityLabel="Peso corporal (kg)"
                value={kgText}
                onChangeText={(text) => {
                  setKgText(text);
                  setKgError(null);
                }}
                onSubmitEditing={logBodyweight}
                keyboardType="decimal-pad"
                placeholder={entries[0] ? formatKg(entries[0].kg) : '0'}
                placeholderTextColor={colors.sageHint}
                maxLength={5}
                maxFontSizeMultiplier={1}
                style={[styles.weightInput, tabularNums]}
              />
              <Text size={17} weight={600} color={colors.ink}>
                kg
              </Text>
            </View>
            <Button label="Registar hoje" variant="dark" onPress={logBodyweight} />
          </View>
          {kgError && (
            <Text size={15} weight={700} color={colors.dangerOnSage} accessibilityLiveRegion="polite" style={styles.weightError}>
              {kgError}
            </Text>
          )}
          {entries.length > 0 && (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.entries} contentContainerStyle={styles.entriesContent}>
              {entries.map((e) => (
                <View key={e.date} accessible accessibilityLabel={`${formatKg(e.kg)} kg, ${formatLisbonDate(`${e.date}T12:00:00Z`)}`}>
                  <Text weight={700} color={colors.ink} tabular>
                    {`${formatKg(e.kg)} kg`}
                  </Text>
                  <Text size={14} color={colors.sageMuted}>
                    {formatShortDay(e.date)}
                  </Text>
                </View>
              ))}
            </ScrollView>
          )}
        </>
      }
    >
      <View style={styles.setting}>
        <Text style={styles.settingLabel}>Tabela dos ranks</Text>
        <Segmented
          label="Tabela dos ranks"
          options={SEX_OPTIONS}
          value={sex}
          onChange={async (value) => {
            setSex(value);
            await setSetting(db, 'sex', value);
          }}
        />
      </View>
      <View style={[styles.line, styles.rest]}>
        {rest !== null && (
          <Stepper
            label="Descanso"
            hint="Nos treinos sem rotina"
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
      </View>

      <Text size={20} weight={700} accessibilityRole="header" style={styles.section}>
        Cópia de segurança
      </Text>
      <ActionRow
        first
        label="Exportar cópia"
        accessibilityLabel="Exportar cópia (JSON)"
        hint="Guarda tudo, para outro telemóvel"
        onPress={() => share(async () => JSON.stringify(await exportBackup(db)), 'json', 'application/json')}
      />
      <ActionRow label="Exportar CSV" hint="As séries, para folha de cálculo" onPress={() => share(() => exportCsv(db), 'csv', 'text/csv')} />
      <ActionRow label="Importar cópia" hint="Substitui os dados desta app" onPress={startImport} />
      {backupMessage && (
        <Text size={15} weight={600} color={backupMessage.ok ? colors.sage : colors.danger} accessibilityLiveRegion="polite" style={styles.message}>
          {backupMessage.text}
        </Text>
      )}
    </HalvesScroll>
  );
}

function ActionRow({ label, hint, accessibilityLabel, first, onPress }: { label: string; hint: string; accessibilityLabel?: string; first?: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityHint={hint}
      onPress={onPress}
      style={({ pressed }) => [styles.setting, !first && styles.line, pressed && styles.pressed]}
    >
      <View style={styles.settingLabel}>
        <Text>
          {label}
        </Text>
        <Text size={14} color={colors.textMuted}>
          {hint}
        </Text>
      </View>
      <Icon name="right" size={18} color={colors.textMuted} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  caption: { marginTop: 6 },
  weight: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  weightField: { flexDirection: 'row', alignItems: 'baseline', gap: 8 },
  weightInput: {
    width: 142,
    height: 74,
    padding: 0,
    borderBottomWidth: 2,
    borderBottomColor: colors.ink,
    color: colors.ink,
    fontFamily: fontFamily[800],
    fontSize: 60,
    letterSpacing: -1.6,
    includeFontPadding: false,
  },
  weightError: { marginTop: 10 },
  entries: { marginTop: 14, marginHorizontal: -gutter },
  entriesContent: { gap: 24, paddingHorizontal: gutter },
  setting: { minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: 12 },
  settingLabel: { flex: 1 },
  rest: { minHeight: 64, justifyContent: 'center', marginRight: -13 },
  line: { borderTopWidth: 1, borderTopColor: colors.line },
  section: { marginTop: 24, marginBottom: 6 },
  message: { marginTop: 12 },
  pressed: { opacity: 0.6 },
});
