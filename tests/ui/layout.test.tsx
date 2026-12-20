import { renderRouter, screen } from 'expo-router/testing-library';

import RootLayout from '../../app/_layout';

jest.mock('@/db/openAppDb', () => ({
  openAppDb: () => Promise.reject(new Error('navigator.storage not available')),
}));

test('when the data cannot be opened, says so in Portuguese and what to do, with the detail apart', async () => {
  await renderRouter({ _layout: RootLayout, index: () => null }, { initialUrl: '/' });

  expect(await screen.findByText('Não foi possível abrir os dados da app.')).toBeTruthy();
  expect(screen.getByText('Fecha a app e volta a abri-la. Os teus dados não foram apagados.')).toBeTruthy();
  expect(screen.getByText('Detalhe técnico: navigator.storage not available')).toBeTruthy();
});
