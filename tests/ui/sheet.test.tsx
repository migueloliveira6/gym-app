import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { DeviceEventEmitter, StyleSheet, Text } from 'react-native';

import { Sheet } from '@/ui/Sheet';

type Node = NonNullable<ReturnType<typeof screen.getByText>['parent']>;

/** The room left at the bottom by whatever is around `node`. */
function roomBelow(node: Node | null): number {
  let room = 0;
  for (let at = node; at; at = at.parent) room = Math.max(room, Number(StyleSheet.flatten(at.props.style)?.paddingBottom ?? 0));
  return room;
}

test('a sheet stays above the keyboard', async () => {
  await render(
    <Sheet visible onClose={() => {}}>
      <Text>Nota</Text>
    </Sheet>,
  );
  const text = screen.getByText('Nota');
  await fireEvent(text, 'layout', { persist() {}, nativeEvent: { layout: { x: 0, y: 0, width: 390, height: 844 } } });
  expect(roomBelow(text)).toBeLessThan(300);

  await act(async () => {
    DeviceEventEmitter.emit('keyboardWillShow', { duration: 0, endCoordinates: { screenX: 0, screenY: 544, width: 390, height: 300 } });
  });
  expect(roomBelow(screen.getByText('Nota'))).toBe(300);
});
