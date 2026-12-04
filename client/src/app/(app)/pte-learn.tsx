import { useCallback, useRef, useState } from 'react';
import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppScreen } from '@/components/app-screen';
import { NavigationLink } from '@/components/navigation-link';
import { PronunciationButton } from '@/components/pronunciation-button';
import { ThemedText } from '@/components/themed-text';
import { WordwellColors as colors } from '@/constants/wordwell-theme';
import { pteCollocations } from '@/data/pte-collocations';

export default function PteLearnScreen() {
  const { count } = useLocalSearchParams<{ count?: string }>();
  const requested = count && /^[1-9]\d*$/.test(count) ? Number(count) : 10;
  const total = Math.min(requested, pteCollocations.length);
  const [index, setIndex] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const [score, setScore] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const [autoSpeak, setAutoSpeak] = useState(false);
  const answered = useRef(false);
  const complete = index >= total;
  const item = pteCollocations[Math.min(index, total - 1)];

  useFocusEffect(
    useCallback(() => {
      if (complete) return;
      const started = Date.now();
      let lastSeconds = 0;
      const timer = setInterval(() => {
        const seconds = Math.floor((Date.now() - started) / 1000);
        const difference = seconds - lastSeconds;
        lastSeconds = seconds;
        setElapsed((value) => value + difference);
      }, 1000);
      return () => clearInterval(timer);
    }, [complete]),
  );

  const time = `${String(Math.floor(elapsed / 60)).padStart(2, '0')}:${String(elapsed % 60).padStart(2, '0')}`;
  const progress = complete ? total : index + 1;

  return (
    <AppScreen selected="Home">
      <View style={styles.content}>
        <View style={styles.header}>
          <ThemedText style={styles.brand}>PTE ENGLISH</ThemedText>
          <View style={styles.sessionInfo}>
            <ThemedText style={styles.detail}>
              {complete ? 'Complete' : `Word ${index + 1} of ${total}`}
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
          accessibilityRole="progressbar"
          accessibilityLabel="Learning progress"
          accessibilityValue={{ min: 0, max: total, now: progress }}
          style={styles.track}
        >
          <View
            style={[styles.fill, { width: `${(progress / total) * 100}%` }]}
          />
        </View>
        {requested > total && (
          <ThemedText style={styles.detail}>
            This session includes all {total} available starter items.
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
                answered.current = false;
                setSelected(null);
                setScore(0);
                setElapsed(0);
                setIndex(0);
              }}
              style={styles.next}
            >
              <ThemedText style={styles.white}>Learn again</ThemedText>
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
            <View style={styles.answers}>
              {item.choices.map((choice, choiceIndex) => {
                const letter = String.fromCharCode(65 + choiceIndex);
                const correct =
                  selected !== null && choiceIndex === item.correctIndex;
                const incorrect = selected === choiceIndex && !correct;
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
                      if (answered.current) return;
                      answered.current = true;
                      setSelected(choiceIndex);
                      if (choiceIndex === item.correctIndex)
                        setScore((value) => value + 1);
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
            {selected === null ? (
              <ThemedText style={styles.hint}>
                Tap an answer to continue
              </ThemedText>
            ) : (
              <>
                <ThemedText
                  accessibilityLiveRegion="polite"
                  style={styles.hint}
                >
                  {selected === item.correctIndex
                    ? 'Correct!'
                    : `Correct answer: ${item.choices[item.correctIndex]}.`}
                </ThemedText>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    answered.current = false;
                    setSelected(null);
                    setIndex((value) => value + 1);
                  }}
                  style={styles.next}
                >
                  <ThemedText style={styles.white}>
                    {index + 1 === total ? 'Finish' : 'Next'}
                  </ThemedText>
                </Pressable>
              </>
            )}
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
  content: {
    width: '100%',
    maxWidth: 900,
    alignSelf: 'center',
    padding: 22,
    paddingBottom: 36,
    gap: 16,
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
  detail: { color: colors.secondary, fontSize: 14, fontWeight: '600' },
  track: {
    height: 6,
    borderRadius: 6,
    backgroundColor: colors.border,
    overflow: 'hidden',
    marginBottom: 4,
  },
  fill: { height: '100%', borderRadius: 6, backgroundColor: colors.primary },
  card: {
    padding: 22,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    gap: 12,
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
    color: colors.text,
    fontSize: 16,
    lineHeight: 23,
    fontWeight: '600',
    flexShrink: 1,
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
    color: colors.secondary,
    fontSize: 15,
    lineHeight: 22,
    fontWeight: '600',
    textAlign: 'center',
    marginTop: 8,
  },
  next: {
    minHeight: 54,
    backgroundColor: colors.primary,
    padding: 14,
    borderRadius: 13,
    justifyContent: 'center',
    alignItems: 'center',
  },
  white: { color: colors.surface, fontWeight: '700' },
  back: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' },
});
