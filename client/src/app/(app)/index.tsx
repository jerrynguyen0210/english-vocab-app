import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { authenticatedFetch } from '@/services/auth';
import { connectionMessage } from '@/services/connectivity';
import type { LearningSummary } from '@/services/review';
import { LearningStatistics } from '@/components/learning-statistics';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppScreen } from '@/components/app-screen';
import { ThemedText } from '@/components/themed-text';
import { WordwellColors as colors } from '@/constants/wordwell-theme';

export default function HomeScreen() {
  const [summary, setSummary] = useState<LearningSummary | null>(null);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  useFocusEffect(
    useCallback(() => {
      void retry;
      let active = true;
      setSummary(null);
      setError('');
      void authenticatedFetch('/reviews/summary')
        .then(async (response) => {
          if (!response.ok) throw new Error();
          const result: LearningSummary = await response.json();
          if (active) setSummary(result);
        })
        .catch((failure) => {
          if (active)
            setError(
              connectionMessage(
                failure,
                'Could not load your progress. Please try again.',
              ),
            );
        });
      return () => {
        active = false;
      };
    }, [retry]),
  );
  return (
    <AppScreen selected="Home">
      <View style={styles.content}>
        {summary ? (
          <LearningStatistics summary={summary} />
        ) : error ? (
          <View accessibilityLiveRegion="polite" style={styles.errorState}>
            <ThemedText style={styles.status}>{error}</ThemedText>
            <Pressable
              accessibilityRole="button"
              onPress={() => setRetry((value) => value + 1)}
              style={styles.retry}
            >
              <ThemedText style={styles.retryText}>Try again</ThemedText>
            </Pressable>
          </View>
        ) : (
          <ThemedText style={styles.status} accessibilityLiveRegion="polite">
            Loading your learning statistics…
          </ThemedText>
        )}
      </View>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  content: {
    width: '100%',
    maxWidth: 600,
    alignSelf: 'center',
    paddingHorizontal: 22,
    paddingTop: 12,
    paddingBottom: 36,
  },
  status: { color: colors.secondary, marginTop: 28, textAlign: 'center' },
  errorState: { gap: 16 },
  retry: {
    minHeight: 48,
    padding: 12,
    borderRadius: 12,
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  retryText: { color: colors.primary, fontSize: 15, fontWeight: '600' },
});
