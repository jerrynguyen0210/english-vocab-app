import { useState } from 'react';
import { router } from 'expo-router';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { AppScreen } from '@/components/app-screen';
import { NavigationLink } from '@/components/navigation-link';
import { ThemedText } from '@/components/themed-text';
import { WordwellColors as colors } from '@/constants/wordwell-theme';

export default function PteScreen() {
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
    <AppScreen selected="Home">
      <View style={styles.content}>
        <NavigationLink href="/" label="Back to Home" style={styles.back}>
          <ThemedText style={styles.backText}>← Back to Home</ThemedText>
        </NavigationLink>
        <ThemedText accessibilityRole="header" style={styles.title}>
          PTE
        </ThemedText>
        <View style={styles.panel}>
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
            <ThemedText accessibilityLiveRegion="polite" style={styles.detail}>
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
        <View style={styles.panel}>
          <ThemedText style={styles.methodHeading}>Practice method</ThemedText>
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
              : 'Collocations due for spaced recall.'}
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
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  content: {
    width: '100%',
    maxWidth: 600,
    alignSelf: 'center',
    padding: 22,
    paddingBottom: 36,
    gap: 16,
  },
  back: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' },
  backText: { color: colors.primary, fontSize: 14 },
  title: {
    color: colors.text,
    fontSize: 28,
    lineHeight: 34,
    fontWeight: '800',
  },
  panel: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: 16,
    padding: 18,
    gap: 14,
  },
  methodHeading: {
    color: colors.text,
    fontSize: 14,
    fontWeight: '700',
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
  label: { color: colors.text, fontSize: 16, fontWeight: '600' },
  input: {
    minHeight: 50,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    padding: 12,
    color: colors.text,
    fontSize: 16,
    backgroundColor: colors.background,
  },
  button: {
    minHeight: 54,
    borderRadius: 13,
    padding: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryButton: { backgroundColor: colors.primary },
  secondaryButton: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  buttonText: { color: colors.text, fontSize: 15, fontWeight: '600' },
  white: { color: colors.surface },
  dimmed: { opacity: 0.5 },
  detail: { color: colors.secondary, fontSize: 14, lineHeight: 20 },
  error: { color: colors.error, fontSize: 14, lineHeight: 20 },
});
