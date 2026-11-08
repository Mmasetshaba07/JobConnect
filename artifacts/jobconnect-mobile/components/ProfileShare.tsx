import { Feather } from '@expo/vector-icons';
import { useState, useSyncExternalStore } from 'react';
import { Modal, Platform, Pressable, Share, Text, View, ScrollView } from 'react-native';
import * as Linking from 'expo-linking';
import * as Clipboard from 'expo-clipboard';
import { useColors } from '@/hooks/useColors';
import { getCurrentUser, getPublicMembers, subscribeToAccount } from '@/lib/accountStore';
import { currentMemberId, sendMessage } from '@/lib/messageStore';

export function ProfileShare({ member, name }: { member: string; name: string }) {
  "use no memo";
  const colors = useColors();
  useSyncExternalStore(subscribeToAccount, getCurrentUser, getCurrentUser);
  const [open, setOpen] = useState(false);
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const url = Platform.OS === 'web' && typeof window !== 'undefined'
    ? `${window.location.origin}/member-profile?member=${encodeURIComponent(member)}`
    : Linking.createURL('member-profile', { queryParams: { member } });
  const recipients = getPublicMembers().filter(account => account.id !== currentMemberId());
  return <>
    <Pressable accessibilityRole="button" accessibilityLabel="Share profile" onPress={() => { setNotice(''); setOpen(true); }} style={{ padding: 14, borderRadius: 14, borderWidth: 1, borderColor: colors.border, flexDirection: 'row', gap: 8, justifyContent: 'center' }}>
      <Feather name="share-2" color={colors.primary} size={18} /><Text style={{ color: colors.foreground }}>Share profile</Text>
    </Pressable>
    <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
      <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,.35)', justifyContent: 'center', padding: 24 }}>
        <View style={{ backgroundColor: colors.card, borderRadius: 20, padding: 20, gap: 18, maxHeight: '85%' }}>
          <Text style={{ color: colors.foreground, fontSize: 20, fontFamily: 'Inter_600SemiBold' }}>Share {name}'s profile</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Share profile outside JobConnect" onPress={() => void Share.share({ message: `${name}'s JobConnect profile: ${url}`, url }).catch(() => setNotice('Sharing is unavailable. Try Copy link.'))}>
            <Text style={{ color: colors.primary }}>Share link</Text>
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="Copy profile link" onPress={() => void Clipboard.setStringAsync(url).then(ok => setNotice(ok ? 'Profile link copied.' : 'Select and copy the link below.')).catch(() => setNotice('Select and copy the link below.'))}>
            <Text style={{ color: colors.primary }}>Copy link</Text>
          </Pressable>
          <Text selectable style={{ color: colors.mutedForeground, fontSize: 12 }}>{url}</Text>
          <Text style={{ color: colors.foreground }}>Send to a user</Text>
          <ScrollView contentContainerStyle={{ gap: 16 }}>
            {recipients.map(recipient => <Pressable key={recipient.id} accessibilityRole="button" accessibilityLabel={`Share profile with ${recipient.name}`} disabled={busy} onPress={async () => {
              setBusy(true);
              try { await sendMessage(recipient.id, { text: '', profile: { id: member, name } }); setNotice(`Profile shared with ${recipient.name}.`); }
              catch (error) { setNotice(error instanceof Error ? error.message : 'Could not share profile.'); }
              finally { setBusy(false); }
            }}><Text style={{ color: colors.primary }}>{recipient.name} · @{recipient.username}</Text></Pressable>)}
            {!recipients.length ? <Text style={{ color: colors.mutedForeground }}>No other accounts on this device yet. You can share the link instead.</Text> : null}
          </ScrollView>
          {!!notice && <Text style={{ color: colors.primary }}>{notice}</Text>}
          <Pressable accessibilityRole="button" accessibilityLabel="Close profile sharing" onPress={() => setOpen(false)}><Text style={{ color: colors.primary }}>Close</Text></Pressable>
        </View>
      </View>
    </Modal>
  </>;
}
