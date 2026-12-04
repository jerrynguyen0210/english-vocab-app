import { useFocusEffect } from 'expo-router';
import { Image } from 'expo-image';
import { useCallback, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  Platform,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';
import { authenticatedFetch } from '@/services/auth';
import { connectionMessage } from '@/services/connectivity';
import type { LearningSummary } from '@/services/review';
import { LearningStatistics } from '@/components/learning-statistics';
import { NavigationLink } from '@/components/navigation-link';
import { AppScreen } from '@/components/app-screen';
import { ThemedText } from '@/components/themed-text';
import { WordwellColors as colors } from '@/constants/wordwell-theme';

const paths = [
  {
    title: 'Grow your word bank',
    detail: 'Save a new word, meaning, and example.',
    href: '/add-word',
    icon: require('@/assets/images/wordwell/add-active.svg'),
  },
  {
    title: 'Explore PTE collocations',
    detail: 'Learn academic phrases and practise recall.',
    href: '/pte',
    icon: require('@/assets/images/wordwell/pte-active.svg'),
  },
] as const;

export default function HomeScreen() {
  const { width } = useWindowDimensions();
  const availableWidth =
    width - (Platform.OS === 'web' && width >= 1000 ? 248 : 0);
  const wide = availableWidth >= 900;
  const [summary, setSummary] = useState<LearningSummary | null>(null);
  const [error, setError] = useState('');
  const request = useRef(0);
  const loadProgress = useCallback(async () => {
    const current = ++request.current;
    setSummary(null);
    setError('');
    try {
      const response = await authenticatedFetch('/reviews/summary');
      if (!response.ok) throw new Error();
      const result: LearningSummary = await response.json();
      if (current === request.current) setSummary(result);
    } catch (failure) {
      if (current === request.current)
        setError(
          connectionMessage(
            failure,
            'Could not load your progress. Please try again.',
          ),
        );
    }
  }, []);
  useFocusEffect(
    useCallback(() => {
      void loadProgress();
      return () => {
        request.current += 1;
      };
    }, [loadProgress]),
  );
  return (
    <AppScreen selected="Home">
      <View style={[styles.content, wide && styles.wideContent]}>
        <View style={styles.intro}>
          <ThemedText style={styles.eyebrow}>
            YOUR DAILY DOSE OF ENGLISH
          </ThemedText>
          <ThemedText accessibilityRole="header" style={styles.title}>
            Make room for new words.
          </ThemedText>
          <ThemedText style={styles.description}>
            A few words today. More confidence tomorrow.
          </ThemedText>
        </View>
        <View style={[styles.hero, wide && styles.heroWide]}>
          <View style={styles.heroCopy}>
            <View style={styles.heroBadge}>
              <View style={styles.badgeDot} />
              <ThemedText style={styles.heroEyebrow}>
                A LITTLE PRACTICE GOES A LONG WAY
              </ThemedText>
            </View>
            <ThemedText accessibilityRole="header" style={styles.heroTitle}>
              Small steps. Bigger possibilities.
            </ThemedText>
            <ThemedText style={styles.heroDescription}>
              Revisit your saved words and practise recalling what you’ve
              learned.
            </ThemedText>
            <NavigationLink
              href="/review-preparation"
              label="Start a review"
              style={styles.primaryAction}
            >
              <ThemedText style={styles.primaryText}>Start a review</ThemedText>
              <ThemedText accessible={false} style={styles.primaryText}>
                →
              </ThemedText>
            </NavigationLink>
          </View>
          {wide && (
            <View style={styles.heroAside}>
              <Image
                source={require('@/assets/images/wordwell/learning-studio.svg')}
                contentFit="contain"
                style={styles.heroIcon}
                accessible={false}
              />
              <ThemedText style={styles.asideTitle}>
                Learn. Recall. Repeat.
              </ThemedText>
            </View>
          )}
        </View>
        <View style={styles.sectionHeading}>
          <ThemedText accessibilityRole="header" style={styles.sectionTitle}>
            Your progress
          </ThemedText>
          <ThemedText style={styles.sectionDetail}>
            Every word counts
          </ThemedText>
        </View>
        {summary ? (
          <View style={styles.metrics}>
            {[
              {
                label: 'Learned today',
                value: summary.learned_today_count,
                detail: 'New words & collocations',
              },
              {
                label: 'Total vocabulary',
                value: summary.total_count,
                detail: 'Across all learning modes',
              },
              {
                label: 'Saved words due',
                value: summary.due_count,
                detail: 'Ready for spaced recall',
              },
            ].map(({ label, value, detail }, index) => (
              <View
                key={label}
                style={[
                  styles.metric,
                  [styles.metricGreen, styles.metricPeach, styles.metricLilac][
                    index
                  ],
                ]}
              >
                <ThemedText style={styles.metricLabel}>{label}</ThemedText>
                <ThemedText style={styles.metricValue}>{value}</ThemedText>
                <ThemedText style={styles.metricDetail}>{detail}</ThemedText>
              </View>
            ))}
          </View>
        ) : error ? (
          <View accessibilityLiveRegion="polite" style={styles.errorState}>
            <ThemedText style={styles.status}>{error}</ThemedText>
            <Pressable
              accessibilityRole="button"
              onPress={() => void loadProgress()}
              style={({ pressed }) => [
                styles.retry,
                pressed && { opacity: 0.7 },
              ]}
            >
              <ThemedText style={styles.retryText}>Try again</ThemedText>
            </Pressable>
          </View>
        ) : (
          <View style={styles.loading} accessibilityLiveRegion="polite">
            <ActivityIndicator color={colors.primary} />
            <ThemedText style={styles.description}>
              Loading your learning statistics…
            </ThemedText>
          </View>
        )}
        <View style={[styles.learningGrid, wide && styles.learningGridWide]}>
          <View style={styles.chartPanel}>
            {summary ? (
              <LearningStatistics summary={summary} />
            ) : (
              <View style={styles.progressPlaceholder}>
                <ThemedText style={styles.sectionTitle}>
                  Learning statistics
                </ThemedText>
                <ThemedText style={styles.description}>
                  {error
                    ? 'Your chart will appear when progress is available.'
                    : 'Getting your latest progress…'}
                </ThemedText>
              </View>
            )}
          </View>
          <View style={styles.paths}>
            <ThemedText accessibilityRole="header" style={styles.sectionTitle}>
              Keep learning
            </ThemedText>
            {paths.map(({ title, detail, href, icon }, index) => (
              <NavigationLink
                key={href}
                href={href}
                label={title}
                style={[styles.path, index === 1 && styles.pathPte]}
              >
                <View style={styles.pathIcon}>
                  <Image source={icon} style={styles.icon} accessible={false} />
                </View>
                <View style={styles.pathCopy}>
                  <ThemedText style={styles.pathTitle}>{title}</ThemedText>
                  <ThemedText style={styles.pathDetail}>{detail}</ThemedText>
                </View>
                <ThemedText accessible={false} style={styles.arrow}>
                  →
                </ThemedText>
              </NavigationLink>
            ))}
            <View style={styles.tip}>
              <ThemedText style={styles.tipTitle}>
                A habit worth keeping
              </ThemedText>
              <ThemedText style={styles.pathDetail}>
                Try using a word you’ve learned in a sentence of your own.
              </ThemedText>
            </View>
          </View>
        </View>
      </View>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  content: {
    width: '100%',
    maxWidth: 1280,
    alignSelf: 'center',
    padding: 20,
    paddingTop: 28,
    paddingBottom: 40,
    gap: 24,
  },
  wideContent: { padding: 40, paddingTop: 36, gap: 28 },
  intro: { gap: 8 },
  eyebrow: {
    color: colors.primary,
    fontSize: 12,
    lineHeight: 18,
    letterSpacing: 1.5,
    fontWeight: '700',
  },
  title: {
    color: colors.text,
    fontSize: 36,
    lineHeight: 44,
    fontWeight: '800',
    letterSpacing: -0.8,
  },
  description: { color: colors.secondary, fontSize: 16, lineHeight: 24 },
  hero: {
    padding: 24,
    borderRadius: 24,
    backgroundColor: colors.hero,
    borderWidth: 0,
    gap: 32,
  },
  heroWide: {
    flexDirection: 'row',
    padding: 36,
    alignItems: 'center',
    gap: 16,
  },
  heroCopy: { flex: 1, gap: 20 },
  heroBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    alignSelf: 'flex-start',
  },
  badgeDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.accent,
  },
  heroEyebrow: {
    color: colors.accent,
    fontSize: 12,
    lineHeight: 18,
    fontWeight: '700',
    letterSpacing: 1.1,
    flexShrink: 1,
  },
  heroDescription: {
    color: colors.heroMuted,
    fontSize: 15,
    lineHeight: 25,
    maxWidth: 420,
  },
  metricGreen: { backgroundColor: colors.accentSoft },
  metricPeach: { backgroundColor: colors.peach },
  metricLilac: { backgroundColor: colors.lilac },
  pathPte: { backgroundColor: colors.lilac },
  heroTitle: {
    color: colors.onHero,
    fontFamily: Platform.select({
      web: 'Georgia, serif',
      ios: 'Georgia',
      default: 'serif',
    }),
    fontSize: 42,
    lineHeight: 48,
    fontWeight: '400',
    maxWidth: 480,
    letterSpacing: -1.4,
  },
  primaryAction: {
    backgroundColor: colors.accent,
    borderRadius: 100,
    paddingHorizontal: 20,
    paddingVertical: 14,
    minHeight: 52,
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 24,
    marginTop: 6,
  },
  primaryText: {
    color: colors.hero,
    fontSize: 16,
    lineHeight: 24,
    fontWeight: '600',
  },
  heroAside: {
    width: 260,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  heroIcon: { width: 280, height: 224 },
  asideTitle: {
    color: colors.heroMuted,
    fontWeight: '700',
    textAlign: 'center',
  },
  asideDetail: {
    color: colors.secondary,
    fontSize: 14,
    lineHeight: 22,
    textAlign: 'center',
  },
  sectionHeading: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  sectionTitle: {
    color: colors.text,
    fontSize: 20,
    lineHeight: 28,
    fontWeight: '700',
  },
  sectionDetail: { color: colors.secondary, fontSize: 14, lineHeight: 22 },
  metrics: { flexDirection: 'row', flexWrap: 'wrap', gap: 16 },
  metric: {
    flex: 1,
    minWidth: 150,
    backgroundColor: colors.surface,
    borderRadius: 20,
    borderWidth: 0,
    padding: 24,
    gap: 6,
  },
  metricLabel: { color: colors.secondary, fontSize: 14, lineHeight: 22 },
  metricValue: {
    color: colors.text,
    fontSize: 44,
    lineHeight: 52,
    fontWeight: '700',
    letterSpacing: -1,
  },
  metricDetail: { color: colors.secondary, fontSize: 13, lineHeight: 20 },
  learningGrid: { gap: 24 },
  learningGridWide: { flexDirection: 'row', alignItems: 'flex-start' },
  chartPanel: {
    flex: 1,
    minWidth: 0,
    alignSelf: 'stretch',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 20,
    padding: 24,
  },
  paths: { flex: 1, gap: 16, minWidth: 0 },
  path: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 16,
    padding: 18,
    minHeight: 104,
  },
  pathIcon: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primarySoft,
  },
  icon: { width: 24, height: 24 },
  pathCopy: { flex: 1, gap: 4 },
  pathTitle: {
    color: colors.text,
    fontSize: 16,
    lineHeight: 24,
    fontWeight: '600',
  },
  pathDetail: { color: colors.secondary, fontSize: 14, lineHeight: 22 },
  arrow: { color: colors.primary, fontSize: 20 },
  tip: {
    padding: 20,
    borderRadius: 16,
    backgroundColor: colors.accentSoft,
    gap: 6,
  },
  tipTitle: {
    color: colors.success,
    fontSize: 14,
    lineHeight: 22,
    fontWeight: '700',
  },
  progressPlaceholder: { minHeight: 300, gap: 16 },
  loading: {
    padding: 24,
    minHeight: 140,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  status: { color: colors.secondary, textAlign: 'center' },
  errorState: {
    gap: 16,
    padding: 24,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  retry: {
    minHeight: 48,
    padding: 12,
    borderRadius: 12,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  retryText: { color: colors.primary, fontSize: 15, fontWeight: '600' },
});
