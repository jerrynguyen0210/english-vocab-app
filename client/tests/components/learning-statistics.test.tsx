import React from 'react';
import { render, screen } from '@testing-library/react-native';
import { LearningStatistics } from '@/components/learning-statistics';
import HomeScreen from '@/app/(app)/index';
import { authenticatedFetch } from '@/services/auth';

const summary = {
  due_count: 19,
  saved_count: 24,
  learned_count: 8,
  learned_today_count: 3,
  total_count: 30,
  daily_remaining: 50,
};

test('shows actual counts with proportional column heights', async () => {
  await render(<LearningStatistics summary={summary} />);
  expect(screen.getByLabelText(/Learned today: 3. Total: 30/)).toBeTruthy();
  expect(screen.getByTestId('bar-Learned today')).toHaveStyle({
    height: 16.875,
  });
  expect(screen.getByTestId('bar-Total')).toHaveStyle({ height: 168.75 });
  expect(screen.queryByTestId('bar-Saved')).toBeNull();
  expect(screen.queryByTestId('bar-Learned')).toBeNull();
  expect(screen.queryByTestId('bar-Words due today')).toBeNull();
});

test('keeps zero counts at zero height with a valid axis', async () => {
  await render(
    <LearningStatistics
      summary={{
        ...summary,
        due_count: 0,
        saved_count: 0,
        learned_count: 0,
        learned_today_count: 0,
        total_count: 0,
      }}
    />,
  );
  expect(screen.getByTestId('bar-Total')).toHaveStyle({ height: 0 });
  expect(screen.getByText('4')).toBeTruthy();
});

test('loads home statistics even when the saved bank is empty', async () => {
  jest.mocked(authenticatedFetch).mockResolvedValueOnce({
    ok: true,
    json: async () => ({ ...summary, due_count: 0, saved_count: 0 }),
  } as Response);
  await render(<HomeScreen />);
  await screen.findByLabelText(/Learned today: 3. Total: 30/);
  expect(authenticatedFetch).toHaveBeenCalledWith('/reviews/summary');
  expect(screen.queryByText('Good morning')).toBeNull();
  expect(screen.queryByText('Empty word bank')).toBeNull();
  expect(screen.queryByText('What would you like to do?')).toBeNull();
  expect(screen.queryByText('Your daily progress')).toBeNull();
  expect(screen.queryByText('Add your first word')).toBeNull();
});
