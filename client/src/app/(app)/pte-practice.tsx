import { useRef, useState } from 'react';
import { useLocalSearchParams } from 'expo-router';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { AppScreen } from '@/components/app-screen';
import { NavigationLink } from '@/components/navigation-link';
import { ThemedText } from '@/components/themed-text';
import { WordwellColors as colors } from '@/constants/wordwell-theme';
import { ptePractice } from '@/data/pte-practice';

export default function PtePracticeScreen() {
  const { count } = useLocalSearchParams<{ count?: string }>();
  const requested = count && /^[1-9]\d*$/.test(count) ? Number(count) : 10;
  const total = Math.min(requested, ptePractice.length);
  const [index, setIndex] = useState(0);
  const [answer, setAnswer] = useState('');
  const [result, setResult] = useState<boolean | null>(null);
  const [score, setScore] = useState(0);
  const [focused, setFocused] = useState(false);
  const checked = useRef(false);
  const complete = index >= total;
  const item = ptePractice[Math.min(index, total - 1)];
  const canCheck = !!answer.trim() && result === null;

  const checkAnswer = () => {
    if (!answer.trim() || checked.current) return;
    checked.current = true;
    const correct = item.answers.some(
      (expected) => expected === answer.trim().toLowerCase(),
    );
    setResult(correct);
    if (correct) setScore((value) => value + 1);
  };

  return (
    <AppScreen selected="Home">
      <View style={styles.content}>
        <ThemedText accessibilityRole="header" style={styles.title}>
          {complete ? 'Practice complete' : 'Complete the sentence'}
        </ThemedText>
        {complete ? (
          <>
            <View style={styles.card}>
              <ThemedText
                accessibilityLiveRegion="polite"
                style={styles.sentence}
              >
                {score} of {total} correct
              </ThemedText>
            </View>
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                checked.current = false;
                setAnswer('');
                setResult(null);
                setScore(0);
                setIndex(0);
              }}
              style={styles.button}
            >
              <ThemedText style={styles.buttonText}>Practice again</ThemedText>
            </Pressable>
          </>
        ) : (
          <>
            <View style={styles.card}>
              <ThemedText style={styles.eyebrow}>FILL IN THE BLANK</ThemedText>
              <ThemedText style={styles.sentence}>{item.sentence}</ThemedText>
            </View>
            <View style={styles.suggestions}>
              {item.suggestions.map((suggestion) => {
                const selected = answer.trim().toLowerCase() === suggestion;
                return (
                  <Pressable
                    key={suggestion}
                    accessibilityRole="button"
                    accessibilityLabel={`Use ${suggestion}`}
                    accessibilityState={{ selected, disabled: result !== null }}
                    disabled={result !== null}
                    onPress={() => setAnswer(suggestion)}
                    style={({ pressed }) => [
                      styles.suggestion,
                      selected && styles.selectedSuggestion,
                      pressed && styles.dimmed,
                    ]}
                  >
                    <ThemedText style={styles.suggestionText}>
                      {suggestion}
                    </ThemedText>
                  </Pressable>
                );
              })}
            </View>
            <ThemedText
              nativeID="practice-answer-label"
              style={styles.answerLabel}
            >
              Your answer
            </ThemedText>
            <View style={[styles.inputFrame, focused && styles.focused]}>
              <TextInput
                key={index}
                accessibilityLabel="Your answer"
                accessibilityLabelledBy="practice-answer-label"
                value={answer}
                onChangeText={setAnswer}
                onFocus={() => setFocused(true)}
                onBlur={() => setFocused(false)}
                autoFocus
                autoCorrect={false}
                spellCheck={false}
                autoCapitalize="none"
                editable={result === null}
                placeholder="Type the word here"
                placeholderTextColor={colors.placeholder}
                returnKeyType="done"
                submitBehavior="submit"
                onSubmitEditing={checkAnswer}
                style={styles.input}
              />
            </View>
            {result === null ? (
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ disabled: !canCheck }}
                disabled={!canCheck}
                onPress={checkAnswer}
                style={({ pressed }) => [
                  styles.button,
                  (!canCheck || pressed) && styles.dimmed,
                ]}
              >
                <ThemedText style={styles.buttonText}>Check answer</ThemedText>
              </Pressable>
            ) : (
              <>
                <ThemedText
                  accessibilityLiveRegion="polite"
                  style={[
                    styles.feedback,
                    result ? styles.correct : styles.incorrect,
                  ]}
                >
                  {result ? 'Correct!' : `Correct answer: ${item.answers[0]}.`}
                </ThemedText>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    checked.current = false;
                    setAnswer('');
                    setResult(null);
                    setIndex((value) => value + 1);
                  }}
                  style={styles.button}
                >
                  <ThemedText style={styles.buttonText}>
                    {index + 1 === total ? 'Finish' : 'Next'}
                  </ThemedText>
                </Pressable>
              </>
            )}
            <ThemedText style={styles.hint}>
              Spelling matters · Enter to submit
            </ThemedText>
            <ThemedText style={styles.progress}>
              Question {index + 1} of {total}
            </ThemedText>
            {requested > total && (
              <ThemedText style={styles.progress}>
                This session includes all {total} available starter items.
              </ThemedText>
            )}
          </>
        )}
        <NavigationLink href="/pte" label="Back to PTE" style={styles.back}>
          <ThemedText style={styles.backText}>← Back to PTE</ThemedText>
        </NavigationLink>
      </View>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  content: {
    width: '100%',
    maxWidth: 900,
    alignSelf: 'center',
    padding: 22,
    paddingBottom: 36,
    gap: 20,
  },
  title: {
    color: colors.text,
    fontSize: 26,
    lineHeight: 34,
    fontWeight: '800',
    marginBottom: 4,
  },
  card: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 20,
    padding: 24,
    gap: 24,
  },
  eyebrow: {
    color: colors.placeholder,
    fontSize: 13,
    lineHeight: 20,
    letterSpacing: 1.2,
    fontWeight: '800',
  },
  sentence: {
    color: colors.text,
    fontSize: 24,
    lineHeight: 34,
    fontWeight: '700',
  },
  answerLabel: {
    color: colors.text,
    fontSize: 23,
    lineHeight: 30,
    fontWeight: '700',
    marginTop: 4,
  },
  suggestions: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  suggestion: {
    flexGrow: 1,
    flexBasis: '45%',
    minHeight: 48,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  selectedSuggestion: {
    borderColor: colors.primary,
    backgroundColor: colors.primarySoft,
  },
  suggestionText: {
    color: colors.text,
    fontSize: 16,
    lineHeight: 24,
    fontWeight: '600',
  },
  inputFrame: {
    borderWidth: 2,
    borderColor: 'transparent',
    padding: 3,
    borderRadius: 17,
  },
  focused: { borderColor: colors.primary },
  input: {
    minHeight: 64,
    padding: 16,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    backgroundColor: colors.surface,
    color: colors.text,
    fontSize: 20,
  },
  button: {
    minHeight: 58,
    padding: 16,
    borderRadius: 15,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonText: { color: colors.surface, fontSize: 17, fontWeight: '700' },
  dimmed: { opacity: 0.6 },
  hint: {
    color: colors.secondary,
    fontSize: 16,
    lineHeight: 24,
    fontWeight: '600',
    marginTop: 4,
  },
  progress: { color: colors.secondary, fontSize: 13, lineHeight: 20 },
  feedback: { fontSize: 16, lineHeight: 24, fontWeight: '600' },
  correct: { color: colors.success },
  incorrect: { color: colors.error },
  back: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' },
  backText: { color: colors.primary, fontSize: 14, fontWeight: '600' },
});
