import { LinearGradient } from 'expo-linear-gradient';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { useColors } from '@/hooks/useColors';

type WelcomeAction = {
  label: string;
  variant?: 'primary' | 'secondary';
  onPress: () => void;
  testID?: string;
};

function BrandMark() {
  return (
    <View style={styles.markShell}>
      <View style={styles.linkLeft} />
      <View style={styles.linkRight} />
    </View>
  );
}

function ActionButton({ label, variant = 'primary', onPress, testID }: WelcomeAction) {
  const colors = useColors();
  const isPrimary = variant === 'primary';

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={() => {
        void Haptics.selectionAsync();
        onPress();
      }}
      style={({ pressed }) => [
        styles.actionButton,
        {
          backgroundColor: isPrimary ? colors.primary : colors.card,
          borderColor: isPrimary ? colors.primary : colors.border,
          opacity: pressed ? 0.78 : 1,
          transform: [{ scale: pressed ? 0.985 : 1 }],
        },
      ]}
      testID={testID ?? `${label.toLowerCase().replace(' ', '-')}-button`}
    >
      <Text style={[styles.actionLabel, { color: isPrimary ? colors.primaryForeground : colors.foreground }]}>
        {label}
      </Text>
    </Pressable>
  );
}

export default function BrandedWelcomeScreen({ actions }: { actions: WelcomeAction[] }) {
  const colors = useColors();
  const insets = useSafeAreaInsets();

  return (
    <LinearGradient
      colors={['#f1fbf5', colors.background, '#e4f6ec']}
      locations={[0, 0.54, 1]}
      style={[styles.screen, { paddingTop: insets.top + 28, paddingBottom: insets.bottom + 22 }]}
    >
      <View style={styles.orbTop} />
      <View style={styles.orbBottom} />
      <View style={styles.topBar}>
        <Text style={[styles.topBrand, { color: colors.foreground }]}>
          Job<Text style={{ color: colors.primary }}>Connect</Text>
        </Text>
      </View>
      <View style={styles.content}>
        <View style={styles.brandBlock}>
          <BrandMark />
          <Text style={[styles.wordmark, { color: colors.foreground }]}>
            Job<Text style={{ color: colors.primary }}>Connect</Text>
          </Text>
        </View>
        <View style={styles.actions}>
          {actions.map(action => <ActionButton key={action.label} {...action} />)}
        </View>
      </View>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, overflow: 'hidden' },
  content: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 28 },
  topBar: { alignItems: 'center', paddingHorizontal: 24 },
  topBrand: { fontFamily: 'Inter_700Bold', fontSize: 18, letterSpacing: -0.4 },
  brandBlock: { alignItems: 'center', marginBottom: 58 },
  markShell: {
    width: 92, height: 92, borderRadius: 30, marginBottom: 22,
    backgroundColor: '#164d35', shadowColor: '#164d35', shadowOpacity: 0.18,
    shadowRadius: 18, shadowOffset: { width: 0, height: 9 }, elevation: 6,
    alignItems: 'center', justifyContent: 'center',
  },
  linkLeft: {
    position: 'absolute', width: 34, height: 52, borderWidth: 9,
    borderColor: '#ffffff', borderRadius: 17,
    transform: [{ rotate: '45deg' }, { translateX: -9 }],
  },
  linkRight: {
    position: 'absolute', width: 34, height: 52, borderWidth: 9,
    borderColor: '#63d39b', borderRadius: 17,
    transform: [{ rotate: '45deg' }, { translateX: 9 }],
  },
  wordmark: { fontFamily: 'Inter_700Bold', fontSize: 34, letterSpacing: -1.2 },
  actions: { width: '100%', maxWidth: 360, gap: 12, alignItems: 'center' },
  actionButton: {
    width: '100%', minHeight: 58, borderRadius: 18, borderWidth: 1,
    alignItems: 'center', justifyContent: 'center', shadowColor: '#164d35',
    shadowOpacity: 0.07, shadowRadius: 10, shadowOffset: { width: 0, height: 5 }, elevation: 2,
  },
  actionLabel: { fontFamily: 'Inter_600SemiBold', fontSize: 16, letterSpacing: 0.2 },
  orbTop: {
    position: 'absolute', width: 260, height: 260, borderRadius: 130,
    backgroundColor: 'rgba(99, 211, 155, 0.18)', top: -160, right: -92,
  },
  orbBottom: {
    position: 'absolute', width: 220, height: 220, borderRadius: 110,
    backgroundColor: 'rgba(35, 139, 91, 0.08)', bottom: -138, left: -108,
  },
});
