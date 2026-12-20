import { act, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';
import type { ReactNode } from 'react';
import { Alert, type AlertButton } from 'react-native';

import type { Db } from '@/db/Db';
import { DbProvider } from '@/db/DbContext';
import { latestBodyweight, setBodyweight } from '@/db/repos/bodyweight';
import { listWorkouts } from '@/db/repos/history';
import { exportBackup } from '@/services/backup';
import * as files from '@/services/backupFiles';

import SettingsScreen from '../../app/settings';
import { BENCH, createSeededDb, logWorkout } from '../helpers/fixtures';

jest.mock('@/services/backupFiles', () => ({ shareTextFile: jest.fn(), pickTextFile: jest.fn() }));
const shareTextFile = files.shareTextFile as jest.MockedFunction<typeof files.shareTextFile>;
const pickTextFile = files.pickTextFile as jest.MockedFunction<typeof files.pickTextFile>;

async function render(db: Db) {
  const wrapper = ({ children }: { children: ReactNode }) => <DbProvider db={db}>{children}</DbProvider>;
  await renderRouter({ settings: SettingsScreen }, { initialUrl: '/settings', wrapper });
}

const press = async (name: string) => fireEvent.press(await screen.findByRole('button', { name }));

async function answerAlert(alert: jest.SpyInstance, style: AlertButton['style']) {
  const buttons: AlertButton[] = alert.mock.calls.at(-1)?.[2] ?? [];
  await act(async () => buttons.find((b) => b.style === style)?.onPress?.());
}

beforeEach(() => {
  shareTextFile.mockReset().mockResolvedValue();
  pickTextFile.mockReset();
});
afterEach(() => jest.restoreAllMocks());

describe('backup buttons in the settings', () => {
  test('"Exportar cópia" shares a version 1 JSON backup named with the date', async () => {
    const db = await createSeededDb();
    await logWorkout(db, '2026-06-01T10:00:00Z', [[BENCH, [[80, 5]]]]);
    await render(db);
    await press('Exportar cópia (JSON)');

    await waitFor(() => expect(shareTextFile).toHaveBeenCalledTimes(1));
    const [name, content, mime] = shareTextFile.mock.calls[0];
    expect(name).toMatch(/^treino-\d{4}-\d{2}-\d{2}\.json$/);
    expect(mime).toBe('application/json');
    expect(JSON.parse(content)).toMatchObject({ version: 1, tables: { sets: [expect.anything()] } });
  });

  test('"Exportar CSV" shares the sets as CSV', async () => {
    const db = await createSeededDb();
    await logWorkout(db, '2026-06-01T10:00:00Z', [[BENCH, [[80, 5]]]]);
    await render(db);
    await press('Exportar CSV');

    await waitFor(() => expect(shareTextFile).toHaveBeenCalledTimes(1));
    const [name, content, mime] = shareTextFile.mock.calls[0];
    expect(name).toMatch(/^treino-\d{4}-\d{2}-\d{2}\.csv$/);
    expect(mime).toBe('text/csv');
    expect(content.startsWith('date,workout,exercise,set,weight_kg,reps,warmup\n')).toBe(true);
  });

  test('"Importar cópia" warns that it replaces everything, then does it', async () => {
    const other = await createSeededDb();
    await setBodyweight(other, '2026-06-01', 90);
    const db = await createSeededDb();
    await logWorkout(db, '2026-06-01T10:00:00Z', [[BENCH, [[80, 5]]]]);
    pickTextFile.mockResolvedValue(JSON.stringify(await exportBackup(other)));
    const alert = jest.spyOn(Alert, 'alert');
    await render(db);
    await press('Importar cópia');

    await waitFor(() => expect(alert).toHaveBeenCalledWith('Importar cópia?', expect.stringMatching(/substitui/i), expect.any(Array)));
    expect(await listWorkouts(db)).toHaveLength(1); // nothing replaced before confirming
    await answerAlert(alert, 'destructive');

    expect(await screen.findByText('Cópia importada.')).toBeTruthy();
    expect(await listWorkouts(db)).toEqual([]);
    expect(await latestBodyweight(db)).toBe(90);
    expect(await screen.findByText('90 kg')).toBeTruthy(); // the screen shows the imported data
  });

  test('a file that is not a backup is refused and nothing changes', async () => {
    const db = await createSeededDb();
    await logWorkout(db, '2026-06-01T10:00:00Z', [[BENCH, [[80, 5]]]]);
    pickTextFile.mockResolvedValue('{"version": 2, "tables": {}}');
    const alert = jest.spyOn(Alert, 'alert');
    await render(db);
    await press('Importar cópia');
    await waitFor(() => expect(alert).toHaveBeenCalled());
    await answerAlert(alert, 'destructive');

    expect(await screen.findByText('Este ficheiro não é uma cópia válida desta app. Nada foi alterado.')).toBeTruthy();
    expect(await listWorkouts(db)).toHaveLength(1);
  });

  test('a file that is not even JSON is refused without asking', async () => {
    pickTextFile.mockResolvedValue('isto não é json');
    const alert = jest.spyOn(Alert, 'alert');
    await render(await createSeededDb());
    await press('Importar cópia');

    expect(await screen.findByText('Este ficheiro não é uma cópia válida desta app. Nada foi alterado.')).toBeTruthy();
    expect(alert).not.toHaveBeenCalled();
  });

  test('cancelling the file picker does nothing', async () => {
    pickTextFile.mockResolvedValue(null);
    const alert = jest.spyOn(Alert, 'alert');
    await render(await createSeededDb());
    await press('Importar cópia');
    await waitFor(() => expect(pickTextFile).toHaveBeenCalled());
    expect(alert).not.toHaveBeenCalled();
  });
});
