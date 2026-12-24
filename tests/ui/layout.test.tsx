import { renderRouter, screen } from 'expo-router/testing-library';
import { useFonts } from 'expo-font';
import { Text } from 'react-native';

import { openAppDb } from '@/db/openAppDb';

import RootLayout from '../../app/_layout';
import { createSeededDb } from '../helpers/fixtures';

jest.mock('@/db/openAppDb', () => ({ openAppDb: jest.fn() }));
jest.mock('expo-font', () => ({ ...jest.requireActual('expo-font'), useFonts: jest.fn() }));
const openDb = openAppDb as jest.MockedFunction<typeof openAppDb>;
const fonts = useFonts as jest.MockedFunction<typeof useFonts>;

beforeEach(() => fonts.mockReturnValue([true, null]));

test('when the data cannot be opened, says so in Portuguese and what to do, with the detail apart', async () => {
  openDb.mockRejectedValue(new Error('navigator.storage not available'));
  await renderRouter({ _layout: RootLayout, index: () => null }, { initialUrl: '/' });

  expect(await screen.findByText('Não foi possível abrir os dados da app.')).toBeTruthy();
  expect(screen.getByText('Fecha a app e volta a abri-la. Os teus dados não foram apagados.')).toBeTruthy();
  expect(screen.getByText('Detalhe técnico: navigator.storage not available')).toBeTruthy();
});

test('waits for the font before showing the app', async () => {
  fonts.mockReturnValue([false, null]);
  openDb.mockResolvedValue(await createSeededDb());
  await renderRouter({ _layout: RootLayout, index: () => <Text>app aberta</Text> }, { initialUrl: '/' });
  expect(screen.queryByText('app aberta')).toBeNull();
});

test('if the font fails to load, the app still opens', async () => {
  fonts.mockReturnValue([false, new Error('no font')]);
  openDb.mockResolvedValue(await createSeededDb());
  await renderRouter({ _layout: RootLayout, index: () => <Text>app aberta</Text> }, { initialUrl: '/' });
  expect(await screen.findByText('app aberta')).toBeTruthy();
});
