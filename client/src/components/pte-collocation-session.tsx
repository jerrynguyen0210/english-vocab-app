import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ComponentRef,
} from 'react';
import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import { Pressable, StyleSheet, View, type ScrollView } from 'react-native';
import { AppScreen } from '@/components/app-screen';
import { NavigationLink } from '@/components/navigation-link';
import { PronunciationButton } from '@/components/pronunciation-button';
import { ThemedText } from '@/components/themed-text';
import {
  WordwellColors as colors,
  LearningStyles,
} from '@/constants/wordwell-theme';
import {
  answerPteCollocation,
  loadPteCollocations,
  loadLearnedPteCollocations,
  type CollocationRecallMethod,
  type CommonAnswer,
  type CommonWordQuestion,
} from '@/services/common-words';

export default function PteCollocationSessionScreen({
  practice = false,
}: {
  practice?: boolean;
}) {
  const { count, method } = useLocalSearchParams<{
    count?: string;
    method?: string;
  }>();
  const recallMethod: CollocationRecallMethod =
    method === 'sm2' ? 'sm2' : 'yesterday';
  const requested =
    count === undefined
      ? 10
      : typeof count === 'string' && /^[1-9]\d*$/.test(count)
        ? Number(count)
        : 0;
  const [revision, setRevision] = useState(0);
  return (
    <PteLearnSession
      key={`${practice ? 'practice' : 'learn'}-${recallMethod}-${requested}-${revision}`}
      requested={requested}
      practice={practice}
      recallMethod={recallMethod}
      onRestart={() => setRevision((value) => value + 1)}
    />
  );
}

function PteLearnSession({
  requested,
  practice,
  recallMethod,
  onRestart,
}: {
  requested: number;
  practice: boolean;
  recallMethod: CollocationRecallMethod;
  onRestart: () => void;
}) {
  const [questions, setQuestions] = useState<readonly CommonWordQuestion[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [answerError, setAnswerError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<CommonAnswer | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const session = useRef(0);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const total = questions.length;
  const [index, setIndex] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const [score, setScore] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const [autoSpeak, setAutoSpeak] = useState(false);
  const answered = useRef(false);
  const complete = total > 0 && index >= total;
  const item = questions[index];

  useEffect(() => {
    const controller = new AbortController();
    session.current += 1;
    const request = practice
      ? loadLearnedPteCollocations(requested, controller.signal, recallMethod)
      : loadPteCollocations(requested, controller.signal);
    request
      .then((items) => {
        if (controller.signal.aborted) return;
        setQuestions(items);
        if (!items.length)
          setLoadError(
            practice
              ? recallMethod === 'sm2'
                ? 'No collocations are due for SM-2 recall.'
                : 'No collocations learned in the past 24 hours.'
              : 'No collocations are available for this session.',
          );
      })
      .catch(() => {
        if (!controller.signal.aborted)
          setLoadError('Could not prepare collocations. Please try again.');
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => {
      controller.abort();
      session.current += 1;
    };
  }, [requested, practice, recallMethod]);

  const advance = useCallback(() => {
    answered.current = false;
    setSelected(null);
    setFeedback(null);
    setAnswerError(null);
    setIndex((current) => (current === index ? current + 1 : current));
    scroll.current?.scrollTo({ y: 0, animated: false });
  }, [index]);

  // Match the word-learning flow: show success briefly, then continue only
  // while this route is focused. Failed and incorrect answers stay for review.
  useFocusEffect(
    useCallback(() => {
      if (feedback?.result !== 'correct') return;
      const timer = setTimeout(advance, 800);
      return () => clearTimeout(timer);
    }, [feedback, advance]),
  );

  async function submitAnswer(choiceIndex: number) {
    if (answered.current || !item || feedback) return;
    answered.current = true;
    const currentSession = session.current;
    setSelected(choiceIndex);
    setSubmitting(true);
    setAnswerError(null);
    try {
      const result = await answerPteCollocation(item.id, choiceIndex);
      if (currentSession !== session.current) return;
      setFeedback(result);
      if (result.result === 'correct') setScore((value) => value + 1);
    } catch {
      if (currentSession === session.current)
        setAnswerError('Could not check your answer. Please retry.');
    } finally {
      if (currentSession === session.current) {
        answered.current = false;
        setSubmitting(false);
      }
    }
  }

  useFocusEffect(
    useCallback(() => {
      if (complete || loading || !total) return;
      const started = Date.now();
      let lastSeconds = 0;
      const timer = setInterval(() => {
        const seconds = Math.floor((Date.now() - started) / 1000);
        const difference = seconds - lastSeconds;
        lastSeconds = seconds;
        setElapsed((value) => value + difference);
      }, 1000);
      return () => clearInterval(timer);
    }, [complete, loading, total]),
  );

  const time = `${String(Math.floor(elapsed / 60)).padStart(2, '0')}:${String(elapsed % 60).padStart(2, '0')}`;
  const progress = complete ? total : index + 1;

  if (loading || loadError) {
    return (
      <AppScreen selected="PTE" scrollRef={scroll}>
        <View style={styles.content}>
          <ThemedText accessibilityLiveRegion="polite" style={styles.detail}>
            {loading ? 'Preparing your collocation questions…' : loadError}
          </ThemedText>
          {!loading && (
            <Pressable
              accessibilityRole="button"
              onPress={onRestart}
              style={styles.next}
            >
              <ThemedText style={styles.white}>Try again</ThemedText>
            </Pressable>
          )}
          <NavigationLink href="/pte" label="Back to PTE" style={styles.back}>
            <ThemedText style={styles.brand}>← Back to PTE</ThemedText>
          </NavigationLink>
        </View>
      </AppScreen>
    );
  }

  return (
    <AppScreen selected="PTE" scrollRef={scroll}>
      <View style={styles.content}>
        <ThemedText accessibilityRole="header" style={styles.pageTitle}>
          {practice ? 'Practise collocations' : 'Learn collocations'}
        </ThemedText>
        <ThemedText style={styles.detail}>
          Read the example, listen to the word, then choose the best answer.
        </ThemedText>
        <View style={styles.header}>
          <ThemedText style={styles.brand}>PTE ENGLISH</ThemedText>
          <View style={styles.sessionInfo}>
            <ThemedText accessibilityLiveRegion="polite" style={styles.detail}>
              {complete ? 'Complete' : `Collocation ${index + 1} of ${total}`}
            </ThemedText>
            <ThemedText
              accessibilityLabel={`Elapsed time ${time}`}
              style={styles.detail}
            >
              ◷ {time}
            </ThemedText>
          </View>
        </View>
        <View
          accessible
          accessibilityRole="progressbar"
          accessibilityLabel={
            practice ? 'Practice progress' : 'Learning progress'
          }
          accessibilityValue={{ min: 0, max: total, now: progress }}
          style={styles.track}
        >
          <View
            style={[styles.fill, { width: `${(progress / total) * 100}%` }]}
          />
        </View>
        {requested > total && (
          <ThemedText style={styles.detail}>
            This session includes {total} available collocations.
          </ThemedText>
        )}
        {complete ? (
          <View style={styles.card}>
            <ThemedText accessibilityRole="header" style={styles.word}>
              Session complete
            </ThemedText>
            <ThemedText accessibilityLiveRegion="polite" style={styles.detail}>
              {score} of {total} correct · {time}
            </ThemedText>
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                onRestart();
              }}
              style={styles.next}
            >
              <ThemedText style={styles.white}>
                {practice ? 'Practice again' : 'Learn again'}
              </ThemedText>
            </Pressable>
          </View>
        ) : (
          <>
            <View style={styles.card}>
              <View style={styles.wordRow}>
                <ThemedText accessibilityRole="header" style={styles.word}>
                  {item.word}
                </ThemedText>
                <ThemedText style={styles.ipa}>{item.ipa}</ThemedText>
                <PronunciationButton
                  word={item.word}
                  active
                  autoSpeak={autoSpeak}
                />
                <Pressable
                  accessibilityRole="checkbox"
                  accessibilityLabel="Auto Speaking"
                  accessibilityState={{ checked: autoSpeak }}
                  onPress={() => setAutoSpeak((value) => !value)}
                  style={styles.autoSpeaking}
                >
                  <View style={[styles.checkbox, autoSpeak && styles.checked]}>
                    {autoSpeak && (
                      <ThemedText style={styles.white}>✓</ThemedText>
                    )}
                  </View>
                  <ThemedText style={styles.optionText}>
                    Auto Speaking
                  </ThemedText>
                </Pressable>
              </View>
              <ThemedText style={styles.partOfSpeech}>
                {item.partOfSpeech}
              </ThemedText>
              <ThemedText style={styles.example}>“{item.example}”</ThemedText>
            </View>
            <ThemedText style={styles.hint}>{item.question}</ThemedText>
            <View style={styles.answers}>
              {item.choices.map((choice, choiceIndex) => {
                const letter = String.fromCharCode(65 + choiceIndex);
                const correct =
                  feedback !== null && choiceIndex === feedback.correctIndex;
                const incorrect =
                  feedback !== null && selected === choiceIndex && !correct;
                return (
                  <Pressable
                    key={`${index}-${letter}`}
                    accessibilityRole="button"
                    accessibilityLabel={`${letter}. ${choice}`}
                    accessibilityState={{
                      disabled: selected !== null,
                      selected: selected === choiceIndex,
                    }}
                    disabled={selected !== null}
                    onPress={() => {
                      void submitAnswer(choiceIndex);
                    }}
                    style={({ pressed }) => [
                      styles.option,
                      correct && styles.correct,
                      incorrect && styles.incorrect,
                      pressed && styles.pressed,
                    ]}
                  >
                    <View style={styles.letterBox}>
                      <ThemedText style={styles.letter}>{letter}</ThemedText>
                    </View>
                    <ThemedText style={styles.optionText}>{choice}</ThemedText>
                  </Pressable>
                );
              })}
            </View>
            {submitting && (
              <ThemedText accessibilityLiveRegion="polite" style={styles.hint}>
                Checking your answer…
              </ThemedText>
            )}
            {answerError && (
              <>
                <ThemedText
                  accessibilityLiveRegion="polite"
                  style={styles.hint}
                >
                  {answerError}
                </ThemedText>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    if (selected !== null) void submitAnswer(selected);
                  }}
                  style={styles.next}
                >
                  <ThemedText style={styles.white}>Retry answer</ThemedText>
                </Pressable>
              </>
            )}
            {selected === null ? (
              <ThemedText style={styles.hint}>
                Choose one answer to check your understanding
              </ThemedText>
            ) : feedback ? (
              <>
                <ThemedText
                  accessibilityLiveRegion="polite"
                  style={styles.hint}
                >
                  {feedback.result === 'correct'
                    ? 'Correct!'
                    : `Correct answer: ${item.choices[feedback.correctIndex]}.`}
                </ThemedText>
                <ThemedText style={styles.detail}>
                  {feedback.explanation}
                </ThemedText>
                {feedback.result === 'correct' ? (
                  <ThemedText style={styles.autoAdvance}>
                    {index + 1 === total
                      ? 'Completing your session…'
                      : 'Moving to the next collocation…'}
                  </ThemedText>
                ) : (
                  <Pressable
                    accessibilityRole="button"
                    onPress={advance}
                    style={styles.next}
                  >
                    <ThemedText style={styles.white}>
                      {index + 1 === total ? 'Finish' : 'Next'}
                    </ThemedText>
                  </Pressable>
                )}
              </>
            ) : null}
          </>
        )}
        <NavigationLink href="/pte" label="Back to PTE" style={styles.back}>
          <ThemedText style={styles.brand}>← Back to PTE</ThemedText>
        </NavigationLink>
      </View>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  pageTitle: { ...LearningStyles.title },
  autoAdvance: {
    ...LearningStyles.label,
    color: colors.success,
    textAlign: 'center',
    paddingVertical: 12,
  },
  content: {
    padding: 22,
    gap: 16,
    ...LearningStyles.page,
  },
  header: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  brand: { color: colors.primary, fontSize: 14, fontWeight: '800' },
  sessionInfo: { flexDirection: 'row', gap: 14, alignItems: 'center' },
  detail: {
    ...LearningStyles.body,
  },
  track: {
    height: 6,
    borderRadius: 6,
    backgroundColor: colors.border,
    overflow: 'hidden',
    marginBottom: 4,
  },
  fill: { height: '100%', borderRadius: 6, backgroundColor: colors.primary },
  card: {
    gap: 12,
    ...LearningStyles.panel,
  },
  wordRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 12,
  },
  word: {
    color: colors.text,
    fontSize: 32,
    lineHeight: 40,
    fontWeight: '800',
    flexShrink: 1,
  },
  ipa: { color: colors.secondary, fontSize: 20, lineHeight: 28, flexShrink: 1 },
  autoSpeaking: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 44,
  },
  checkbox: {
    width: 24,
    height: 24,
    borderWidth: 2,
    borderColor: colors.secondary,
    borderRadius: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checked: { backgroundColor: colors.primary, borderColor: colors.primary },
  partOfSpeech: { color: colors.primary, fontSize: 15, fontWeight: '700' },
  example: {
    color: colors.secondary,
    fontSize: 17,
    lineHeight: 26,
    marginTop: 10,
  },
  answers: { gap: 10 },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 15,
    minHeight: 62,
    padding: 12,
    borderRadius: 15,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  letterBox: {
    width: 36,
    height: 36,
    borderRadius: 11,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  letter: { color: colors.primary, fontSize: 16, fontWeight: '800' },
  optionText: {
    flexShrink: 1,
    ...LearningStyles.body,
    color: colors.text,
  },
  correct: {
    backgroundColor: colors.successBackground,
    borderColor: colors.success,
  },
  incorrect: {
    backgroundColor: colors.errorBackground,
    borderColor: colors.error,
  },
  pressed: { opacity: 0.7 },
  hint: {
    textAlign: 'center',
    marginTop: 8,
    ...LearningStyles.body,
  },
  next: {
    backgroundColor: colors.primary,
    padding: 14,
    justifyContent: 'center',
    alignItems: 'center',
    ...LearningStyles.button,
  },
  white: {
    color: colors.surface,
    ...LearningStyles.buttonText,
  },
  back: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' },
});
