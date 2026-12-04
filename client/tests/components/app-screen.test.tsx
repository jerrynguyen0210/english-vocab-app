import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';
import { AppScreen } from '@/components/app-screen';

jest.unmock('@/components/app-screen');
jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: require('react-native').View,
}));

async function scrollTo(y: number) {
  await fireEvent.scroll(screen.getByTestId('app-scroll'), {
    nativeEvent: {
      contentOffset: { x: 0, y },
      contentSize: { width: 360, height: 1600 },
      layoutMeasurement: { width: 360, height: 600 },
    },
  });
}

function expectHidden(hidden: boolean) {
  expect(
    screen.getByTestId('app-navigation', { includeHiddenElements: true }).props
      .accessibilityElementsHidden,
  ).toBe(hidden);
  expect(
    screen.getByTestId('app-navigation', { includeHiddenElements: true }).props
      .pointerEvents,
  ).toBe(hidden ? 'none' : 'auto');
}

test('hides on downward scrolling and restores navigation on upward scrolling', async () => {
  await render(
    <AppScreen selected="Home">
      <Text>Content</Text>
    </AppScreen>,
  );
  expectHidden(false);
  await scrollTo(80);
  expectHidden(true);
  await scrollTo(77);
  expectHidden(true);
  await scrollTo(66);
  expectHidden(false);
  await scrollTo(100);
  expectHidden(true);
  await scrollTo(0);
  expectHidden(false);
});

test('ignores edge bounce and small direction changes', async () => {
  await render(
    <AppScreen selected="Home">
      <Text>Content</Text>
    </AppScreen>,
  );
  await scrollTo(-30);
  expectHidden(false);
  await scrollTo(1000);
  expectHidden(true);
  await scrollTo(1050);
  await scrollTo(1000);
  expectHidden(true);
  await scrollTo(995);
  expectHidden(true);
  await scrollTo(988);
  expectHidden(false);
});
