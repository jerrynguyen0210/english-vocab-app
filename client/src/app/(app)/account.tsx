import { connectionMessage } from '@/services/connectivity';
import { useId, useRef, useState, type ComponentRef } from 'react';
import {
  ActivityIndicator,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { AppScreen } from '@/components/app-screen';
import { ThemedText } from '@/components/themed-text';
import { TeacherSelection } from '@/components/teacher-selection';
import {
  WordwellColors as colors,
  LearningStyles,
} from '@/constants/wordwell-theme';
import { useSession } from '@/context/session';
import { AuthError } from '@/services/auth';

export default function AccountScreen() {
  const dialogId = useId();
  const { profile, signOut, deleteAccount } = useSession();
  const [confirming, setConfirming] = useState(false);
  const [pending, setPending] = useState<'logout' | 'delete' | null>(null);
  const [error, setError] = useState('');
  const busy = useRef(false);
  const cancelButton = useRef<ComponentRef<typeof Pressable>>(null);
  const deleteButton = useRef<ComponentRef<typeof Pressable>>(null);
  const initials = (
    profile?.name
      ?.trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => Array.from(part)[0])
      .join('') ||
    profile?.email?.[0] ||
    'W'
  ).toUpperCase();

  function cancel() {
    if (busy.current) return;
    setConfirming(false);
    setError('');
  }
  async function perform(action: 'logout' | 'delete') {
    if (busy.current) return;
    busy.current = true;
    setPending(action);
    setError('');
    try {
      await (action === 'delete' ? deleteAccount() : signOut());
    } catch (cause) {
      setError(
        connectionMessage(
          cause,
          cause instanceof AuthError && cause.status === 401
            ? 'Your session expired. Sign in and try again.'
            : action === 'delete'
              ? 'Unable to delete your account. Check your connection and try again.'
              : 'Unable to sign out. Check your connection and try again.',
        ),
      );
    } finally {
      busy.current = false;
      setPending(null);
    }
  }

  return (
    <AppScreen selected="Account">
      <View style={styles.content}>
        <ThemedText style={LearningStyles.eyebrow}>
          MADE FOR YOUR LEARNING
        </ThemedText>
        <ThemedText style={styles.title} accessibilityRole="header">
          Your account
        </ThemedText>
        <ThemedText style={styles.subtitle}>
          Manage your profile and choose a teacher voice for pronunciation.
        </ThemedText>
        <View style={styles.profileCard}>
          <View style={styles.profileRow}>
            <View style={styles.avatar} accessible={false}>
              <ThemedText style={styles.initials}>{initials}</ThemedText>
            </View>
            <View style={styles.profileDetails}>
              <ThemedText style={styles.profileTitle}>
                {profile?.name || 'Your profile'}
              </ThemedText>
              <ThemedText style={styles.email} selectable>
                {profile?.email || 'Email unavailable'}
              </ThemedText>
            </View>
          </View>
          <View style={styles.divider} />
          <ThemedText style={styles.security}>Signed in securely</ThemedText>
          <View style={styles.status}>
            <ThemedText style={styles.statusText}>ACTIVE</ThemedText>
          </View>
        </View>
        <TeacherSelection />
        {error && !confirming ? (
          <ThemedText
            style={styles.error}
            accessibilityRole="alert"
            accessibilityLiveRegion="polite"
          >
            {error}
          </ThemedText>
        ) : null}
        <View style={styles.actions}>
          <ThemedText accessibilityRole="header" style={styles.sectionHeading}>
            Account settings
          </ThemedText>
          <Pressable
            accessibilityRole="button"
            disabled={!!pending}
            accessibilityState={{
              disabled: !!pending,
              busy: pending === 'logout',
            }}
            onPress={() => perform('logout')}
            style={({ pressed }) => [
              styles.button,
              styles.secondaryButton,
              (pressed || !!pending) && styles.dimmed,
            ]}
          >
            {pending === 'logout' ? (
              <ActivityIndicator color={colors.text} />
            ) : null}
            <ThemedText style={styles.buttonText}>
              {pending === 'logout' ? 'Signing out…' : 'Sign out'}
            </ThemedText>
          </Pressable>
          <View style={styles.deleteNotice}>
            <ThemedText style={styles.profileTitle}>
              Delete your account
            </ThemedText>
            <ThemedText style={styles.subtitle}>
              This removes your account and saved words permanently.
            </ThemedText>
          </View>
          <Pressable
            ref={deleteButton}
            accessibilityRole="button"
            disabled={!!pending}
            accessibilityState={{ disabled: !!pending }}
            onPress={() => {
              setError('');
              setConfirming(true);
            }}
            style={({ pressed }) => [
              styles.button,
              styles.dangerButton,
              (pressed || !!pending) && styles.dimmed,
            ]}
          >
            <ThemedText style={[styles.buttonText, styles.dangerText]}>
              Delete account
            </ThemedText>
          </Pressable>
        </View>
      </View>
      <Modal
        visible={confirming}
        transparent
        animationType="fade"
        onRequestClose={cancel}
        onShow={() => cancelButton.current?.focus()}
        onDismiss={() => deleteButton.current?.focus()}
        accessibilityLabel="Delete account confirmation"
        {...(Platform.OS === 'web'
          ? {
              'aria-labelledby': `${dialogId}-title`,
              'aria-describedby': `${dialogId}-description`,
            }
          : {})}
      >
        <View style={styles.backdrop}>
          <ScrollView
            contentContainerStyle={styles.dialogScroll}
            bounces={false}
          >
            <View style={styles.dialog} accessibilityViewIsModal>
              <View style={styles.warningIcon} accessible={false}>
                <ThemedText style={styles.warningMark}>!</ThemedText>
              </View>
              <ThemedText
                nativeID={`${dialogId}-title`}
                style={styles.dialogTitle}
                accessibilityRole="header"
              >
                Delete your account?
              </ThemedText>
              <ThemedText
                nativeID={`${dialogId}-description`}
                style={styles.description}
              >
                This permanently deletes your account and saved words. It cannot
                be undone.
              </ThemedText>
              {error ? (
                <ThemedText
                  style={styles.error}
                  accessibilityRole="alert"
                  accessibilityLiveRegion="polite"
                >
                  {error}
                </ThemedText>
              ) : null}
              <View style={styles.dialogActions}>
                <Pressable
                  ref={cancelButton}
                  accessibilityRole="button"
                  disabled={!!pending}
                  accessibilityState={{ disabled: !!pending }}
                  onPress={cancel}
                  style={({ pressed }) => [
                    styles.button,
                    styles.dialogButton,
                    styles.secondaryButton,
                    (pressed || !!pending) && styles.dimmed,
                  ]}
                >
                  <ThemedText style={styles.buttonText}>Cancel</ThemedText>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={
                    pending === 'delete'
                      ? 'Deleting account'
                      : 'Yes, delete account'
                  }
                  disabled={!!pending}
                  accessibilityState={{
                    disabled: !!pending,
                    busy: pending === 'delete',
                  }}
                  onPress={() => perform('delete')}
                  style={({ pressed }) => [
                    styles.button,
                    styles.dialogButton,
                    styles.dangerButton,
                    (pressed || !!pending) && styles.dimmed,
                  ]}
                >
                  {pending === 'delete' ? (
                    <ActivityIndicator color={colors.surface} />
                  ) : null}
                  <ThemedText style={[styles.buttonText, styles.dangerText]}>
                    {pending === 'delete'
                      ? 'Deleting account…'
                      : 'Yes, delete account'}
                  </ThemedText>
                </Pressable>
              </View>
            </View>
          </ScrollView>
        </View>
      </Modal>
    </AppScreen>
  );
}
const fontFamily = Platform.select({
  web: 'system-ui, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif',
  default: undefined,
});
const styles = StyleSheet.create({
  sectionHeading: { ...LearningStyles.heading },
  deleteNotice: {
    marginTop: 20,
    paddingTop: 24,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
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
  profileCard: {
    minHeight: 209,
    marginTop: 24,
    ...LearningStyles.panel,
    backgroundColor: colors.accentSoft,
  },
  profileRow: { flexDirection: 'row', gap: 17, alignItems: 'center' },
  avatar: {
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: colors.primarySoft,
    justifyContent: 'center',
    alignItems: 'center',
  },
  initials: {
    fontFamily,
    color: colors.primary,
    fontSize: 19,
    lineHeight: 26,
    fontWeight: '700',
  },
  profileDetails: { flex: 1, minWidth: 0, gap: 10 },
  profileTitle: {
    fontFamily,
    ...LearningStyles.heading,
  },
  email: {
    fontFamily,
    ...LearningStyles.body,
  },
  divider: {
    height: 1,
    backgroundColor: colors.border,
    marginTop: 28,
    marginBottom: 24,
  },
  security: {
    fontFamily,
    color: colors.secondary,
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '500',
  },
  status: {
    alignSelf: 'flex-start',
    minWidth: 81,
    minHeight: 27,
    borderRadius: 14,
    backgroundColor: colors.successBackground,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 10,
    paddingHorizontal: 12,
  },
  statusText: {
    fontFamily,
    color: colors.success,
    fontWeight: '800',
    ...LearningStyles.caption,
  },
  actions: { gap: 15, marginTop: 30 },
  button: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 10,
    ...LearningStyles.button,
  },
  secondaryButton: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
  },
  dangerButton: { backgroundColor: colors.error },
  buttonText: {
    fontFamily,
    color: colors.text,
    ...LearningStyles.buttonText,
  },
  dangerText: { color: colors.surface },
  dimmed: { opacity: 0.7 },
  error: {
    fontFamily,
    color: colors.error,
    backgroundColor: colors.errorBackground,
    borderRadius: 10,
    padding: 12,
    marginTop: 16,
    ...LearningStyles.label,
  },
  backdrop: { flex: 1, backgroundColor: colors.overlay },
  dialogScroll: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 21,
    paddingVertical: 24,
  },
  dialog: {
    backgroundColor: colors.surface,
    borderRadius: 20,
    width: '100%',
    maxWidth: 351,
    padding: 23,
  },
  warningIcon: {
    height: 42,
    width: 42,
    borderRadius: 21,
    backgroundColor: colors.errorBackground,
    alignItems: 'center',
    justifyContent: 'center',
  },
  warningMark: {
    fontFamily,
    color: colors.error,
    fontSize: 22,
    lineHeight: 28,
    fontWeight: '800',
  },
  dialogTitle: {
    fontFamily,
    color: colors.text,
    fontSize: 22,
    lineHeight: 28,
    fontWeight: '800',
    marginTop: 14,
  },
  description: {
    fontFamily,
    marginTop: 22,
    ...LearningStyles.body,
  },
  dialogActions: { gap: 15, marginTop: 32 },
  dialogButton: { minHeight: 45, paddingVertical: 11 },
});
