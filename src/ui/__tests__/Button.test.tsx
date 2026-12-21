import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Button } from '../Button';

test('a loading button ignores presses', async () => {
  const onPress = jest.fn();
  await render(<Button title="Check in" onPress={onPress} loading />);
  await fireEvent.press(screen.getByRole('button'));
  expect(onPress).not.toHaveBeenCalled();
});

test('a second tap while the first is still working is ignored', async () => {
  let finish!: () => void;
  const work = new Promise<void>((r) => { finish = r; });
  const onPress = jest.fn(() => work);
  await render(<Button title="Save" onPress={onPress} />);
  const first = fireEvent.press(screen.getByRole('button'));
  const second = fireEvent.press(screen.getByRole('button'));
  finish();
  await act(async () => { await first; await second; });
  expect(onPress).toHaveBeenCalledTimes(1);
  await fireEvent.press(screen.getByRole('button'));
  expect(onPress).toHaveBeenCalledTimes(2);
});
