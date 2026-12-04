import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { router, useLocalSearchParams } from 'expo-router';
import PteScreen from '@/app/(app)/pte';
import PteLearnScreen from '@/app/(app)/pte-learn';
import { PronunciationButton } from '@/components/pronunciation-button';
import {
  answerPteCollocation,
  loadPteCollocations,
} from '@/services/common-words';

let mockFocused = true;

jest.mock('expo-router', () => ({
  router: { push: jest.fn() },
  useLocalSearchParams: jest.fn(),
  useFocusEffect: (callback: React.EffectCallback) =>
    jest
      .requireActual('react')
      .useEffect(
        () => (mockFocused ? callback() : undefined),
        [callback, mockFocused],
      ),
  Link: ({ children }: React.PropsWithChildren) => <>{children}</>,
}));
jest.mock('@/components/pronunciation-button', () => ({
  PronunciationButton: jest.fn(() => null),
}));
jest.mock('@/services/common-words', () => ({
  loadPteCollocations: jest.fn(),
  answerPteCollocation: jest.fn(),
}));

const questions = [
  {
    id: 'q1',
    word: 'abstract concept',
    ipa: '/test/',
    partOfSpeech: 'noun phrase',
    example: 'Justice is an abstract concept.',
    explanation: 'Choose a meaning.',
    question: 'Choose the meaning of the collocation.',
    choices: [
      'a physical object',
      'an idea without physical form',
      'a payment',
      'a journey',
    ] as const,
  },
  {
    id: 'q2',
    word: 'academic career',
    ipa: '/test/',
    partOfSpeech: 'noun phrase',
    example: 'Her academic career spans decades.',
    explanation: 'Choose a meaning.',
    question: 'Choose the meaning of the collocation.',
    choices: [
      'a school building',
      'a financial report',
      'a working life in education',
      'a weather event',
    ] as const,
  },
];

beforeEach(() => {
  mockFocused = true;
  jest.useFakeTimers();
  jest.clearAllMocks();
  jest.mocked(useLocalSearchParams).mockReturnValue({ count: '2' });
  jest.mocked(loadPteCollocations).mockResolvedValue(questions);
  jest.mocked(answerPteCollocation).mockImplementation(async (id, selected) => {
    const correctIndex = id === 'q1' ? 1 : 2;
    return {
      result: selected === correctIndex ? 'correct' : 'incorrect',
      correctIndex,
      explanation: 'Server explanation.',
    };
  });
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
    '51',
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
  expect(loadPteCollocations).toHaveBeenCalledWith(2, expect.any(AbortSignal));
  expect(screen.getByText('Collocation 1 of 2')).toBeTruthy();
  await act(async () => jest.advanceTimersByTime(22000));
  expect(screen.getByLabelText('Elapsed time 00:22')).toBeTruthy();
  await fireEvent.press(
    screen.getByRole('button', { name: 'B. an idea without physical form' }),
  );
  expect(screen.getByText('Correct!')).toBeTruthy();
  expect(
    screen.getByRole('button', { name: 'A. a physical object' }),
  ).toBeDisabled();
  expect(answerPteCollocation).toHaveBeenCalledWith('q1', 1);
  expect(screen.getByText('Server explanation.')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Next' })).toBeNull();
  await act(async () => jest.advanceTimersByTime(799));
  expect(screen.getByText('Collocation 1 of 2')).toBeTruthy();
  await act(async () => jest.advanceTimersByTime(1));
  expect(screen.getByText('Collocation 2 of 2')).toBeTruthy();
  await fireEvent.press(
    screen.getByRole('button', { name: 'A. a school building' }),
  );
  expect(
    screen.getByText('Correct answer: a working life in education.'),
  ).toBeTruthy();
  await act(async () => jest.advanceTimersByTime(5000));
  expect(screen.getByText('Collocation 2 of 2')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Finish' }));
  expect(screen.getByText('1 of 2 correct · 00:27')).toBeTruthy();
  await act(async () => jest.advanceTimersByTime(3000));
  expect(screen.getByText('1 of 2 correct · 00:27')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Learn again' }));
  expect(loadPteCollocations).toHaveBeenCalledTimes(2);
  expect(screen.getByText('Collocation 1 of 2')).toBeTruthy();
  expect(screen.getByLabelText('Elapsed time 00:00')).toBeTruthy();
});

test('uses the returned bank count and passes Auto Speaking to pronunciation', async () => {
  jest.mocked(useLocalSearchParams).mockReturnValue({ count: '50' });
  await render(<PteLearnScreen />);
  expect(loadPteCollocations).toHaveBeenCalledWith(50, expect.any(AbortSignal));
  expect(screen.getByText('Collocation 1 of 2')).toBeTruthy();
  expect(
    screen.getByText('This session includes 2 available collocations.'),
  ).toBeTruthy();
  await fireEvent.press(
    screen.getByRole('checkbox', { name: 'Auto Speaking' }),
  );
  expect(jest.mocked(PronunciationButton).mock.lastCall?.[0]).toEqual({
    word: 'abstract concept',
    active: true,
    autoSpeak: true,
  });
  await fireEvent.press(
    screen.getByRole('button', { name: 'B. an idea without physical form' }),
  );
  await act(async () => jest.advanceTimersByTime(800));
  expect(jest.mocked(PronunciationButton).mock.lastCall?.[0]).toEqual({
    word: 'academic career',
    active: true,
    autoSpeak: true,
  });
});

test('generation failure can be retried', async () => {
  jest
    .mocked(loadPteCollocations)
    .mockRejectedValueOnce(new Error('private details'));
  await render(<PteLearnScreen />);
  expect(
    screen.getByText('Could not prepare collocations. Please try again.'),
  ).toBeTruthy();
  expect(screen.queryByText('private details')).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
  expect(screen.getByText('abstract concept')).toBeTruthy();
});

test('answer failure retries the same selected answer before allowing next', async () => {
  jest
    .mocked(answerPteCollocation)
    .mockRejectedValueOnce(new Error('network error'));
  await render(<PteLearnScreen />);
  await fireEvent.press(
    screen.getByRole('button', { name: 'B. an idea without physical form' }),
  );
  expect(screen.queryByRole('button', { name: 'Next' })).toBeNull();
  await act(async () => jest.advanceTimersByTime(3000));
  expect(screen.getByText('Collocation 1 of 2')).toBeTruthy();
  expect(
    screen.getByRole('button', { name: 'A. a physical object' }),
  ).toBeDisabled();
  await fireEvent.press(screen.getByRole('button', { name: 'Retry answer' }));
  expect(answerPteCollocation).toHaveBeenNthCalledWith(1, 'q1', 1);
  expect(answerPteCollocation).toHaveBeenNthCalledWith(2, 'q1', 1);
  expect(screen.getByText('Correct!')).toBeTruthy();
});

test('pending generation shows loading and aborts on unmount', async () => {
  jest.mocked(loadPteCollocations).mockReturnValueOnce(new Promise(() => {}));
  const view = await render(<PteLearnScreen />);
  expect(
    screen.getByText('Preparing your collocation questions…'),
  ).toBeTruthy();
  const signal = jest.mocked(loadPteCollocations).mock.calls[0][1]!;
  await view.unmount();
  expect(signal.aborted).toBe(true);
});

test('the final correct answer completes automatically and cancels pending timers on exit', async () => {
  jest.mocked(loadPteCollocations).mockResolvedValueOnce([questions[0]]);
  const view = await render(<PteLearnScreen />);
  await fireEvent.press(
    screen.getByRole('button', { name: 'B. an idea without physical form' }),
  );
  expect(screen.getByText('Completing your session…')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Finish' })).toBeNull();
  await act(async () => jest.advanceTimersByTime(800));
  expect(screen.getByText('Session complete')).toBeTruthy();
  expect(screen.getByText('1 of 1 correct · 00:00')).toBeTruthy();
  await view.unmount();
  const schedule = jest.spyOn(globalThis, 'setTimeout');
  const cancel = jest.spyOn(globalThis, 'clearTimeout');
  const again = await render(<PteLearnScreen />);
  await fireEvent.press(
    screen.getByRole('button', { name: 'B. an idea without physical form' }),
  );
  const advanceTimerIndex = schedule.mock.calls.findIndex(
    ([, delay]) => delay === 800,
  );
  expect(advanceTimerIndex).toBeGreaterThanOrEqual(0);
  const timer = schedule.mock.results[advanceTimerIndex].value;
  await again.unmount();
  expect(cancel).toHaveBeenCalledWith(timer);
  schedule.mockRestore();
  cancel.mockRestore();
});

test('automatic progression pauses when the route loses focus and resumes on return', async () => {
  const view = await render(<PteLearnScreen />);
  await fireEvent.press(
    screen.getByRole('button', { name: 'B. an idea without physical form' }),
  );
  await act(async () => jest.advanceTimersByTime(400));
  mockFocused = false;
  await view.rerender(<PteLearnScreen />);
  await act(async () => jest.advanceTimersByTime(5000));
  expect(screen.getByText('Collocation 1 of 2')).toBeTruthy();
  mockFocused = true;
  await view.rerender(<PteLearnScreen />);
  await act(async () => jest.advanceTimersByTime(800));
  expect(screen.getByText('Collocation 2 of 2')).toBeTruthy();
  expect(answerPteCollocation).toHaveBeenCalledTimes(1);
});

test('does not advance until the server confirms a correct answer', async () => {
  let confirm!: (answer: {
    result: 'correct';
    correctIndex: number;
    explanation: string;
  }) => void;
  jest.mocked(answerPteCollocation).mockReturnValueOnce(
    new Promise((resolve) => {
      confirm = resolve;
    }),
  );
  await render(<PteLearnScreen />);
  await fireEvent.press(
    screen.getByRole('button', { name: 'B. an idea without physical form' }),
  );
  await act(async () => jest.advanceTimersByTime(5000));
  expect(screen.getByText('Checking your answer…')).toBeTruthy();
  expect(screen.getByText('Collocation 1 of 2')).toBeTruthy();
  await act(async () =>
    confirm({ result: 'correct', correctIndex: 1, explanation: 'Confirmed.' }),
  );
  await act(async () => jest.advanceTimersByTime(800));
  expect(screen.getByText('Collocation 2 of 2')).toBeTruthy();
});
