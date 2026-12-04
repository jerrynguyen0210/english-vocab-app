import { KeyboardScrollView } from '@/components/keyboard-scroll-view';
import { Image } from 'expo-image';
import {
  Animated,
  KeyboardAvoidingView,
  Platform,
  type ScrollView,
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
  const desktop = Platform.OS === 'web' && width >= 900;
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
            accessible={false}
          />
          <ThemedText
            style={[
              styles.navLabel,
              desktop && styles.desktopNavLabel,
              label === selected && styles.navLabelSelected,
            ]}
          >
            {label}
          </ThemedText>
        </NavigationLink>
      ))}
    </>
  );

  return (
    <KeyboardAvoidingView
      style={styles.page}
      behavior="padding"
      enabled={Platform.OS === 'ios'}
    >
      <SafeAreaView style={styles.page} edges={['top', 'left', 'right']}>
        {Platform.OS === 'web' && (
          <a className="skip-link" href="#main-content">
            Skip to learning content
          </a>
        )}
        <View style={styles.header}>
          <View style={[styles.headerContent, desktop && styles.desktopHeader]}>
            <View
              style={styles.brand}
              accessible
              accessibilityLabel="WordRecall"
            >
              <View style={styles.brandMark}>
                <ThemedText style={styles.brandLetter}>W</ThemedText>
              </View>
              <ThemedText style={styles.brandName}>WordRecall</ThemedText>
            </View>
            {desktop && (
              <View
                role="navigation"
                accessibilityLabel="Main navigation"
                style={styles.desktopNavigation}
              >
                {navigationItems}
              </View>
            )}
            {!desktop && (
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
            )}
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
      </SafeAreaView>
    </KeyboardAvoidingView>
  );
}
const fontFamily = Platform.select({
  web: 'Arial, sans-serif',
  default: undefined,
});
const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.background },
  header: {
    backgroundColor: colors.surface,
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
    borderRadius: 11,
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
  desktopHeader: { maxWidth: 1160, minHeight: 88, paddingHorizontal: 32 },
  desktopNavigation: { flexDirection: 'row', gap: 8 },
  desktopNavItem: {
    flex: undefined,
    flexGrow: 0,
    flexShrink: 0,
    flexBasis: 'auto',
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 16,
    minHeight: 48,
  },
  desktopNavLabel: { fontSize: 14, lineHeight: 20 },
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
