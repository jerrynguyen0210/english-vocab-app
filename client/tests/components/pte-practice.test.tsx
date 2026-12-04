import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { router, useLocalSearchParams } from 'expo-router';
import PteScreen from '@/app/(app)/pte';
import PtePracticeScreen from '@/app/(app)/pte-practice';

jest.mock('expo-router', () => ({
  router: { push: jest.fn() },
  useLocalSearchParams: jest.fn(),
  Link: ({ children }: React.PropsWithChildren) => <>{children}</>,
}));

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(useLocalSearchParams).mockReturnValue({ count: '2' });
});

test('Practice allows exactly one source and stays independent of Learn settings', async () => {
  await render(<PteScreen />);
  await fireEvent.changeText(
    screen.getByLabelText('Number of collocations'),
    '2',
  );
  await fireEvent.press(screen.getByRole('button', { name: 'Practice' }));
  expect(router.push).toHaveBeenCalledWith('/pte-practice');
  await fireEvent.changeText(
    screen.getByLabelText('Number of collocations'),
    '0',
  );
  expect(screen.getByRole('button', { name: 'Practice' })).toBeEnabled();
  await fireEvent.changeText(
    screen.getByLabelText('Number of collocations'),
    '2',
  );
  await fireEvent.press(screen.getByRole('checkbox', { name: 'Collocation' }));
  expect(screen.getByRole('button', { name: 'Practice' })).toBeEnabled();
  expect(screen.getByRole('radio', { name: 'Yesterday' })).toBeChecked();
  expect(screen.getByRole('radio', { name: 'SM-2 recall' })).not.toBeChecked();
  await fireEvent.press(screen.getByRole('radio', { name: 'SM-2 recall' }));
  expect(screen.getByRole('button', { name: 'Practice' })).toBeEnabled();
  expect(screen.getByRole('radio', { name: 'Yesterday' })).not.toBeChecked();
  expect(screen.getByRole('radio', { name: 'SM-2 recall' })).toBeChecked();
  await fireEvent.press(screen.getByRole('radio', { name: 'SM-2 recall' }));
  expect(screen.getByRole('radio', { name: 'SM-2 recall' })).toBeChecked();
  await fireEvent.press(screen.getByRole('radio', { name: 'Yesterday' }));
  expect(screen.getByRole('radio', { name: 'Yesterday' })).toBeChecked();
  expect(screen.getByRole('radio', { name: 'SM-2 recall' })).not.toBeChecked();
});

test('button and Enter submissions give feedback, prevent duplicate scoring, and complete the session', async () => {
  await render(<PtePracticeScreen />);
  expect(
    screen.getByText('We will _____ the teams for better efficiency.'),
  ).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Check answer' })).toBeDisabled();
  const input = screen.getByLabelText('Your answer');
  await fireEvent.changeText(input, '   ');
  await fireEvent(input, 'submitEditing');
  expect(screen.queryByText('Correct!')).toBeNull();
  await fireEvent.changeText(input, ' Reorganise ');
  await fireEvent.press(screen.getByRole('button', { name: 'Check answer' }));
  expect(screen.getByText('Correct!')).toBeTruthy();
  await fireEvent(input, 'submitEditing');
  await fireEvent.press(screen.getByRole('button', { name: 'Next' }));
  expect(screen.getByText('Question 2 of 2')).toBeTruthy();
  expect(screen.getByLabelText('Your answer').props.value).toBe('');
  await fireEvent.changeText(screen.getByLabelText('Your answer'), 'concluson');
  await fireEvent(screen.getByLabelText('Your answer'), 'submitEditing');
  expect(screen.getByText('Correct answer: conclusion.')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Finish' }));
  expect(screen.getByText('1 of 2 correct')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Practice again' }));
  expect(screen.getByText('Question 1 of 2')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Check answer' })).toBeDisabled();
});

test('accepts American spelling and supports a one-question session', async () => {
  jest.mocked(useLocalSearchParams).mockReturnValue({ count: '1' });
  await render(<PtePracticeScreen />);
  await fireEvent.changeText(
    screen.getByLabelText('Your answer'),
    'reorganize',
  );
  await fireEvent(screen.getByLabelText('Your answer'), 'submitEditing');
  expect(screen.getByText('Correct!')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Finish' }));
  expect(screen.getByText('1 of 1 correct')).toBeTruthy();
});

test('limits larger requests to available starter questions', async () => {
  jest.mocked(useLocalSearchParams).mockReturnValue({ count: '50' });
  await render(<PtePracticeScreen />);
  expect(screen.getByText('Question 1 of 10')).toBeTruthy();
  expect(
    screen.getByText('This session includes all 10 available starter items.'),
  ).toBeTruthy();
});

test('four suggestions fill the answer without submitting and update for the next question', async () => {
  await render(<PtePracticeScreen />);
  expect(screen.getAllByRole('button', { name: /^Use / })).toHaveLength(4);
  await fireEvent.press(screen.getByRole('button', { name: 'Use recognise' }));
  expect(screen.getByLabelText('Your answer').props.value).toBe('recognise');
  expect(screen.queryByText('Correct!')).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Use reorganise' }));
  expect(screen.getByLabelText('Your answer').props.value).toBe('reorganise');
  expect(
    screen.getByRole('button', { name: 'Use reorganise' }).props
      .accessibilityState.selected,
  ).toBe(true);
  await fireEvent.changeText(
    screen.getByLabelText('Your answer'),
    'reorganize',
  );
  expect(
    screen.getByRole('button', { name: 'Use reorganise' }).props
      .accessibilityState.selected,
  ).toBe(false);
  await fireEvent.press(screen.getByRole('button', { name: 'Check answer' }));
  expect(screen.getByText('Correct!')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Use recognise' })).toBeDisabled();
  await fireEvent.press(screen.getByRole('button', { name: 'Use recognise' }));
  expect(screen.getByLabelText('Your answer').props.value).toBe('reorganize');
  await fireEvent.press(screen.getByRole('button', { name: 'Next' }));
  expect(screen.getAllByRole('button', { name: /^Use / })).toHaveLength(4);
  expect(screen.queryByRole('button', { name: 'Use recognise' })).toBeNull();
  expect(screen.getByRole('button', { name: 'Use conclusion' })).toBeEnabled();
  expect(screen.getByLabelText('Your answer').props.value).toBe('');
});
