import { fireEvent, render, screen } from '@testing-library/react-native';
import { useState } from 'react';

import { Button } from '@/ui/controls';
import { Menu } from '@/ui/Menu';

const log: string[] = [];

function Example() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button label="Abrir" onPress={() => setOpen(true)} />
      <Menu
        visible={open}
        onClose={() => {
          log.push('closed');
          setOpen(false);
        }}
        sections={[
          { title: 'Série 2', items: [{ label: 'Remover série', onPress: () => log.push('remove') }] },
          { items: [{ label: 'Adicionar série', hint: 'igual à última', onPress: () => log.push('add') }] },
        ]}
      />
    </>
  );
}

beforeEach(() => log.splice(0));

test('choosing an item closes the menu, then runs it', async () => {
  await render(<Example />);
  expect(screen.queryByText('Remover série')).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Abrir' }));
  expect(screen.getByText('Série 2')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Adicionar série' }));
  expect(log).toEqual(['closed', 'add']);
  expect(screen.queryByText('Remover série')).toBeNull();
});

test('tapping outside closes it without running anything', async () => {
  await render(<Example />);
  await fireEvent.press(screen.getByRole('button', { name: 'Abrir' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Fechar o menu' }));
  expect(log).toEqual(['closed']);
  expect(screen.queryByText('Remover série')).toBeNull();
});
