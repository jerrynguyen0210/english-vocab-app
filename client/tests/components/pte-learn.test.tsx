import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { router, useLocalSearchParams } from 'expo-router';
import PteScreen from '@/app/(app)/pte';
import PteLearnScreen from '@/app/(app)/pte-learn';
import { PronunciationButton } from '@/components/pronunciation-button';

jest.mock('expo-router', () => ({
  router: { push: jest.fn() },
  useLocalSearchParams: jest.fn(),
  useFocusEffect: (callback: React.EffectCallback) =>
    jest.requireActual('react').useEffect(callback, [callback]),
  Link: ({ children }: React.PropsWithChildren) => <>{children}</>,
}));
jest.mock('@/components/pronunciation-button', () => ({
  PronunciationButton: jest.fn(() => null),
}));

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  jest.mocked(useLocalSearchParams).mockReturnValue({ count: '2' });
});
afterEach(() => jest.useRealTimers());

test('Learn uses the chosen count and requires valid collocation settings', async () => {
  await render(<PteScreen />);
  await fireEvent.changeText(
    screen.getByLabelText('Number of collocations'),
    '2',
  );
  await fireEvent.press(screen.getByRole('button', { name: 'Learn' }));
  expect(router.push).toHaveBeenCalledWith({
    pathname: '/pte-learn',
    params: { count: '2' },
  });
  await fireEvent.changeText(
    screen.getByLabelText('Number of collocations'),
    '0',
  );
  expect(screen.getByRole('button', { name: 'Learn' })).toBeDisabled();
  await fireEvent.changeText(
    screen.getByLabelText('Number of collocations'),
    '2',
  );
  await fireEvent.press(screen.getByRole('checkbox', { name: 'Collocation' }));
  expect(screen.getByRole('button', { name: 'Learn' })).toBeDisabled();
});

test('answers show feedback, lock the score, and finish the requested session', async () => {
  await render(<PteLearnScreen />);
  expect(screen.getByText('Word 1 of 2')).toBeTruthy();
  await act(async () => jest.advanceTimersByTime(22000));
  expect(screen.getByLabelText('Elapsed time 00:22')).toBeTruthy();
  await fireEvent.press(
    screen.getByRole('button', { name: 'B. to show a mutual relationship' }),
  );
  expect(screen.getByText('Correct!')).toBeTruthy();
  expect(
    screen.getByRole('button', { name: 'A. to ignore data' }),
  ).toBeDisabled();
  await fireEvent.press(screen.getByRole('button', { name: 'Next' }));
  expect(screen.getByText('Word 2 of 2')).toBeTruthy();
  await fireEvent.press(
    screen.getByRole('button', { name: 'A. to sketch a picture' }),
  );
  expect(
    screen.getByText('Correct answer: to reach a judgement from evidence.'),
  ).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Finish' }));
  expect(screen.getByText('1 of 2 correct · 00:22')).toBeTruthy();
  await act(async () => jest.advanceTimersByTime(3000));
  expect(screen.getByText('1 of 2 correct · 00:22')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Learn again' }));
  expect(screen.getByText('Word 1 of 2')).toBeTruthy();
  expect(screen.getByLabelText('Elapsed time 00:00')).toBeTruthy();
});

test('caps sessions to available content and passes Auto Speaking to pronunciation', async () => {
  jest.mocked(useLocalSearchParams).mockReturnValue({ count: '50' });
  await render(<PteLearnScreen />);
  expect(screen.getByText('Word 1 of 10')).toBeTruthy();
  expect(
    screen.getByText('This session includes all 10 available starter items.'),
  ).toBeTruthy();
  await fireEvent.press(
    screen.getByRole('checkbox', { name: 'Auto Speaking' }),
  );
  expect(jest.mocked(PronunciationButton).mock.lastCall?.[0]).toEqual({
    word: 'correlate',
    active: true,
    autoSpeak: true,
  });
  await fireEvent.press(
    screen.getByRole('button', { name: 'B. to show a mutual relationship' }),
  );
  await fireEvent.press(screen.getByRole('button', { name: 'Next' }));
  expect(jest.mocked(PronunciationButton).mock.lastCall?.[0]).toEqual({
    word: 'draw a conclusion',
    active: true,
    autoSpeak: true,
  });
});
