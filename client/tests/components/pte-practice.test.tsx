import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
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
  jest.clearAllMocks();
  jest.mocked(useLocalSearchParams).mockReturnValue({ count: '2' });
  jest.mocked(loadLearnedPteCollocations).mockResolvedValue([question]);
  jest.mocked(answerPteCollocation).mockResolvedValue({
    result: 'correct',
    correctIndex: 0,
    explanation: 'A learned explanation.',
  });
});
test('Practice opens learned collocations independently of Learn settings', async () => {
  await render(<PteScreen />);
  expect(screen.getByText('Review your learned collocations.')).toBeTruthy();
  await fireEvent.changeText(
    screen.getByLabelText('Number of collocations'),
    '0',
  );
  await fireEvent.press(screen.getByRole('checkbox', { name: 'Collocation' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Practice' }));
  expect(router.push).toHaveBeenCalledWith('/pte-practice');
});
test('Practice shares the Learn layout, loads learned data, grades answers and starts again', async () => {
  await render(<PtePracticeScreen />);
  expect(loadLearnedPteCollocations).toHaveBeenCalledWith(
    2,
    expect.any(AbortSignal),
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
  await fireEvent.press(screen.getByRole('button', { name: 'Finish' }));
  expect(screen.getByText('Session complete')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Practice again' }));
  expect(loadLearnedPteCollocations).toHaveBeenCalledTimes(2);
});
test('empty learned collection prompts learning without starter questions', async () => {
  jest.mocked(loadLearnedPteCollocations).mockResolvedValue([]);
  await render(<PtePracticeScreen />);
  expect(
    screen.getByText(
      'No learned collocations yet. Learn some collocations first.',
    ),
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
