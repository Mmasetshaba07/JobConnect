import { Feather } from '@expo/vector-icons';
import { Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useState, useSyncExternalStore } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAppTheme, useColors } from '@/hooks/useColors';
import { logoutAccount } from '@/lib/accountStore';
import { ProfileAccountMenu } from '@/components/ProfileAccountMenu';
import { LogoutConfirmation } from '@/components/LogoutConfirmation';
import {
  getManagedAccounts,
  getPostVersion,
  getSavedPosts,
  setAccountAction,
  subscribeToPosts,
  applyPostAction,
} from '@/lib/postStore';

export default function SettingsScreen() {
  "use no memo";
  const colors = useColors();
  const { mode, setMode } = useAppTheme();
  const [appearanceBusy, setAppearanceBusy] = useState(false);
  const [confirmLogout, setConfirmLogout] = useState(false);
  const insets = useSafeAreaInsets();
  const [feedback, setFeedback] = useState('');
  const [accountAction, setAccountAction] = useState<'deactivate' | 'delete'>();
  const [section, setSection] = useState<'saved' | 'blocked' | 'muted'>();
  const handleSetting = (label: string) => {
    setFeedback(`${label} selected.`);
  };
  useSyncExternalStore(subscribeToPosts, getPostVersion, getPostVersion);

  if (section) {
    return (
      <ManagedSection
        colors={colors}
        section={section}
        onBack={() => setSection(undefined)}
      />
    );
  }

  return (
    <View
      style={[
        styles.screen,
        {
          backgroundColor: colors.background,
          paddingTop: insets.top + 16,
          paddingBottom: insets.bottom + 20,
        },
      ]}
    >
      <View style={styles.header}>
        <Pressable
          accessibilityLabel="Go back"
          accessibilityRole="button"
          hitSlop={10}
          onPress={() => router.back()}
        >
          <Feather name="arrow-left" size={22} color={colors.foreground} />
        </Pressable>
        <Text style={[styles.brand, { color: colors.foreground }]}>
          Job<Text style={{ color: colors.primary }}>Connect</Text>
        </Text>
        <View style={styles.spacer} />
      </View>

      <Text style={[styles.title, { color: colors.foreground }]}>Settings</Text>

      <ScrollView
        contentContainerStyle={styles.options}
        showsVerticalScrollIndicator={false}
      >
        <SettingsOption
          colors={colors}
          icon="lock"
          label="Password"
          onPress={() => router.push('/change-password')}
        />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 14 }}>
          <Feather name={mode === 'dark' ? 'moon' : 'sun'} size={20} color={colors.primary} />
          <Text style={{ flex: 1, color: colors.foreground, fontFamily: 'Inter_500Medium', fontSize: 15 }}>Dark mode</Text>
          <Switch accessibilityLabel="Dark mode" value={mode === 'dark'} disabled={appearanceBusy} trackColor={{ false: colors.border, true: colors.primary }} onValueChange={async enabled => {
            setAppearanceBusy(true);
            try { await setMode(enabled ? 'dark' : 'light'); setFeedback(''); }
            catch { setFeedback('Could not save appearance. Please try again.'); }
            finally { setAppearanceBusy(false); }
          }} />
        </View>
        <SettingsOption colors={colors} icon="bookmark" label="Saved Posts" onPress={() => setSection('saved')} />
        <SettingsOption colors={colors} icon="slash" label="Blocked" onPress={() => setSection('blocked')} />
        <SettingsOption colors={colors} icon="volume-x" label="Muted Accounts" onPress={() => setSection('muted')} />
        <SettingsOption colors={colors} icon="help-circle" label="Help" onPress={() => handleSetting('Help')} />
        <SettingsOption colors={colors} icon="shield" label="Privacy Centre" onPress={() => handleSetting('Privacy Centre')} />
        <SettingsOption colors={colors} icon="check-circle" label="Account Status" onPress={() => handleSetting('Account Status')} />
        <SettingsOption colors={colors} icon="info" label="About" onPress={() => handleSetting('About')} />
        <SettingsOption colors={colors} icon="user-minus" label="Deactivate Account" destructive onPress={() => setAccountAction('deactivate')} />
        <SettingsOption colors={colors} icon="trash-2" label="Delete Account" destructive onPress={() => setAccountAction('delete')} />
        <SettingsOption
          colors={colors}
          destructive
          icon="log-out"
          label="Log Out"
          onPress={() => setConfirmLogout(true)}
        />
        {feedback ? (
          <Text style={[styles.feedback, { color: colors.primary }]}>{feedback}</Text>
        ) : null}
      </ScrollView>
      {accountAction && <ProfileAccountMenu key={accountAction} initialAction={accountAction} onClose={() => setAccountAction(undefined)} />}
      <LogoutConfirmation
        visible={confirmLogout}
        onCancel={() => setConfirmLogout(false)}
        onConfirm={() => {
          setConfirmLogout(false);
          logoutAccount();
          router.replace('/');
        }}
      />
    </View>
  );
}

function ManagedSection({
  colors,
  section,
  onBack,
}: {
  colors: ReturnType<typeof useColors>;
  section: 'saved' | 'blocked' | 'muted';
  onBack: () => void;
}) {
  "use no memo";
  const savedPosts = section === 'saved' ? getSavedPosts() : [];
  const managedAccounts =
    section === 'blocked'
      ? getManagedAccounts('blocked')
      : section === 'muted'
        ? getManagedAccounts('muted')
        : [];
  const title =
    section === 'saved'
      ? 'Saved Posts'
      : section === 'blocked'
        ? 'Blocked'
        : 'Muted Accounts';
  const emptyMessage =
    section === 'saved'
      ? 'Posts you save will appear here.'
      : section === 'blocked'
        ? 'Accounts you block will appear here.'
        : 'Accounts you mute will appear here.';

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <View style={[styles.header, { paddingTop: 16 }]}>
        <Pressable
          accessibilityLabel="Back to settings"
          accessibilityRole="button"
          hitSlop={10}
          onPress={onBack}
        >
          <Feather name="arrow-left" size={22} color={colors.foreground} />
        </Pressable>
        <Text style={[styles.brand, { color: colors.foreground }]}>
          Job<Text style={{ color: colors.primary }}>Connect</Text>
        </Text>
        <View style={styles.spacer} />
      </View>
      <Text style={[styles.title, { color: colors.foreground }]}>{title}</Text>
      {section === 'saved' ? (
        savedPosts.length ? (
          <ScrollView contentContainerStyle={styles.managedList}>
            {savedPosts.map((post) => (
              <View
                key={post.id}
                style={[
                  styles.managedCard,
                  { backgroundColor: colors.card, borderColor: colors.border },
                ]}
              >
                <Text style={[styles.managedAuthor, { color: colors.primary }]}>
                  {post.author}
                </Text>
                <Text style={[styles.managedBody, { color: colors.foreground }]}>
                  {post.body}
                </Text>
                <Text style={[styles.managedTime, { color: colors.mutedForeground }]}>
                  {post.posted}
                </Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Unsave post by ${post.author}`}
                  onPress={() => applyPostAction(post.id, 'save')}
                  style={styles.manageButton}
                >
                  <Text style={{ color: colors.primary }}>Unsave</Text>
                </Pressable>
              </View>
            ))}
          </ScrollView>
        ) : (
          <Text style={[styles.emptyMessage, { color: colors.mutedForeground }]}>
            {emptyMessage}
          </Text>
        )
      ) : managedAccounts.length ? (
        <View style={styles.managedList}>
          {managedAccounts.map((account) => (
            <View
              key={account}
              style={[
                styles.managedRow,
                { backgroundColor: colors.card, borderColor: colors.border },
              ]}
            >
              <Text style={[styles.managedAuthor, { color: colors.foreground }]}>
                {account}
              </Text>
              <Pressable
                accessibilityLabel={`${section === 'blocked' ? 'Unblock' : 'Unmute'} ${account}`}
                accessibilityRole="button"
                onPress={() =>
                  setAccountAction(
                    account,
                    section === 'blocked' ? 'blocked' : 'muted',
                    false,
                  )
                }
                style={({ pressed }) => [
                  styles.manageButton,
                  { backgroundColor: colors.secondary, opacity: pressed ? 0.7 : 1 },
                ]}
              >
                <Text style={[styles.manageButtonLabel, { color: colors.primary }]}>
                  {section === 'blocked' ? 'Unblock' : 'Unmute'}
                </Text>
              </Pressable>
            </View>
          ))}
        </View>
      ) : (
        <Text style={[styles.emptyMessage, { color: colors.mutedForeground }]}>
          {emptyMessage}
        </Text>
      )}
    </View>
  );
}

function SettingsOption({
  colors,
  icon,
  label,
  onPress,
  destructive = false,
}: {
  colors: ReturnType<typeof useColors>;
  icon: React.ComponentProps<typeof Feather>['name'];
  label: string;
  onPress?: () => void;
  destructive?: boolean;
}) {
  return (
    <Pressable
      accessibilityLabel={label}
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [
        styles.option,
        {
          backgroundColor: colors.card,
          borderColor: colors.border,
          opacity: pressed ? 0.7 : 1,
        },
      ]}
    >
      <View style={styles.optionLeft}>
        <Feather
          name={icon}
          size={18}
          color={destructive ? colors.destructive : colors.primary}
        />
        <Text
          style={[
            styles.optionLabel,
            { color: destructive ? colors.destructive : colors.foreground },
          ]}
        >
          {label}
        </Text>
      </View>
      {!destructive ? (
        <Feather name="chevron-right" size={18} color={colors.mutedForeground} />
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    paddingHorizontal: 20,
  },
  header: {
    minHeight: 34,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  brand: {
    fontFamily: 'Inter_700Bold',
    fontSize: 18,
    letterSpacing: -0.4,
  },
  spacer: {
    width: 22,
  },
  title: {
    fontFamily: 'Inter_700Bold',
    fontSize: 30,
    letterSpacing: -0.8,
    marginTop: 44,
  },
  subtitle: {
    fontFamily: 'Inter_400Regular',
    fontSize: 14,
    lineHeight: 20,
    marginTop: 8,
  },
  options: {
    gap: 12,
    marginTop: 28,
    paddingBottom: 30,
  },
  option: {
    minHeight: 56,
    borderRadius: 17,
    borderWidth: 1,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  optionLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  optionLabel: {
    fontFamily: 'Inter_500Medium',
    fontSize: 14,
  },
  feedback: {
    fontFamily: 'Inter_500Medium',
    fontSize: 13,
    textAlign: 'center',
    marginTop: 2,
  },
  managedList: {
    gap: 12,
    paddingTop: 28,
    paddingBottom: 30,
  },
  managedCard: {
    borderRadius: 17,
    borderWidth: 1,
    padding: 16,
  },
  managedRow: {
    minHeight: 60,
    borderRadius: 17,
    borderWidth: 1,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  managedAuthor: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 14,
  },
  managedBody: {
    fontFamily: 'Inter_400Regular',
    fontSize: 13,
    lineHeight: 19,
    marginTop: 8,
  },
  managedTime: {
    fontFamily: 'Inter_400Regular',
    fontSize: 11,
    marginTop: 9,
  },
  manageButton: {
    minHeight: 36,
    borderRadius: 11,
    paddingHorizontal: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  manageButtonLabel: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 12,
  },
  emptyMessage: {
    fontFamily: 'Inter_400Regular',
    fontSize: 14,
    lineHeight: 21,
    marginTop: 28,
  },
});