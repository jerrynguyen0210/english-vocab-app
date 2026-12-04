import { KeyboardScrollView } from '@/components/keyboard-scroll-view';
import { Image } from 'expo-image';
import {
  Animated,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
  type ScrollViewProps,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  useEffect,
  useRef,
  useState,
  type ComponentRef,
  type PropsWithChildren,
  type Ref,
} from 'react';
import { NavigationLink } from '@/components/navigation-link';
import { ThemedText } from '@/components/themed-text';
import { WordwellColors as colors } from '@/constants/wordwell-theme';

const navigation = [
  {
    label: 'Home',
    href: '/',
    icon: require('@/assets/images/wordwell/home.svg'),
  },
  {
    label: 'Add',
    href: '/add-word',
    icon: require('@/assets/images/wordwell/add.svg'),
  },
  {
    label: 'Review',
    href: '/review-preparation',
    icon: require('@/assets/images/wordwell/review.svg'),
  },
  {
    label: 'PTE',
    href: '/pte',
    icon: require('@/assets/images/wordwell/pte.svg'),
  },
  {
    label: 'Account',
    href: '/account',
    icon: require('@/assets/images/wordwell/account.svg'),
  },
] as const;

export function AppScreen({
  children,
  selected,
  toast,
  scrollRef,
  onContentSizeChange,
}: PropsWithChildren<{
  selected: (typeof navigation)[number]['label'];
  toast?: string;
  scrollRef?: Ref<ComponentRef<typeof ScrollView>>;
  onContentSizeChange?: ScrollViewProps['onContentSizeChange'];
}>) {
  const { width } = useWindowDimensions();
  const desktop = Platform.OS === 'web' && width >= 1000;
  const [visibility] = useState(() => new Animated.Value(0));
  const [navigationHidden, setNavigationHidden] = useState(false);
  const [footerHeight, setFooterHeight] = useState(69);
  const bottomInset = desktop ? 0 : footerHeight;
  const scrollPosition = useRef({ previous: 0, travel: 0 });

  useEffect(() => {
    const animation = Animated.timing(visibility, {
      toValue: navigationHidden ? 1 : 0,
      duration: 180,
      useNativeDriver: Platform.OS !== 'web',
    });
    animation.start();
    return () => animation.stop();
  }, [navigationHidden, visibility]);

  const handleScroll: NonNullable<ScrollViewProps['onScroll']> = ({
    nativeEvent: { contentOffset, contentSize, layoutMeasurement },
  }) => {
    // Keep browser navigation available to pointer and keyboard users.
    if (Platform.OS === 'web') return;
    // Clamp bounce offsets so reaching either edge cannot reverse direction.
    const maximum = Math.max(0, contentSize.height - layoutMeasurement.height);
    const offset = Math.max(0, Math.min(contentOffset.y, maximum));
    const position = scrollPosition.current;
    const delta = offset - position.previous;
    position.previous = offset;
    if (delta === 0) return;
    position.travel =
      Math.sign(delta) === Math.sign(position.travel)
        ? position.travel + delta
        : delta;

    if (offset <= 16) {
      setNavigationHidden(false);
      position.travel = 0;
    } else if (Math.abs(position.travel) >= 12) {
      setNavigationHidden(position.travel > 0);
      position.travel = 0;
    }
  };

  const navigationItems = (
    <>
      {navigation.map(({ label, href, icon }) => (
        <NavigationLink
          key={label}
          href={href}
          replace={label === selected}
          label={label === 'PTE' ? 'PTE Collocations' : label}
          selected={label === selected}
          style={[
            styles.navItem,
            desktop && styles.desktopNavItem,
            label === selected && styles.navSelected,
            desktop && label === selected && styles.desktopNavSelected,
          ]}
        >
          <Image
            source={
              label === 'Home' && selected !== 'Home'
                ? require('@/assets/images/wordwell/home-muted.svg')
                : label === 'Add' && selected === 'Add'
                  ? require('@/assets/images/wordwell/add-active.svg')
                  : label === 'PTE' && selected === 'PTE'
                    ? require('@/assets/images/wordwell/pte-active.svg')
                    : label === 'Account' && selected === 'Account'
                      ? require('@/assets/images/wordwell/account-active.svg')
                      : icon
            }
            style={styles.icon}
            tintColor={
              desktop && label === selected ? colors.surface : undefined
            }
            accessible={false}
          />
          <ThemedText
            style={[
              styles.navLabel,
              desktop && styles.desktopNavLabel,
              label === selected && styles.navLabelSelected,
              desktop && label === selected && styles.desktopNavLabelSelected,
            ]}
          >
            {desktop
              ? {
                  Home: 'Overview',
                  Add: 'Build vocabulary',
                  Review: 'Review words',
                  PTE: 'PTE studio',
                  Account: 'Your account',
                }[label]
              : label}
          </ThemedText>
        </NavigationLink>
      ))}
    </>
  );

  const brand = (
    <View style={styles.brand} accessible accessibilityLabel="WordRecall">
      <View style={styles.brandMark}>
        <ThemedText style={styles.brandLetter}>W</ThemedText>
      </View>
      <ThemedText style={styles.brandName}>WordRecall</ThemedText>
    </View>
  );

  return (
    <KeyboardAvoidingView
      style={styles.page}
      behavior="padding"
      enabled={Platform.OS === 'ios'}
    >
      <SafeAreaView
        style={[styles.page, desktop && styles.desktopPage]}
        edges={['top', 'left', 'right']}
      >
        {Platform.OS === 'web' && (
          <a className="skip-link" href="#main-content">
            Skip to learning content
          </a>
        )}
        {desktop && (
          <ScrollView
            style={styles.sidebar}
            contentContainerStyle={styles.sidebarContent}
          >
            <View style={styles.sidebarBrand}>
              {brand}
              <ThemedText style={styles.brandTag}>
                YOUR ENGLISH STUDIO
              </ThemedText>
            </View>
            <ThemedText style={styles.navEyebrow}>LEARN & GROW</ThemedText>
            <View
              role="navigation"
              accessibilityLabel="Main navigation"
              style={styles.desktopNavigation}
            >
              {navigationItems}
            </View>
            <View style={styles.sidebarSpace} />
            <View style={styles.sidebarNote}>
              <View style={styles.noteMark}>
                <ThemedText style={styles.noteLetter}>Aa</ThemedText>
              </View>
              <ThemedText style={styles.noteTitle}>
                Little by little, a lot becomes possible.
              </ThemedText>
              <ThemedText style={styles.noteCopy}>
                Make a little space for English today.
              </ThemedText>
            </View>
            <ThemedText style={styles.sidebarFooter}>
              A word today. A world tomorrow.
            </ThemedText>
          </ScrollView>
        )}
        <View style={styles.workspace}>
          <View style={styles.header}>
            <View
              style={[styles.headerContent, desktop && styles.desktopHeader]}
            >
              {desktop ? (
                <View style={styles.breadcrumb}>
                  <ThemedText style={styles.breadcrumbMuted}>
                    My learning space
                  </ThemedText>
                  <ThemedText accessible={false} style={styles.breadcrumbMuted}>
                    /
                  </ThemedText>
                  <ThemedText style={styles.breadcrumbCurrent}>
                    {selected === 'Home'
                      ? 'Overview'
                      : selected === 'Add'
                        ? 'Vocabulary'
                        : selected === 'PTE'
                          ? 'PTE studio'
                          : selected}
                  </ThemedText>
                </View>
              ) : (
                brand
              )}
              <NavigationLink
                href="/account"
                replace={selected === 'Account'}
                label="Open account"
                style={styles.accountButton}
              >
                <View style={styles.accountCircle}>
                  <Image
                    source={require('@/assets/images/wordwell/account-primary.svg')}
                    style={styles.icon}
                    accessible={false}
                  />
                </View>
              </NavigationLink>
            </View>
          </View>
          <KeyboardScrollView
            testID="app-scroll"
            ref={scrollRef}
            bottomInset={navigationHidden ? 0 : bottomInset}
            onContentSizeChange={onContentSizeChange}
            onScroll={handleScroll}
            scrollEventThrottle={16}
            scrollIndicatorInsets={{ bottom: bottomInset }}
            keyboardShouldPersistTaps="handled"
            style={styles.scroll}
            contentContainerStyle={[
              styles.scrollContent,
              { paddingBottom: bottomInset },
            ]}
          >
            <View
              style={styles.main}
              {...(Platform.OS === 'web'
                ? {
                    role: 'main' as const,
                    nativeID: 'main-content',
                    tabIndex: -1,
                  }
                : {})}
            >
              {children}
            </View>
          </KeyboardScrollView>
          {!!toast && (
            <View
              pointerEvents="none"
              style={[styles.toast, { marginBottom: bottomInset + 8 }]}
            >
              <ThemedText
                accessibilityLiveRegion="polite"
                style={styles.toastText}
              >
                {toast}
              </ThemedText>
            </View>
          )}
          {!desktop && (
            <Animated.View
              testID="app-navigation"
              pointerEvents={navigationHidden ? 'none' : 'auto'}
              accessibilityElementsHidden={navigationHidden}
              importantForAccessibility={
                navigationHidden ? 'no-hide-descendants' : 'auto'
              }
              onLayout={(event) =>
                setFooterHeight(event.nativeEvent.layout.height)
              }
              style={[
                styles.footerOverlay,
                {
                  transform: [
                    {
                      translateY: visibility.interpolate({
                        inputRange: [0, 1],
                        outputRange: [0, footerHeight],
                      }),
                    },
                  ],
                },
              ]}
            >
              <SafeAreaView edges={['bottom']} style={styles.footer}>
                <View
                  style={styles.navigation}
                  {...(Platform.OS === 'web'
                    ? {
                        role: 'navigation' as const,
                        accessibilityLabel: 'Main navigation',
                      }
                    : {})}
                >
                  {navigationItems}
                </View>
              </SafeAreaView>
            </Animated.View>
          )}
        </View>
      </SafeAreaView>
    </KeyboardAvoidingView>
  );
}
const fontFamily = Platform.select({
  web: 'system-ui, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif',
  default: undefined,
});
const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.background },
  desktopPage: { flexDirection: 'row' },
  workspace: { flex: 1, minWidth: 0 },
  sidebar: {
    width: 248,
    minWidth: 248,
    flexGrow: 0,
    backgroundColor: colors.surface,
    borderRightWidth: 1,
    borderRightColor: colors.border,
  },
  sidebarContent: { flexGrow: 1, padding: 24 },
  sidebarBrand: { paddingVertical: 12, gap: 12, marginBottom: 44 },
  brandTag: {
    color: colors.secondary,
    fontSize: 12,
    lineHeight: 18,
    letterSpacing: 1.8,
    marginLeft: 0,
  },
  navEyebrow: {
    color: colors.secondary,
    fontSize: 12,
    lineHeight: 18,
    letterSpacing: 1.6,
    fontWeight: '700',
    marginBottom: 16,
    paddingLeft: 16,
  },
  sidebarSpace: { flex: 1, minHeight: 32 },
  sidebarNote: {
    backgroundColor: colors.accentSoft,
    padding: 20,
    borderRadius: 20,
    gap: 12,
  },
  noteMark: {
    width: 44,
    height: 44,
    backgroundColor: colors.accent,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
  },
  noteLetter: {
    color: colors.primary,
    fontSize: 22,
    lineHeight: 28,
    fontWeight: '700',
  },
  noteTitle: {
    color: colors.text,
    fontSize: 18,
    lineHeight: 26,
    fontWeight: '700',
    letterSpacing: -0.4,
  },
  noteCopy: { color: colors.secondary, fontSize: 13, lineHeight: 21 },
  sidebarFooter: {
    color: colors.secondary,
    fontSize: 12,
    lineHeight: 18,
    marginTop: 24,
    textAlign: 'center',
  },
  breadcrumb: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  breadcrumbMuted: { color: colors.secondary, fontSize: 13, lineHeight: 20 },
  breadcrumbCurrent: {
    color: colors.text,
    fontSize: 13,
    lineHeight: 20,
    fontWeight: '600',
  },
  desktopNavSelected: { backgroundColor: colors.primary },
  desktopNavLabelSelected: { color: colors.surface },
  header: {
    backgroundColor: colors.background,
    borderBottomColor: colors.border,
    borderBottomWidth: 1,
  },
  headerContent: {
    width: '100%',
    maxWidth: 600,
    alignSelf: 'center',
    minHeight: 65,
    paddingHorizontal: 21,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  brandMark: {
    height: 36,
    width: 36,
    borderRadius: 12,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandLetter: {
    fontFamily,
    color: colors.surface,
    fontSize: 21,
    lineHeight: 27,
    fontWeight: '800',
  },
  brandName: {
    fontFamily,
    color: colors.text,
    fontSize: 19,
    lineHeight: 26,
    fontWeight: '800',
  },
  accountButton: {
    minWidth: 44,
    minHeight: 44,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 22,
  },
  accountCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  icon: { width: 24, height: 24 },
  main: { flex: 1 },
  desktopHeader: { maxWidth: 1400, minHeight: 80, paddingHorizontal: 40 },
  desktopNavigation: { gap: 8 },
  desktopNavItem: {
    flex: undefined,
    flexGrow: 0,
    flexShrink: 0,
    flexBasis: 'auto',
    justifyContent: 'flex-start',
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 16,
    minHeight: 54,
    borderRadius: 16,
  },
  desktopNavLabel: { fontSize: 14, lineHeight: 22 },
  scroll: { flex: 1 },
  toast: {
    backgroundColor: colors.successBackground,
    borderColor: colors.success,
    borderWidth: 1,
    borderRadius: 10,
    padding: 14,
    marginHorizontal: 22,
    marginVertical: 8,
    maxWidth: 556,
    width: '90%',
    alignSelf: 'center',
  },
  toastText: { color: colors.success, fontSize: 14, lineHeight: 20 },
  scrollContent: { flexGrow: 1 },
  footerOverlay: { position: 'absolute', bottom: 0, left: 0, right: 0 },
  footer: {
    backgroundColor: colors.surface,
    borderTopColor: colors.border,
    borderTopWidth: 1,
  },
  navigation: {
    width: '100%',
    maxWidth: 600,
    alignSelf: 'center',
    flexDirection: 'row',
    justifyContent: 'space-around',
    paddingHorizontal: 12,
    paddingVertical: 8,
    gap: 8,
  },
  navItem: {
    flex: 1,
    minWidth: 44,
    minHeight: 52,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  navSelected: { backgroundColor: colors.primarySoft },
  navLabel: {
    fontFamily,
    color: colors.placeholder,
    fontSize: 12,
    lineHeight: 18,
    fontWeight: '500',
  },
  navLabelSelected: { color: colors.primary, fontWeight: '600' },
});
