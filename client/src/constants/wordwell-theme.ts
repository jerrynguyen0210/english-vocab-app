// Shared colors from docs/Wordwell_Unified_Figma_Import.svg.
export const WordwellColors = {
  background: '#F6F8FC',
  surface: '#FFFFFF',
  text: '#172943',
  secondary: '#53617A',
  placeholder: '#64758E',
  border: '#DCE4F0',
  primary: '#4058D9',
  primarySoft: '#EEF0FF',
  highlight: '#546AE5',
  success: '#13734C',
  successBackground: '#E8F7EE',
  overlay: 'rgba(27, 41, 65, 0.44)',
  error: '#B42318',
  errorBackground: '#FCEDEA',
};

// Shared reading and interaction styles for learner-facing screens.
export const LearningStyles = {
  page: {
    width: '100%',
    maxWidth: 800,
    alignSelf: 'center',
    paddingHorizontal: 24,
    paddingTop: 32,
    paddingBottom: 48,
  },
  title: {
    color: WordwellColors.text,
    fontSize: 32,
    lineHeight: 40,
    fontWeight: '800',
    letterSpacing: -0.6,
  },
  body: {
    color: WordwellColors.secondary,
    fontSize: 16,
    lineHeight: 26,
    fontWeight: '400',
  },
  heading: {
    color: WordwellColors.text,
    fontSize: 20,
    lineHeight: 28,
    fontWeight: '700',
  },
  label: { fontSize: 14, lineHeight: 22, fontWeight: '600' },
  caption: { fontSize: 12, lineHeight: 20 },
  panel: {
    backgroundColor: WordwellColors.surface,
    borderWidth: 1,
    borderColor: WordwellColors.border,
    borderRadius: 20,
    padding: 24,
  },
  button: {
    minHeight: 52,
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  buttonText: {
    fontSize: 16,
    lineHeight: 24,
    fontWeight: '600',
    textAlign: 'center',
  },
  input: { minHeight: 52, borderRadius: 12, fontSize: 16, lineHeight: 24 },
  eyebrow: {
    color: WordwellColors.primary,
    fontSize: 12,
    lineHeight: 20,
    fontWeight: '700',
    letterSpacing: 1,
  },
} as const;
