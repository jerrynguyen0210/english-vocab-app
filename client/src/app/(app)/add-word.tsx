import { useEffect, useRef, useState, type ComponentRef } from 'react';
import {
  Platform,
  Pressable,
  StyleSheet,
  TextInput,
  View,
  type ScrollView,
} from 'react-native';
import { WordForm } from '@/components/word-form';
import { AppScreen } from '@/components/app-screen';
import { CommonWordPractice } from '@/components/common-word-practice';
import { ThemedText } from '@/components/themed-text';
import {
  WordwellColors as colors,
  LearningStyles,
} from '@/constants/wordwell-theme';
import { authenticatedFetch } from '@/services/auth';
import { connectionMessage } from '@/services/connectivity';

const parts = ['Noun', 'Verb', 'Adjective', 'Adverb', 'Other'] as const;
const forms = ['V2', 'V3'] as const;
const formLabels = {
  V2: 'V2 · Past',
  V3: 'V3 · Past participle',
};
type Entry = {
  saved?: boolean;
  word: string;
  part_of_speech: string;
  verb_forms: ('V1' | (typeof forms)[number])[];
  english_explanation: string;
  example_sentence: string | null;
};

function CheckFilter({
  label,
  checked,
  disabled = false,
  plain = false,
  onPress,
}: {
  label: string;
  checked: boolean;
  disabled?: boolean;
  plain?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityLabel={label}
      accessibilityState={{ checked, disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.filter,
        !plain && styles.chip,
        !plain && checked && styles.selectedChip,
        disabled && styles.disabled,
        pressed && styles.pressed,
      ]}
    >
      <View style={[styles.checkbox, checked && styles.checked]}>
        {checked && <ThemedText style={styles.checkmark}>✓</ThemedText>}
      </View>
      <ThemedText
        style={[styles.filterText, checked && !plain && styles.selectedText]}
      >
        {label}
      </ThemedText>
    </Pressable>
  );
}

export default function AddWordScreen() {
  const [tab, setTab] = useState<'Vocab' | 'Common' | 'PTE'>('Vocab');
  const [word, setWord] = useState('');
  const [includeFamily, setIncludeFamily] = useState(true);
  const [selectedParts, setSelectedParts] = useState<string[]>([
    'Noun',
    'Verb',
    'Adjective',
    'Adverb',
  ]);
  const [selectedForms, setSelectedForms] = useState<string[]>([...forms]);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [retry, setRetry] = useState<'search' | Entry | null>(null);
  const [toast, setToast] = useState<{ text: string } | null>(null);
  const [focused, setFocused] = useState(false);
  const [searching, setSearching] = useState(false);
  const [results, setResults] = useState<Entry[] | null>(null);
  const [saved, setSaved] = useState<string[]>([]);
  const [saving, setSaving] = useState<string[]>([]);
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const pending = useRef(false);
  const pendingSaves = useRef(new Set<string>());
  const generation = useRef(0);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(timer);
  }, [toast]);

  function changed() {
    generation.current += 1;
    setResults(null);
    setMessage('');
    setRetry(null);
  }

  async function search() {
    if (pending.current) return;
    setMessage('');
    setRetry(null);
    const query = word.normalize('NFKC').trim();
    setWord(query);
    if (!query || Array.from(query).length > 200) {
      setError(
        query ? 'Use 200 characters or fewer.' : 'Enter a word to search.',
      );
      input.current?.focus();
      return;
    }
    setError('');
    if (includeFamily && !selectedParts.length) {
      setMessage('Select a word type.');
      return;
    }
    const params = new URLSearchParams({
      q: query,
      include_family: String(includeFamily),
    });
    if (includeFamily) {
      selectedParts.forEach((part) =>
        params.append('parts', part.toLowerCase()),
      );
      // The base form is always included; only V2 and V3 are optional.
      params.append('forms', 'V1');
      selectedForms.forEach((form) => params.append('forms', form));
    }
    pending.current = true;
    setSearching(true);
    const requestGeneration = generation.current;
    try {
      const response = await authenticatedFetch(`/words/search?${params}`);
      if (!response.ok) throw new Error('Search failed');
      const entries: Entry[] = await response.json();
      if (requestGeneration === generation.current) {
        setResults(entries);
        setSaved((current) => [
          ...new Set([
            ...current,
            ...entries
              .filter((entry) => entry.saved)
              .map((entry) => entry.word),
          ]),
        ]);
      }
    } catch (failure) {
      if (requestGeneration === generation.current) {
        setMessage(
          connectionMessage(
            failure,
            'Could not search the dictionary. Please try again.',
          ),
        );
        setRetry('search');
      }
    } finally {
      pending.current = false;
      setSearching(false);
    }
  }

  async function save(entry: Entry) {
    if (saved.includes(entry.word)) {
      setToast({ text: `“${entry.word}” is already in your word bank.` });
      return;
    }
    if (pendingSaves.current.has(entry.word)) return;
    pendingSaves.current.add(entry.word);
    setSaving([...pendingSaves.current]);
    setMessage('');
    setRetry(null);
    const requestGeneration = generation.current;
    try {
      const response = await authenticatedFetch('/words', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          word: entry.word,
          english_explanation: entry.english_explanation,
          example_sentence: entry.example_sentence,
        }),
      });
      if (!response.ok && response.status !== 409)
        throw new Error('Save failed');
      setSaved((current) => [...current, entry.word]);
      if (requestGeneration === generation.current)
        setToast({
          text:
            response.status === 409
              ? `“${entry.word}” is already in your word bank.`
              : `“${entry.word}” added to your word bank.`,
        });
    } catch (failure) {
      if (requestGeneration === generation.current) {
        setMessage(
          connectionMessage(
            failure,
            `Could not save “${entry.word}”. Please retry.`,
          ),
        );
        setRetry(entry);
      }
    } finally {
      pendingSaves.current.delete(entry.word);
      setSaving([...pendingSaves.current]);
    }
  }

  return (
    <AppScreen
      selected="Add"
      toast={toast?.text}
      scrollRef={scroll}
      onContentSizeChange={() => {
        // Wait for the new question/feedback layout before using its full height.
        if (tab !== 'Vocab') scroll.current?.scrollToEnd({ animated: false });
      }}
    >
      <View style={styles.content}>
        <ThemedText style={LearningStyles.eyebrow}>THE WORD LAB</ThemedText>
        <ThemedText accessibilityRole="header" style={styles.title}>
          Add a word
        </ThemedText>
        <ThemedText style={styles.subtitle}>
          Search for a word to save, or learn everyday and PTE vocabulary.
        </ThemedText>
        <View
          accessibilityRole="tablist"
          accessibilityLabel="Choose how to learn vocabulary"
          style={styles.tabs}
        >
          {(['Vocab', 'Common', 'PTE'] as const).map((label) => (
            <Pressable
              key={label}
              accessibilityRole="tab"
              accessibilityState={{ selected: tab === label }}
              onPress={() => {
                setTab(label);
                if (label !== 'Vocab') {
                  scroll.current?.scrollToEnd({ animated: false });
                } else {
                  scroll.current?.scrollTo({ y: 0, animated: false });
                }
              }}
              style={({ pressed }) => [
                styles.tab,
                tab === label && styles.activeTab,
                pressed && styles.pressed,
              ]}
            >
              <ThemedText
                style={[styles.tabText, tab === label && styles.activeTabText]}
              >
                {label}
              </ThemedText>
            </Pressable>
          ))}
        </View>
        <View
          style={tab !== 'Vocab' && styles.hidden}
          accessibilityElementsHidden={tab !== 'Vocab'}
          importantForAccessibility={
            tab === 'Vocab' ? 'auto' : 'no-hide-descendants'
          }
        >
          <WordForm onSubmit={search}>
            <View style={styles.card}>
              <ThemedText nativeID="word-search-label" style={styles.label}>
                Word to search *
              </ThemedText>
              <View style={styles.inputWrapper}>
                <TextInput
                  ref={input}
                  accessibilityLabel="Word to search (required)"
                  accessibilityLabelledBy="word-search-label"
                  aria-required
                  aria-invalid={!!error}
                  {...(Platform.OS === 'web'
                    ? {
                        'aria-describedby': error
                          ? 'word-search-error'
                          : undefined,
                      }
                    : {})}
                  value={word}
                  placeholder="Enter a word, e.g. create"
                  placeholderTextColor={colors.placeholder}
                  autoCapitalize="none"
                  autoCorrect={false}
                  returnKeyType="search"
                  onSubmitEditing={() => {
                    if (Platform.OS !== 'web') void search();
                  }}
                  onFocus={() => setFocused(true)}
                  onBlur={() => setFocused(false)}
                  onChangeText={(value) => {
                    setWord(value);
                    setError('');
                    changed();
                  }}
                  style={[
                    styles.input,
                    focused && styles.focused,
                    !!error && styles.invalid,
                  ]}
                />
                <View pointerEvents="none" style={styles.searchIcon}>
                  <View style={styles.searchCircle} />
                  <View style={styles.searchHandle} />
                </View>
              </View>
              {!!error && (
                <ThemedText
                  nativeID="word-search-error"
                  accessibilityRole="alert"
                  style={styles.error}
                >
                  {error}
                </ThemedText>
              )}
              <ThemedText style={styles.searchHelp}>
                Word families include related nouns, verbs, adjectives, and
                adverbs.
              </ThemedText>
              <CheckFilter
                plain
                label="Include word family"
                checked={includeFamily}
                onPress={() => {
                  setIncludeFamily(!includeFamily);
                  changed();
                }}
              />
              {includeFamily && (
                <>
                  <View style={styles.filters}>
                    {parts.map((part) => (
                      <CheckFilter
                        key={part}
                        label={part}
                        checked={selectedParts.includes(part)}
                        onPress={() => {
                          setSelectedParts((current) =>
                            current.includes(part)
                              ? current.filter((item) => item !== part)
                              : [...current, part],
                          );
                          changed();
                        }}
                      />
                    ))}
                  </View>
                  {selectedParts.includes('Verb') && (
                    <>
                      <ThemedText style={styles.sectionLabel}>
                        VERB FORMS
                      </ThemedText>
                      <View style={styles.filters}>
                        {forms.map((form) => (
                          <CheckFilter
                            key={form}
                            label={formLabels[form]}
                            checked={selectedForms.includes(form)}
                            onPress={() => {
                              setSelectedForms((current) =>
                                current.includes(form)
                                  ? current.filter((item) => item !== form)
                                  : [...current, form],
                              );
                              changed();
                            }}
                          />
                        ))}
                      </View>
                    </>
                  )}
                </>
              )}
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ disabled: searching, busy: searching }}
                disabled={searching}
                onPress={search}
                style={({ pressed }) => [
                  styles.button,
                  styles.searchButton,
                  (pressed || searching) && styles.pressed,
                ]}
              >
                <ThemedText style={styles.buttonText}>
                  {searching ? 'Searching…' : 'Search'}
                </ThemedText>
              </Pressable>
            </View>
          </WordForm>
          {!!message && (
            <ThemedText accessibilityLiveRegion="polite" style={styles.message}>
              {message}
            </ThemedText>
          )}
          {!!retry && (
            <Pressable
              accessibilityRole="button"
              disabled={searching || saving.length > 0}
              accessibilityState={{ disabled: searching || saving.length > 0 }}
              onPress={() => (retry === 'search' ? search() : save(retry))}
              style={styles.button}
            >
              <ThemedText style={styles.buttonText}>Try again</ThemedText>
            </Pressable>
          )}
          {searching && results !== null && (
            <ThemedText accessibilityLiveRegion="polite" style={styles.message}>
              Fetching matching forms and definitions…
            </ThemedText>
          )}
          {results === null ? (
            <View style={styles.emptyCard}>
              <ThemedText
                accessibilityLiveRegion="polite"
                style={styles.emptyTitle}
              >
                {searching ? 'Searching dictionary…' : 'No results yet'}
              </ThemedText>
              <ThemedText style={styles.emptyText}>
                {searching
                  ? 'Fetching matching forms and definitions…'
                  : 'Try a word such as “create”. You’ll see meanings and words you can save.'}
              </ThemedText>
            </View>
          ) : (
            <View style={styles.results}>
              <View style={styles.resultsHeader}>
                <ThemedText
                  accessibilityRole="header"
                  style={styles.emptyTitle}
                >
                  Search results
                </ThemedText>
                <ThemedText
                  accessibilityLiveRegion="polite"
                  style={styles.subtitle}
                >
                  {results.length} found
                </ThemedText>
              </View>
              {!results.length && (
                <ThemedText style={styles.emptyText}>
                  No matching words found. Try another word or change your
                  filters.
                </ThemedText>
              )}
              {results.map((entry) => (
                <View
                  key={`${entry.word}:${entry.part_of_speech}`}
                  style={styles.resultCard}
                >
                  <View style={styles.resultBody}>
                    <ThemedText style={styles.emptyTitle}>
                      {entry.word}
                    </ThemedText>
                    <ThemedText style={styles.resultType}>
                      {entry.part_of_speech.charAt(0).toUpperCase() +
                        entry.part_of_speech.slice(1)}
                      {entry.verb_forms.length
                        ? ` · ${entry.verb_forms.join('/')}`
                        : ''}
                    </ThemedText>
                    <ThemedText style={styles.definition}>
                      {entry.english_explanation}
                    </ThemedText>
                  </View>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`${saved.includes(entry.word) ? 'Saved' : 'Save'} ${entry.word}`}
                    accessibilityState={{
                      disabled:
                        saved.includes(entry.word) ||
                        saving.includes(entry.word),
                      busy: saving.includes(entry.word),
                    }}
                    disabled={
                      saved.includes(entry.word) || saving.includes(entry.word)
                    }
                    onPress={() => save(entry)}
                    style={({ pressed }) => [
                      styles.button,
                      (pressed ||
                        saved.includes(entry.word) ||
                        saving.includes(entry.word)) &&
                        styles.pressed,
                    ]}
                  >
                    <ThemedText style={styles.buttonText}>
                      {saved.includes(entry.word)
                        ? 'Saved'
                        : saving.includes(entry.word)
                          ? 'Saving…'
                          : 'Save'}
                    </ThemedText>
                  </Pressable>
                </View>
              ))}
              <ThemedText style={styles.emptyText}>
                Definitions: Princeton WordNet. Word-family coverage varies;
                particles, interjections and other word types may not be
                available.
              </ThemedText>
            </View>
          )}
        </View>
        {(['Common', 'PTE'] as const).map((practiceTab) => (
          <View
            key={practiceTab}
            style={tab !== practiceTab && styles.hidden}
            accessibilityElementsHidden={tab !== practiceTab}
            importantForAccessibility={
              tab === practiceTab ? 'auto' : 'no-hide-descendants'
            }
          >
            <CommonWordPractice
              bank={practiceTab === 'PTE' ? 'pte' : 'common'}
              active={tab === practiceTab}
              savedWords={saved}
              onSaved={(savedWord) =>
                setSaved((current) => [...new Set([...current, savedWord])])
              }
              onBackToVocab={() => {
                setTab('Vocab');
                scroll.current?.scrollTo({ y: 0, animated: false });
              }}
              onStepChange={() =>
                scroll.current?.scrollToEnd({ animated: false })
              }
            />
          </View>
        ))}
      </View>
    </AppScreen>
  );
}
const fontFamily = Platform.select({
  web: 'system-ui, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif',
  default: undefined,
});
const styles = StyleSheet.create({
  searchHelp: { ...LearningStyles.body, marginTop: 12, marginBottom: 8 },
  hidden: { display: 'none' },
  tabs: {
    flexDirection: 'row',
    padding: 4,
    marginTop: 18,
    backgroundColor: colors.border,
    borderRadius: 100,
    gap: 4,
  },
  tab: {
    flex: 1,
    minHeight: 44,
    borderRadius: 100,
    alignItems: 'center',
    justifyContent: 'center',
  },
  activeTab: { backgroundColor: colors.primary },
  tabText: { color: colors.secondary, fontSize: 14, fontWeight: '600' },
  activeTabText: { color: colors.surface, fontWeight: '700' },
  content: {
    ...LearningStyles.page,
  },
  title: {
    fontFamily,
    ...LearningStyles.title,
  },
  subtitle: {
    fontFamily,
    marginTop: 9,
    ...LearningStyles.body,
  },
  card: {
    marginTop: 24,
    ...LearningStyles.panel,
    borderTopWidth: 4,
    borderTopColor: colors.primary,
  },
  label: {
    fontFamily,
    color: colors.text,
    marginBottom: 8,
    ...LearningStyles.label,
  },
  inputWrapper: { position: 'relative' },
  input: {
    fontFamily,
    color: colors.text,
    paddingLeft: 13,
    paddingRight: 42,
    paddingVertical: 11,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.background,
    ...LearningStyles.input,
  },
  focused: { borderColor: colors.primary },
  invalid: {
    borderColor: colors.error,
    backgroundColor: colors.errorBackground,
  },
  searchIcon: {
    position: 'absolute',
    right: 16,
    top: 14,
    width: 18,
    height: 18,
  },
  searchCircle: {
    width: 13,
    height: 13,
    borderWidth: 1.7,
    borderColor: colors.placeholder,
    borderRadius: 7,
  },
  searchHandle: {
    position: 'absolute',
    width: 7,
    height: 2,
    backgroundColor: colors.placeholder,
    transform: [{ rotate: '45deg' }],
    left: 10,
    top: 13,
  },
  filters: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  filter: { flexDirection: 'row', alignItems: 'center', gap: 7, minHeight: 44 },
  chip: {
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderWidth: 1,
    borderRadius: 8,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  selectedChip: {
    borderColor: colors.primary,
    backgroundColor: colors.primarySoft,
  },
  checkbox: {
    width: 15,
    height: 15,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 3,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
  },
  checked: { borderColor: colors.primary, backgroundColor: colors.primary },
  checkmark: {
    color: colors.surface,
    fontSize: 12,
    lineHeight: 14,
    fontWeight: '700',
  },
  filterText: {
    fontFamily,
    color: colors.text,
    ...LearningStyles.label,
  },
  selectedText: { color: colors.primary },
  sectionLabel: {
    fontFamily,
    marginTop: 16,
    marginBottom: 7,
    ...LearningStyles.eyebrow,
  },
  error: {
    fontFamily,
    color: colors.error,
    marginTop: 6,
    ...LearningStyles.label,
  },
  message: {
    fontFamily,
    marginTop: 16,
    ...LearningStyles.body,
  },
  button: {
    backgroundColor: colors.primary,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 12,
    ...LearningStyles.button,
  },
  searchButton: { marginTop: 13 },
  buttonText: {
    fontFamily,
    color: colors.surface,
    ...LearningStyles.buttonText,
  },
  pressed: { opacity: 0.75 },
  disabled: { opacity: 0.4 },
  emptyCard: {
    marginTop: 20,
    alignItems: 'center',
    gap: 8,
    ...LearningStyles.panel,
  },
  emptyTitle: {
    fontFamily,
    ...LearningStyles.heading,
  },
  emptyText: {
    fontFamily,
    textAlign: 'center',
    ...LearningStyles.body,
  },
  results: { marginTop: 20, gap: 8 },
  resultsHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  resultCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 15,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  resultBody: { flex: 1 },
  resultType: {
    fontFamily,
    color: colors.primary,
    textTransform: 'capitalize',
    ...LearningStyles.label,
  },
  definition: {
    fontFamily,
    ...LearningStyles.body,
  },
});
