import { ReviewEmptyState } from '@/components/review-empty-state';
import { useFocusEffect } from 'expo-router';
import { Image } from 'expo-image';
import { authenticatedFetch } from '@/services/auth';
import { connectionMessage } from '@/services/connectivity';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, Switch, TextInput, View } from 'react-native';
import { AppScreen } from '@/components/app-screen';
import { NavigationLink } from '@/components/navigation-link';
import { ThemedText } from '@/components/themed-text';
import {
  WordwellColors as colors,
  LearningStyles,
} from '@/constants/wordwell-theme';
import {
  reviewQuery,
  reviewEmptyKind,
  type ReviewSummary,
  type ReviewPeriod,
  type ReviewSource,
} from '@/services/review';

const sources = [
  {
    key: 'time',
    title: 'By time',
    detail: 'Words added in a selected period',
    icon: require('@/assets/images/wordwell/prep-time.svg'),
  },
  {
    key: 'recall',
    title: 'SM-2 recall',
    detail: 'Words ready to review again, scheduled to help you remember',
    icon: require('@/assets/images/wordwell/prep-recall.svg'),
  },
  {
    key: 'topic',
    title: 'By topic',
    detail: 'Topic search is not available yet',
    icon: require('@/assets/images/wordwell/prep-topic.svg'),
  },
] as const;
export default function ReviewPreparationScreen() {
  const [source, setSource] = useState<ReviewSource>('time');
  const [period, setPeriod] = useState<ReviewPeriod>('Weekly');
  const [topic, setTopic] = useState('');
  const [searchedTopic, setSearchedTopic] = useState('');
  const [includeOverdue, setIncludeOverdue] = useState(true);
  const query = reviewQuery({
    source,
    period,
    includeOverdue: String(includeOverdue),
    topic: searchedTopic,
  });
  const awaitingTopic = source === 'topic' && !searchedTopic;
  const [ready, setReady] = useState<{
    query: string;
    count: number;
    matching: number;
    summary: ReviewSummary | null;
  } | null>(null);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  const count = ready?.query === query ? ready.count : null;
  useFocusEffect(
    useCallback(() => {
      // Changing retry explicitly reloads the current selection.
      void retry;
      let active = true;
      setReady(null);
      setError('');
      const timer = setTimeout(() => {
        void authenticatedFetch(
          awaitingTopic ? '/reviews/summary' : `/reviews/preparation?${query}`,
        )
          .then(async (response) => {
            if (!response.ok) {
              if (source === 'topic' && response.status === 409) {
                if (active)
                  setError(
                    'Your word bank is being prepared for topic search. Please try again shortly.',
                  );
                return;
              }
              throw new Error();
            }
            const result = await response.json();
            if (active)
              setReady({
                query,
                count: awaitingTopic ? 0 : result.count,
                matching: awaitingTopic ? 0 : result.matching_count,
                summary: result,
              });
          })
          .catch((failure) => {
            if (active)
              setError(
                connectionMessage(
                  failure,
                  source === 'topic'
                    ? 'Could not load topic matches. Please try again.'
                    : 'Could not load ready words. Please try again.',
                ),
              );
          });
      }, 250);
      return () => {
        active = false;
        clearTimeout(timer);
      };
    }, [query, retry, source, awaitingTopic]),
  );
  const startLabel = `Start review · ${count} words`;
  const searchTopic = () => {
    if (!topic.trim()) return;
    setSearchedTopic(topic.trim());
    setRetry((value) => value + 1);
  };
  return (
    <AppScreen selected="Review">
      <View style={styles.content}>
        <View>
          <ThemedText style={LearningStyles.eyebrow}>
            MAKE IT SECOND NATURE
          </ThemedText>
          <ThemedText accessibilityRole="header" style={styles.title}>
            Prepare your review
          </ThemedText>
          <ThemedText style={styles.detail}>
            Choose words from your saved vocabulary. Then practise completing
            sentences.
          </ThemedText>
        </View>
        <View
          accessibilityRole="radiogroup"
          accessibilityLabel="Words to review"
          style={styles.sources}
        >
          <ThemedText style={styles.label}>1 · CHOOSE YOUR WORDS</ThemedText>
          {sources.map(({ key, title, detail, icon }) => (
            <Pressable
              key={key}
              accessibilityRole="radio"
              accessibilityState={{
                checked: source === key,
                disabled: key === 'topic',
              }}
              disabled={key === 'topic'}
              onPress={() => {
                if (key !== 'topic') setSource(key);
              }}
              style={[
                styles.source,
                source === key && styles.selected,
                key === 'topic' && styles.disabled,
              ]}
            >
              <View
                style={[styles.icon, source === key && styles.selectedIcon]}
              >
                <Image
                  source={icon}
                  style={styles.sourceIcon}
                  accessible={false}
                />
              </View>
              <View style={styles.sourceText}>
                <ThemedText style={styles.sourceTitle}>{title}</ThemedText>
                <ThemedText style={styles.detail}>{detail}</ThemedText>
              </View>
              <View
                style={[styles.radio, source === key && styles.radioSelected]}
              >
                {source === key && <View style={styles.dot} />}
              </View>
            </Pressable>
          ))}
        </View>
        <View style={[styles.panel, source === 'topic' && styles.topicPanel]}>
          {source === 'time' ? (
            <>
              <ThemedText style={styles.label}>
                2 · CHOOSE A TIME PERIOD
              </ThemedText>
              <View
                accessibilityRole="radiogroup"
                accessibilityLabel="Review time period"
                style={styles.periods}
              >
                {(['Yesterday', 'Weekly', 'Monthly'] as const).map((value) => (
                  <Pressable
                    key={value}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: period === value }}
                    onPress={() => setPeriod(value)}
                    style={[styles.period, period === value && styles.active]}
                  >
                    <ThemedText
                      style={[
                        styles.periodText,
                        period === value && styles.white,
                      ]}
                    >
                      {value}
                    </ThemedText>
                  </Pressable>
                ))}
              </View>
              <ThemedText style={styles.summary}>
                {count === null ? '…' : ready?.matching} words saved{' '}
                {period === 'Yesterday'
                  ? 'yesterday'
                  : `in the last ${period === 'Weekly' ? 7 : 30} days`}
              </ThemedText>
              <ThemedText style={styles.detail}>
                Yesterday · previous day | Monthly · last 30 days
              </ThemedText>
            </>
          ) : source === 'recall' ? (
            <>
              <ThemedText style={styles.label}>
                SPACED REPETITION · SM-2
              </ThemedText>
              <ThemedText style={styles.summary}>
                Practise words due today or overdue.
              </ThemedText>
              <ThemedText style={styles.detail}>
                Review timing adapts to your recall.
              </ThemedText>
              <View style={styles.row}>
                <ThemedText style={styles.summary}>
                  Include overdue words
                </ThemedText>
                <Switch
                  accessibilityLabel="Include overdue words"
                  value={includeOverdue}
                  onValueChange={setIncludeOverdue}
                  trackColor={{ true: colors.primary }}
                />
              </View>
              <ThemedText style={styles.badge}>
                {count === null ? '…' : ready?.matching} words due today
              </ThemedText>
            </>
          ) : (
            <>
              <ThemedText style={styles.label}>TYPE A TOPIC</ThemedText>
              <View style={styles.topicField}>
                <Image
                  source={require('@/assets/images/wordwell/prep-topic.svg')}
                  style={styles.sourceIcon}
                  accessible={false}
                />
                <TextInput
                  accessibilityLabel="Topic search"
                  accessibilityHint="Enter a topic, then select Search to find related saved words."
                  value={topic}
                  onChangeText={(value) => {
                    setTopic(value);
                    setSearchedTopic('');
                  }}
                  maxLength={200}
                  returnKeyType="search"
                  onSubmitEditing={searchTopic}
                  placeholder="e.g. Workplace communication"
                  placeholderTextColor={colors.placeholder}
                  style={styles.topicInput}
                />
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Search topic"
                  accessibilityState={{ disabled: !topic.trim() }}
                  disabled={!topic.trim()}
                  onPress={searchTopic}
                  style={styles.topicSearch}
                >
                  <ThemedText style={styles.next}>Search</ThemedText>
                </Pressable>
              </View>
              <ThemedText
                accessibilityLiveRegion="polite"
                style={awaitingTopic ? styles.topicBadge : styles.badge}
              >
                {count === null
                  ? error
                    ? 'Count unavailable'
                    : awaitingTopic
                      ? 'Loading word bank…'
                      : 'Finding related words…'
                  : awaitingTopic
                    ? `${ready?.summary?.saved_count} words in your word bank`
                    : `${ready?.matching} matching words`}
              </ThemedText>
              <ThemedText style={styles.detail}>
                {awaitingTopic
                  ? 'Search your saved words by meaning.'
                  : 'Matches saved word meanings · up to 10 per review.'}
              </ThemedText>
            </>
          )}
        </View>
        <View style={styles.row}>
          <ThemedText accessibilityLiveRegion="polite" style={styles.summary}>
            {awaitingTopic
              ? 'Enter a topic and select Search'
              : count === null
                ? error
                  ? 'Count unavailable'
                  : 'Loading ready words…'
                : `${count} words ready`}
          </ThemedText>
          <ThemedText style={styles.next}>
            Choose or type your answers next
          </ThemedText>
        </View>
        {!!error && (
          <View accessibilityLiveRegion="polite">
            <ThemedText style={styles.detail}>{error}</ThemedText>
            <Pressable
              accessibilityRole="button"
              onPress={() => setRetry((value) => value + 1)}
              style={styles.period}
            >
              <ThemedText style={styles.periodText}>Try again</ThemedText>
            </Pressable>
          </View>
        )}
        {!awaitingTopic && count === 0 && !error && ready?.summary && (
          <ReviewEmptyState
            kind={
              source === 'topic' && ready.summary.saved_count > 0
                ? 'no_matches'
                : reviewEmptyKind(ready.summary, ready.matching)
            }
          />
        )}
        {count !== null && ready && ready.matching > count && (
          <ThemedText style={styles.detail}>
            {ready.matching} matching words · each session includes up to{' '}
            {source === 'topic' ? 10 : 50}
            words.
          </ThemedText>
        )}
        {!awaitingTopic && count !== null && count > 0 && !error ? (
          <NavigationLink
            href={{
              pathname: '/review',
              params: {
                source,
                period,
                includeOverdue: String(includeOverdue),
                ...(source === 'topic' ? { topic: searchedTopic } : {}),
              },
            }}
            label={startLabel}
            style={styles.button}
          >
            <ThemedText style={styles.white}>{startLabel}</ThemedText>
          </NavigationLink>
        ) : count === 0 && !awaitingTopic && !error ? null : (
          <Pressable
            disabled
            accessibilityRole="button"
            accessibilityState={{ disabled: true }}
            style={[styles.button, styles.disabled]}
          >
            <ThemedText style={styles.white}>
              {awaitingTopic
                ? 'Search a topic to begin'
                : error
                  ? 'Count unavailable'
                  : count === null
                    ? 'Loading…'
                    : 'No words to review'}
            </ThemedText>
          </Pressable>
        )}
      </View>
    </AppScreen>
  );
}
const styles = StyleSheet.create({
  content: {
    padding: 22,
    gap: 16,
    ...LearningStyles.page,
  },
  title: {
    ...LearningStyles.title,
  },
  detail: {
    ...LearningStyles.body,
  },
  label: {
    ...LearningStyles.eyebrow,
  },
  sources: { gap: 8 },
  source: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 20,
    backgroundColor: colors.surface,
    padding: 18,
    minHeight: 73,
  },
  selected: {
    borderColor: colors.primary,
    backgroundColor: colors.primarySoft,
  },
  icon: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: colors.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  selectedIcon: { backgroundColor: colors.primarySoft },
  sourceIcon: { width: 26, height: 26 },
  topicPanel: { gap: 8 },
  topicSearch: {
    minHeight: 44,
    paddingHorizontal: 8,
    justifyContent: 'center',
  },
  topicField: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 47,
    paddingHorizontal: 10,
    borderWidth: 1.5,
    borderColor: colors.primary,
    borderRadius: 10,
  },
  topicInput: {
    flex: 1,
    minWidth: 0,
    paddingVertical: 12,
    color: colors.text,
    fontSize: 16,
  },
  topicBadge: {
    color: colors.secondary,
    backgroundColor: colors.background,
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 11,
    fontSize: 12,
    lineHeight: 14,
    fontWeight: '700',
  },
  sourceText: { flex: 1, gap: 3 },
  sourceTitle: {
    ...LearningStyles.heading,
  },
  radio: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioSelected: { borderColor: colors.primary },
  dot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: colors.primary,
  },
  panel: {
    marginTop: 6,
    gap: 14,
    minHeight: 158,
    ...LearningStyles.panel,
  },
  periods: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  period: {
    flexGrow: 1,
    padding: 10,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 9,
    alignItems: 'center',
    minHeight: 44,
  },
  active: { backgroundColor: colors.primary, borderColor: colors.primary },
  periodText: {
    color: colors.secondary,
    ...LearningStyles.label,
  },
  summary: {
    color: colors.text,
    flexShrink: 1,
    ...LearningStyles.label,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  badge: {
    color: colors.success,
    backgroundColor: colors.successBackground,
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 10,
    fontWeight: '700',
    ...LearningStyles.caption,
  },
  next: {
    color: colors.primary,
    ...LearningStyles.label,
    flexShrink: 1,
    textAlign: 'right',
  },
  button: {
    backgroundColor: colors.primary,
    padding: 14,
    alignItems: 'center',
    justifyContent: 'center',
    ...LearningStyles.button,
  },
  white: {
    color: colors.surface,
    ...LearningStyles.buttonText,
  },
  disabled: { opacity: 0.5 },
});
