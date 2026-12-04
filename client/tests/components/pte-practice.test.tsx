import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { router, useLocalSearchParams } from 'expo-router';
import PteScreen from '@/app/(app)/pte';
import PtePracticeScreen from '@/app/(app)/pte-practice';
import {
  answerPteCollocation,
  loadLearnedPteCollocations,
  loadPteCollocations,
} from '@/services/common-words';

jest.mock('expo-router', () => ({
  router: { push: jest.fn() },
  useLocalSearchParams: jest.fn(),
  useFocusEffect: (callback: React.EffectCallback) =>
    jest.requireActual('react').useEffect(callback, [callback]),
  Link: ({ children }: React.PropsWithChildren) => <>{children}</>,
}));
jest.mock('@/components/pronunciation-button', () => ({
  PronunciationButton: () => null,
}));
jest.mock('@/services/common-words', () => ({
  loadLearnedPteCollocations: jest.fn(),
  loadPteCollocations: jest.fn(),
  answerPteCollocation: jest.fn(),
}));
const question = {
  id: 'learned-question',
  word: 'abstract concept',
  ipa: '/test/',
  partOfSpeech: 'noun phrase',
  example: 'Justice is an abstract concept.',
  explanation: 'Choose the meaning.',
  question: 'Choose the meaning of the collocation.',
  choices: [
    'An idea without physical form',
    'A payment',
    'A journey',
    'A weather event',
  ] as const,
};
beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  jest.mocked(useLocalSearchParams).mockReturnValue({ count: '2' });
  jest.mocked(loadLearnedPteCollocations).mockResolvedValue([question]);
  jest.mocked(answerPteCollocation).mockResolvedValue({
    result: 'correct',
    correctIndex: 0,
    explanation: 'A learned explanation.',
  });
});
afterEach(() => jest.useRealTimers());
test('Practice opens learned collocations independently of Learn settings', async () => {
  await render(<PteScreen />);
  expect(
    screen.getByText('Collocations learned in the past 24 hours.'),
  ).toBeTruthy();
  await fireEvent.changeText(
    screen.getByLabelText('Number of collocations'),
    '0',
  );
  await fireEvent.press(screen.getByRole('checkbox', { name: 'Collocation' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Practice' }));
  expect(router.push).toHaveBeenCalledWith({
    pathname: '/pte-practice',
    params: { method: 'yesterday' },
  });
  expect(screen.getByRole('radio', { name: 'Yesterday' })).toBeChecked();
  await fireEvent.press(screen.getByRole('radio', { name: 'SM-2 recall' }));
  expect(screen.getByRole('radio', { name: 'Yesterday' })).not.toBeChecked();
  expect(screen.getByRole('radio', { name: 'SM-2 recall' })).toBeChecked();
  await fireEvent.press(screen.getByRole('button', { name: 'Practice' }));
  expect(router.push).toHaveBeenLastCalledWith({
    pathname: '/pte-practice',
    params: { method: 'sm2' },
  });
});
test('Practice shares the Learn layout, loads learned data, grades answers and starts again', async () => {
  await render(<PtePracticeScreen />);
  expect(loadLearnedPteCollocations).toHaveBeenCalledWith(
    2,
    expect.any(AbortSignal),
    'yesterday',
  );
  expect(loadPteCollocations).not.toHaveBeenCalled();
  expect(screen.getByText('abstract concept')).toBeTruthy();
  expect(screen.getByText('Collocation 1 of 1')).toBeTruthy();
  expect(
    screen.getByRole('progressbar', { name: 'Practice progress' }),
  ).toBeTruthy();
  expect(screen.queryByText('Complete the sentence')).toBeNull();
  expect(screen.queryByLabelText('Your answer')).toBeNull();
  await fireEvent.press(
    screen.getByRole('button', { name: 'A. An idea without physical form' }),
  );
  expect(answerPteCollocation).toHaveBeenCalledWith('learned-question', 0);
  expect(screen.getByText('Correct!')).toBeTruthy();
  expect(screen.getByText('A learned explanation.')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Finish' })).toBeNull();
  await act(async () => jest.advanceTimersByTime(800));
  expect(screen.getByText('Session complete')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Practice again' }));
  expect(loadLearnedPteCollocations).toHaveBeenCalledTimes(2);
});
test('empty learned collection prompts learning without starter questions', async () => {
  jest.mocked(loadLearnedPteCollocations).mockResolvedValue([]);
  await render(<PtePracticeScreen />);
  expect(
    screen.getByText('No collocations learned in the past 24 hours.'),
  ).toBeTruthy();
  expect(screen.queryByText('abstract concept')).toBeNull();
  expect(loadPteCollocations).not.toHaveBeenCalled();
});
test('Practice failures can be retried without switching to Learn', async () => {
  jest
    .mocked(loadLearnedPteCollocations)
    .mockRejectedValueOnce(new Error('private'));
  await render(<PtePracticeScreen />);
  await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
  expect(screen.getByText('abstract concept')).toBeTruthy();
  expect(loadPteCollocations).not.toHaveBeenCalled();
});

test('SM-2 route uses the selected recall method and displays a due-specific empty state', async () => {
  jest
    .mocked(useLocalSearchParams)
    .mockReturnValue({ count: '2', method: 'sm2' });
  jest.mocked(loadLearnedPteCollocations).mockResolvedValue([]);
  await render(<PtePracticeScreen />);
  expect(loadLearnedPteCollocations).toHaveBeenCalledWith(
    2,
    expect.any(AbortSignal),
    'sm2',
  );
  expect(
    screen.getByText('No collocations are due for SM-2 recall.'),
  ).toBeTruthy();
});
