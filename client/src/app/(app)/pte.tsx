import { useState } from 'react';
import { router } from 'expo-router';
import {
  Pressable,
  StyleSheet,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import { AppScreen } from '@/components/app-screen';
import { NavigationLink } from '@/components/navigation-link';
import { ThemedText } from '@/components/themed-text';
import {
  WordwellColors as colors,
  LearningStyles,
} from '@/constants/wordwell-theme';

export default function PteScreen() {
  const { width } = useWindowDimensions();
  const wide = width >= 1200;
  const [collocation, setCollocation] = useState(true);
  const [count, setCount] = useState('10');
  const [recallMethod, setRecallMethod] = useState<'yesterday' | 'sm2'>(
    'yesterday',
  );
  const validCount =
    /^[1-9]\d*$/.test(count) &&
    Number.isSafeInteger(Number(count)) &&
    Number(count) <= 50;
  const canStart = collocation && validCount;

  return (
    <AppScreen selected="PTE">
      <View style={[styles.content, wide && styles.wideContent]}>
        <NavigationLink href="/" label="Back to Home" style={styles.back}>
          <ThemedText style={styles.backText}>← Back to Home</ThemedText>
        </NavigationLink>
        <ThemedText style={styles.stepLabel}>
          YOUR ACADEMIC ENGLISH TOOLKIT
        </ThemedText>
        <ThemedText accessibilityRole="header" style={styles.title}>
          PTE English
        </ThemedText>
        <ThemedText style={styles.detail}>
          Build your academic English with collocations: words often used
          together, such as “conduct research”.
        </ThemedText>
        <View style={[styles.ptePanels, wide && styles.ptePanelsWide]}>
          <View
            style={[styles.panel, styles.learnPanel, wide && styles.panelWide]}
          >
            <ThemedText style={styles.stepLabel}>
              LEARN SOMETHING NEW
            </ThemedText>
            <ThemedText accessibilityRole="header" style={styles.methodHeading}>
              Learn collocations
            </ThemedText>
            <ThemedText style={styles.detail}>
              Choose a small set of phrases, then answer one question at a time.
            </ThemedText>
            <Pressable
              accessibilityRole="checkbox"
              accessibilityLabel="Collocation"
              accessibilityState={{ checked: collocation }}
              onPress={() => {
                setCollocation((value) => !value);
              }}
              style={styles.checkboxRow}
            >
              <View style={[styles.checkbox, collocation && styles.checked]}>
                {collocation && (
                  <ThemedText style={styles.checkmark}>✓</ThemedText>
                )}
              </View>
              <ThemedText style={styles.label}>Collocation</ThemedText>
            </Pressable>
            <ThemedText nativeID="collocation-count-label" style={styles.label}>
              Number of collocations
            </ThemedText>
            <TextInput
              aria-invalid={!validCount}
              accessibilityHint={
                !validCount
                  ? 'Enter a whole number from 1 to 50.'
                  : 'Choose from 1 to 50 collocations.'
              }
              accessibilityLabel="Number of collocations"
              accessibilityLabelledBy="collocation-count-label"
              value={count}
              onChangeText={(value) => {
                setCount(value);
              }}
              inputMode="numeric"
              keyboardType="number-pad"
              placeholder="e.g. 10"
              placeholderTextColor={colors.placeholder}
              style={styles.input}
            />
            {!validCount && (
              <ThemedText accessibilityLiveRegion="polite" style={styles.error}>
                Enter a whole number from 1 to 50.
              </ThemedText>
            )}
            {!collocation && (
              <ThemedText
                accessibilityLiveRegion="polite"
                style={styles.detail}
              >
                Select Collocation to continue.
              </ThemedText>
            )}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Learn"
              accessibilityState={{ disabled: !canStart }}
              disabled={!canStart}
              onPress={() => {
                router.push({ pathname: '/pte-learn', params: { count } });
              }}
              style={({ pressed }) => [
                styles.button,
                styles.primaryButton,
                (!canStart || pressed) && styles.dimmed,
              ]}
            >
              <ThemedText style={[styles.buttonText, styles.white]}>
                Learn
              </ThemedText>
            </Pressable>
          </View>
          <View
            style={[
              styles.panel,
              styles.practicePanel,
              wide && styles.panelWide,
            ]}
          >
            <ThemedText style={styles.stepLabel}>
              REMEMBER WHAT YOU LEARNED
            </ThemedText>
            <ThemedText accessibilityRole="header" style={styles.methodHeading}>
              Practice method
            </ThemedText>
            <View
              accessibilityRole="radiogroup"
              accessibilityLabel="Practice method"
              style={styles.methodSelector}
            >
              {(['yesterday', 'sm2'] as const).map((method) => (
                <Pressable
                  key={method}
                  accessibilityRole="radio"
                  accessibilityLabel={
                    method === 'yesterday' ? 'Yesterday' : 'SM-2 recall'
                  }
                  accessibilityState={{ checked: recallMethod === method }}
                  onPress={() => setRecallMethod(method)}
                  style={({ pressed }) => [
                    styles.methodOption,
                    recallMethod === method && styles.methodSelected,
                    pressed && styles.methodPressed,
                  ]}
                >
                  {recallMethod === method && (
                    <ThemedText style={styles.methodCheck}>✓</ThemedText>
                  )}
                  <ThemedText
                    style={[
                      styles.methodLabel,
                      recallMethod === method && styles.methodLabelSelected,
                    ]}
                  >
                    {method === 'yesterday' ? 'Yesterday' : 'SM-2 recall'}
                  </ThemedText>
                </Pressable>
              ))}
            </View>
            <ThemedText accessibilityLiveRegion="polite" style={styles.detail}>
              {recallMethod === 'yesterday'
                ? 'Collocations learned in the past 24 hours.'
                : 'Review phrases when they are due. SM-2 is the method that schedules your spaced practice.'}
            </ThemedText>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Practice"
              onPress={() =>
                router.push({
                  pathname: '/pte-practice',
                  params: { method: recallMethod },
                })
              }
              style={({ pressed }) => [
                styles.button,
                styles.secondaryButton,
                pressed && styles.dimmed,
              ]}
            >
              <ThemedText style={styles.buttonText}>Practice</ThemedText>
            </Pressable>
          </View>
        </View>
      </View>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  wideContent: { maxWidth: 1120 },
  ptePanels: { gap: 24, marginTop: 16 },
  ptePanelsWide: { flexDirection: 'row', alignItems: 'stretch' },
  panelWide: { flex: 1, minWidth: 0 },
  learnPanel: {
    backgroundColor: colors.accentSoft,
    borderColor: colors.border,
  },
  practicePanel: { backgroundColor: colors.surface },
  stepLabel: { ...LearningStyles.eyebrow },
  content: {
    padding: 22,
    gap: 16,
    ...LearningStyles.page,
  },
  back: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' },
  backText: { color: colors.primary, fontSize: 14 },
  title: {
    ...LearningStyles.title,
  },
  panel: {
    gap: 14,
    ...LearningStyles.panel,
  },
  methodHeading: {
    ...LearningStyles.heading,
  },
  methodSelector: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    padding: 6,
    borderRadius: 18,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
  },
  methodOption: {
    flexGrow: 1,
    flexBasis: 120,
    minHeight: 50,
    paddingHorizontal: 12,
    paddingVertical: 12,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  methodSelected: { backgroundColor: colors.primary },
  methodPressed: { opacity: 0.75 },
  methodLabel: {
    color: colors.secondary,
    fontSize: 15,
    lineHeight: 22,
    fontWeight: '600',
    flexShrink: 1,
    textAlign: 'center',
  },
  methodLabelSelected: { color: colors.surface, fontWeight: '700' },
  methodCheck: { color: colors.surface, fontSize: 16, fontWeight: '700' },
  checkboxRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 44,
  },
  checkbox: {
    width: 24,
    height: 24,
    borderWidth: 2,
    borderColor: colors.border,
    borderRadius: 5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checked: { backgroundColor: colors.primary, borderColor: colors.primary },
  checkmark: { color: colors.surface, fontSize: 17, lineHeight: 20 },
  label: {
    color: colors.text,
    ...LearningStyles.label,
  },
  input: {
    borderWidth: 1,
    borderColor: colors.border,
    padding: 12,
    color: colors.text,
    backgroundColor: colors.background,
    ...LearningStyles.input,
  },
  button: {
    padding: 14,
    alignItems: 'center',
    justifyContent: 'center',
    ...LearningStyles.button,
  },
  primaryButton: { backgroundColor: colors.primary },
  secondaryButton: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  buttonText: {
    color: colors.text,
    ...LearningStyles.buttonText,
  },
  white: { color: colors.surface },
  dimmed: { opacity: 0.5 },
  detail: {
    ...LearningStyles.body,
  },
  error: {
    color: colors.error,
    ...LearningStyles.label,
  },
});
