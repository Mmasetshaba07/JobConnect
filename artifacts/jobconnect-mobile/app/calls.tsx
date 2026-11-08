import { useState, useSyncExternalStore } from 'react';
import { router } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useColors } from '@/hooks/useColors';
import { useCalling } from '@/components/calling/CallingContext';
import { getCurrentUser, subscribeToAccount } from '@/lib/accountStore';

export default function CallsScreen() {
  'use no memo';
  const colors = useColors(), insets = useSafeAreaInsets(), calling = useCalling();
  const user = useSyncExternalStore(subscribeToAccount, getCurrentUser, getCurrentUser);
  const [password, setPassword] = useState('');
  return <ScrollView style={{ flex: 1, backgroundColor: colors.background }} contentContainerStyle={{ padding: 20, paddingTop: insets.top + 20, paddingBottom: insets.bottom + 24 }}>
    <View style={styles.header}>
      <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={() => router.back()} style={styles.icon}><Feather name="arrow-left" size={23} color={colors.foreground} /></Pressable>
      <Text style={[styles.title, { color: colors.foreground }]}>Calls</Text>
    </View>
    {!calling.supported ? <Text style={[styles.body, { color: colors.foreground }]}>Live calls require a supported browser with microphone access. Use the browser phone preview. Native calling is not available in standard Expo Go and needs a custom mobile build.</Text>
      : !user ? <>
        <Text style={[styles.body, { color: colors.foreground }]}>Log in before connecting your calling account.</Text>
        <Pressable accessibilityRole="button" onPress={() => router.push('/auth')} style={[styles.button, { backgroundColor: colors.primary }]}><Text style={styles.buttonText}>Log in</Text></Pressable>
      </> : !calling.connected ? <View style={[styles.panel, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <Text style={[styles.subtitle, { color: colors.foreground }]}>Connect as @{user.username}</Text>
        <Text style={[styles.body, { color: colors.mutedForeground }]}>Your first connection creates a shared calling profile using this account’s name, contact and password. Passwords on the calling server are securely hashed. Only your name and username appear to other online members.</Text>
        <Text style={[styles.label, { color: colors.foreground }]}>Calling password (only if different)</Text>
        <TextInput secureTextEntry autoCapitalize="none" autoComplete="current-password" accessibilityLabel="Calling password (only if different)" value={password} onChangeText={setPassword} placeholder="Uses your current account password" placeholderTextColor={colors.mutedForeground} style={[styles.input, { color: colors.foreground, borderColor: colors.border }]} />
        <Pressable accessibilityRole="button" accessibilityLabel="Connect calling" disabled={calling.busy} onPress={() => { void calling.connect(password).then(() => setPassword('')); }} style={[styles.button, { backgroundColor: colors.primary, opacity: calling.busy ? 0.6 : 1 }]}>
          <Text style={styles.buttonText}>{calling.busy ? 'Connecting…' : 'Connect calling'}</Text>
        </Pressable>
      </View> : <>
        <View style={[styles.panel, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Text style={[styles.subtitle, { color: colors.primary }]}>Connected · @{user.username}</Text>
          <Text style={[styles.body, { color: colors.mutedForeground }]}>You can receive calls while JobConnect stays open. Both people must connect calling. Calls and video are sent directly between browsers, not recorded by JobConnect.</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Disconnect calling" onPress={calling.disconnect} style={[styles.outline, { borderColor: colors.border }]}><Text style={{ color: colors.foreground, fontFamily: 'Inter_600SemiBold' }}>Disconnect</Text></Pressable>
        </View>
        <Text style={[styles.subtitle, { color: colors.foreground, marginVertical: 18 }]}>Online members</Text>
        {calling.members.length === 0 ? <Text style={[styles.body, { color: colors.mutedForeground }]}>No other members are connected yet. Ask another person to log in and connect calling on their device.</Text> : calling.members.map(member => <View key={member.id} style={[styles.member, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.label, { color: colors.foreground }]}>{member.name}</Text>
            <Text style={[styles.body, { color: colors.primary }]}>@{member.username} · Online</Text>
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel={`Voice call ${member.username}`} disabled={!!calling.call || calling.busy} onPress={() => void calling.start(member, 'voice')} style={[styles.icon, { opacity: calling.call || calling.busy ? 0.4 : 1 }]}><Feather name="phone" size={22} color={colors.primary} /></Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel={`Video call ${member.username}`} disabled={!!calling.call || calling.busy} onPress={() => void calling.start(member, 'video')} style={[styles.icon, { opacity: calling.call || calling.busy ? 0.4 : 1 }]}><Feather name="video" size={22} color={colors.primary} /></Pressable>
        </View>)}
      </>}
    {!!calling.error && <Text accessibilityLiveRegion="polite" style={[styles.body, { color: colors.foreground, marginTop: 16 }]}>{calling.error}</Text>}
    {calling.supported && <Text style={[styles.body, { color: colors.mutedForeground, marginTop: 24 }]}>Direct calls use public network discovery (STUN). Some mobile or company networks block direct connections and need a relay service. If a call cannot connect, you’ll see an error rather than a pretend connection.</Text>}
  </ScrollView>;
}
const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 22 },
  title: { fontFamily: 'Inter_700Bold', fontSize: 28 },
  subtitle: { fontFamily: 'Inter_600SemiBold', fontSize: 18 },
  body: { fontFamily: 'Inter_400Regular', fontSize: 14, lineHeight: 22 },
  label: { fontFamily: 'Inter_600SemiBold', fontSize: 15 },
  panel: { borderWidth: 1, borderRadius: 18, padding: 18, gap: 14 },
  input: { borderWidth: 1, borderRadius: 12, minHeight: 48, paddingHorizontal: 12, fontFamily: 'Inter_400Regular' },
  button: { minHeight: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 12, padding: 12 },
  buttonText: { color: 'white', fontFamily: 'Inter_600SemiBold', fontSize: 15 },
  outline: { minHeight: 44, borderWidth: 1, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  icon: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  member: { borderWidth: 1, borderRadius: 16, padding: 14, flexDirection: 'row', alignItems: 'center', marginBottom: 12 },
});
