import { Feather } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Image, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import * as Clipboard from 'expo-clipboard';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { KeyboardAwareScrollViewCompat } from '@/components/KeyboardAwareScrollViewCompat';
import { useColors } from '@/hooks/useColors';
import { VoiceNotePlayback, VoiceNoteRecorder } from '@/components/VoiceNotes';
import { getCurrentUser, getProfileId, getPublicAccount, getPublicMembers, subscribeToAccount } from '@/lib/accountStore';
import { Message, conversation, conversationPeers, currentMemberId, getMessageVersion, loadMessages, messagePreview, seedExampleConversation, sendMessage, subscribeToMessages, updateMessage } from '@/lib/messageStore';

type Thread = {
  id: string;
  name: string;
  initials: string;
  role: string;
  preview: string;
  messages: string[];
};

const THREADS: Thread[] = [
  {
    id: '1',
    name: 'Thando M.',
    initials: 'TM',
    role: 'Event opportunity',
    preview: 'Are you available this weekend?',
    messages: [
      'Hi, I saw your profile and think you may be a good fit for our event support role.',
      'Are you available this weekend?',
    ],
  },
  {
    id: '2',
    name: 'Lerato K.',
    initials: 'LK',
    role: 'Garden helper',
    preview: 'Thank you for reaching out.',
    messages: [
      'Hello! I would like to learn more about your availability.',
      'Thank you for reaching out.',
    ],
  },
];

export default function InboxScreen() {
  "use no memo";
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { member } = useLocalSearchParams<{ member?: string }>();
  const [selectedId, setSelectedId] = useState<string | null>(member ?? null);
  const [draft, setDraft] = useState('');
  const [attachedPicture, setAttachedPicture] = useState<string>();
  const [notice, setNotice] = useState('');
  const [menuMessage, setMenuMessage] = useState<Message>();
  const [editing, setEditing] = useState<string>();
  const [replying, setReplying] = useState<string>();
  const [forwarding, setForwarding] = useState<Message>();
  const [removal, setRemoval] = useState<'delete-all' | 'unsend'>();
  const [busy, setBusy] = useState(false);
  const account = useSyncExternalStore(subscribeToAccount, getCurrentUser, getCurrentUser);
  useSyncExternalStore(subscribeToMessages, getMessageVersion, getMessageVersion);
  const me = currentMemberId();
  const previousAccount = useRef(account?.publicId);
  useEffect(() => {
    if (previousAccount.current === account?.publicId) return;
    previousAccount.current = account?.publicId;
    setSelectedId(null); setDraft(''); setAttachedPicture(undefined); setEditing(undefined); setReplying(undefined);
    setMenuMessage(undefined); setForwarding(undefined); setRemoval(undefined); setNotice('');
  }, [account?.publicId]);
  const peers = [...new Set([...THREADS.map(thread => getProfileId(undefined, thread.name)), ...getPublicMembers().map(user => user.id), ...conversationPeers(), ...(member ? [member] : [])])].filter(id => id !== me);
  const threads: Thread[] = peers.map(id => {
    const person = getPublicAccount(id);
    const example = THREADS.find(thread => getProfileId(undefined, thread.name) === id);
    const name = person?.name ?? (id.startsWith('sample:') ? id.slice(7) : 'Unavailable account');
    const history = conversation(id);
    return { id, name, initials: name.slice(0, 2).toUpperCase(), role: person ? `@${person.username}` : 'Conversation on this device',
      preview: history.length ? messagePreview(history[history.length - 1]) : example?.preview ?? 'Start a conversation', messages: example?.messages ?? [] };
  });
  const selectedThread = threads.find(thread => thread.id === selectedId);
  const messages = selectedId ? conversation(selectedId) : [];
  const resetComposer = () => { setDraft(''); setAttachedPicture(undefined); setEditing(undefined); setReplying(undefined); setNotice(''); };
  useEffect(() => { void loadMessages().catch(() => setNotice('Could not load conversation history.')); }, []);
  useEffect(() => {
    if (account && selectedThread?.id.startsWith('sample:')) void seedExampleConversation(selectedThread.id, selectedThread.messages).catch(() => setNotice('Could not load this example conversation.'));
  }, [selectedId, account?.publicId]);
  const handleSend = async () => {
    if (!draft.trim() && !attachedPicture) {
      return;
    }

    if (!selectedId) return;
    setBusy(true);
    try {
      if (editing) await updateMessage(editing, 'edit', draft);
      else await sendMessage(selectedId, { text: draft.trim(), pictureUri: attachedPicture, replyTo: replying });
      resetComposer();
    } catch (error) { setNotice(error instanceof Error ? error.message : 'Message could not be saved.'); }
    finally { setBusy(false); }
  };
  const saveVoice = async (uri: string, duration: number) => {
    if (!selectedId) return;
    setBusy(true);
    try {
      // Browser blob URLs die on reload. Save their recording data on this device.
      let voiceUri = uri;
      if (Platform.OS === 'web' && uri.startsWith('blob:')) {
        const blob = await (await fetch(uri)).blob();
        if (blob.size > 4 * 1024 * 1024) throw new Error('This recording is too large. Please send a shorter voice note.');
        voiceUri = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result)); reader.onerror = () => reject(new Error('Could not save the recording.'));
          reader.readAsDataURL(blob);
        });
      }
      if (getCurrentUser()?.publicId !== account?.publicId) throw new Error('The signed-in account changed. Please record again.');
      await sendMessage(selectedId, { text: '', voiceUri, voiceDuration: duration, replyTo: replying });
      setReplying(undefined); setNotice('');
    } catch (error) { setNotice(error instanceof Error ? error.message : 'Could not save voice note.'); }
    finally { setBusy(false); }
  };

  const handlePicture = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      allowsEditing: false,
      mediaTypes: ['images'],
      quality: 0.8,
    });

    if (!result.canceled && result.assets[0]) {
      setAttachedPicture(result.assets[0].uri);
      setNotice('Picture attached. Add a message or tap Send.');
    }
  };

  return (
    <KeyboardAwareScrollViewCompat
      bottomOffset={40}
      contentContainerStyle={[
        styles.content,
        { paddingTop: insets.top + 16, paddingBottom: insets.bottom + 28 },
      ]}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.topRow}>
        <Pressable
          accessibilityLabel="Go back"
          accessibilityRole="button"
          hitSlop={10}
          onPress={() => router.back()}
          style={({ pressed }) => ({ opacity: pressed ? 0.55 : 1 })}
        >
          <Feather name="arrow-left" size={22} color={colors.foreground} />
        </Pressable>
        <Text style={[styles.brand, { color: colors.foreground }]}>
          Job<Text style={{ color: colors.primary }}>Connect</Text>
        </Text>
        <View style={styles.iconSpacer} />
      </View>

      <Text style={[styles.title, { color: colors.foreground }]}>Inbox</Text>
      {!account && <Pressable accessibilityRole="button" onPress={() => router.push('/auth')}><Text style={{ color: colors.primary }}>Log in to send messages</Text></Pressable>}
      {!selectedThread ? (
        <View style={styles.threadList}>
          {threads.map((thread) => (
            <View
              key={thread.id}
              style={[
                styles.thread,
                {
                  backgroundColor: colors.card,
                  borderColor: colors.border,
                },
              ]}
            >
              <View style={[styles.avatar, { backgroundColor: colors.accent }]}>
                <Text style={[styles.avatarText, { color: colors.accentForeground }]}>
                  {thread.initials}
                </Text>
              </View>
              <View style={styles.threadCopy}>
                <Pressable accessibilityRole="button" accessibilityLabel={`View ${thread.name}'s profile`} onPress={(event) => {
                  event.stopPropagation();
                  router.push({ pathname: '/member-profile', params: { member: thread.id } });
                }}>
                  <Text style={[styles.threadName, { color: colors.foreground }]}>{thread.name}</Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Open conversation with ${thread.name}`}
                  onPress={() => {
                    setSelectedId(thread.id);
                    resetComposer();
                  }}
                  style={{ flexDirection: 'row', alignItems: 'center', minHeight: 44 }}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.threadRole, { color: colors.primary }]}>{thread.role}</Text>
                    <Text style={[styles.preview, { color: colors.mutedForeground }]}>{thread.preview}</Text>
                  </View>
                  <Feather name="chevron-right" size={18} color={colors.mutedForeground} />
                </Pressable>
              </View>
            </View>
          ))}
        </View>
      ) : (
        <View style={styles.conversation}>
          <View style={styles.conversationHeader}>
            <Pressable
              accessibilityLabel="Back to inbox conversations"
              accessibilityRole="button"
              onPress={() => { setSelectedId(null); resetComposer(); }}
              style={styles.backConversation}
            >
              <Feather name="chevron-left" size={18} color={colors.primary} />
            </Pressable>
            <Pressable style={{ flex: 1 }} accessibilityRole="button" accessibilityLabel={`View ${selectedThread.name}'s profile`} onPress={() => router.push({ pathname: '/member-profile', params: { member: selectedThread.id } })}>
              <Text style={[styles.conversationName, { color: colors.foreground }]}>{selectedThread.name}</Text>
            </Pressable>
          </View>
          <View style={styles.messages}>
            {messages.map(message => (
              <Pressable key={message.id} accessible={false} accessibilityLabel={`Message: ${messagePreview(message)}`} accessibilityHint="Long press for message options" onLongPress={() => { setMenuMessage(message); setRemoval(undefined); }} delayLongPress={400} style={[styles.messageBubble, { alignSelf: message.sender === me ? 'flex-end' : 'flex-start', backgroundColor: colors.secondary }]}>
                {message.replyTo && <Text style={{ color: colors.mutedForeground, fontSize: 11, borderLeftWidth: 2, borderLeftColor: colors.primary, paddingLeft: 8, marginBottom: 8 }}>Reply to: {messagePreview(messages.find(candidate => candidate.id === message.replyTo) ?? { ...message, text: 'Message unavailable', voiceUri: undefined, profile: undefined })}</Text>}
                {message.forwarded && <Text style={{ color: colors.mutedForeground, fontSize: 11 }}>Forwarded</Text>}
                {message.removed ? <Text style={{ color: colors.mutedForeground, fontStyle: 'italic' }}>{messagePreview(message)}</Text> : <>
                {message.pictureUri ? (
                  <Image source={{ uri: message.pictureUri }} style={styles.sentPicture} />
                ) : null}
                {message.text ? (
                  <Text selectable style={[styles.messageText, { color: colors.foreground }]}>
                    {message.text}
                  </Text>
                ) : null}
                {message.profile && <Pressable accessibilityRole="button" accessibilityLabel={`View shared profile of ${message.profile.name}`} onPress={() => router.push({ pathname: '/member-profile', params: { member: message.profile!.id } })} style={{ flexDirection: 'row', gap: 8, paddingVertical: 10 }}>
                  <Feather name="user" size={18} color={colors.primary} /><Text style={{ color: colors.primary }}>{message.profile.name}'s profile</Text>
                </Pressable>}
                {message.voiceUri ? <VoiceNotePlayback uri={message.voiceUri} duration={message.voiceDuration ?? 0} onError={setNotice} /> : null}
                </>}
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 16, marginTop: 6 }}>
                  <Text style={{ fontSize: 10, color: colors.mutedForeground }}>{new Date(message.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}{message.edited ? ' · Edited' : ''}</Text>
                  <Pressable accessibilityRole="button" accessibilityLabel="Message options" onPress={() => { setMenuMessage(message); setRemoval(undefined); }} hitSlop={8}><Feather name="more-vertical" size={14} color={colors.mutedForeground} /></Pressable>
                </View>
              </Pressable>
            ))}
          </View>

          {notice ? (
            <Text style={[styles.notice, { color: colors.primary }]}>{notice}</Text>
          ) : null}

          <View style={[styles.composer, { backgroundColor: colors.card, borderColor: colors.border }]}>
            {(editing || replying) && <View style={{ width: '100%', flexDirection: 'row', gap: 12 }}>
              <Text style={{ color: colors.primary, flex: 1 }}>{editing ? 'Editing message' : `Reply: ${messagePreview(messages.find(message => message.id === replying) ?? { id: '', sender: '', recipient: '', text: 'Message unavailable', createdAt: 0 })}`}</Text>
              <Pressable accessibilityRole="button" accessibilityLabel="Cancel reply or edit" onPress={resetComposer}><Feather name="x" color={colors.primary} size={18} /></Pressable>
            </View>}
            {attachedPicture ? (
              <View style={styles.attachmentChip}>
                <Image source={{ uri: attachedPicture }} style={styles.attachmentPreview} />
                <Pressable
                  accessibilityLabel="Remove inserted picture"
                  accessibilityRole="button"
                  hitSlop={7}
                  onPress={() => {
                    setAttachedPicture(undefined);
                    setNotice('');
                  }}
                  style={[styles.removeAttachment, { backgroundColor: colors.card }]}
                >
                  <Feather name="x" size={13} color={colors.foreground} />
                </Pressable>
              </View>
            ) : null}
            <TextInput
              onChangeText={setDraft}
              placeholder="Write a message..."
              placeholderTextColor={colors.mutedForeground}
              style={[styles.composerInput, { color: colors.foreground }]}
              value={draft}
            />
            <Pressable
              accessibilityLabel="Send message"
              accessibilityRole="button"
              disabled={busy || !account || (!draft.trim() && !attachedPicture)}
              onPress={() => void handleSend()}
              style={({ pressed }) => [
                styles.sendButton,
                {
                  backgroundColor: colors.primary,
                opacity: busy || !account || (!draft.trim() && !attachedPicture) ? 0.4 : pressed ? 0.75 : 1,
                },
              ]}
            >
              <Feather name="send" size={16} color={colors.primaryForeground} />
            </Pressable>
            <Pressable
              accessibilityLabel="Insert picture"
              accessibilityRole="button"
              disabled={busy || !!editing}
              onPress={() => void handlePicture()}
              style={({ pressed }) => [
                styles.composerAction,
                { opacity: pressed ? 0.55 : 1 },
              ]}
            >
              <Feather name="image" size={18} color={colors.primary} />
            </Pressable>
          </View>
          {account && !editing && !busy && <VoiceNoteRecorder
            key={selectedThread.id}
            onError={setNotice}
            onRecorded={saveVoice}
            onStarted={() => setNotice('')}
          />}
        </View>
      )}
      <Modal visible={!!menuMessage || !!forwarding} transparent animationType="fade" onRequestClose={() => { setMenuMessage(undefined); setForwarding(undefined); setRemoval(undefined); }}>
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,.35)', justifyContent: 'center', padding: 24 }}>
          <ScrollView style={{ backgroundColor: colors.card, borderRadius: 20, maxHeight: '85%' }} contentContainerStyle={{ padding: 20, gap: 8 }}>
            <Text style={{ color: colors.foreground, fontSize: 20, fontFamily: 'Inter_600SemiBold' }}>{forwarding ? 'Forward message to' : removal ? removal === 'unsend' ? 'Unsend this message?' : 'Delete for everyone?' : 'Message options'}</Text>
            {removal && menuMessage ? <>
              <Text style={{ color: colors.mutedForeground }}>This removes the content for both users on this device. It cannot be undone.</Text>
              <Pressable accessibilityRole="button" accessibilityLabel="Confirm message removal" disabled={busy} onPress={async () => {
                setBusy(true);
                try { await updateMessage(menuMessage.id, removal); setMenuMessage(undefined); setRemoval(undefined); }
                catch (error) { setNotice(error instanceof Error ? error.message : 'Could not remove message.'); setMenuMessage(undefined); setRemoval(undefined); }
                finally { setBusy(false); }
              }} style={{ paddingVertical: 16 }}><Text style={{ color: colors.destructive }}>Confirm</Text></Pressable>
            </> : forwarding ? threads.map(thread => <Pressable key={thread.id} accessibilityRole="button" accessibilityLabel={`Forward to ${thread.name}`} disabled={busy} style={{ paddingVertical: 12 }} onPress={async () => {
              setBusy(true);
              try {
                const actor = currentMemberId();
                if (!actor || (forwarding.sender !== actor && forwarding.recipient !== actor)) throw new Error('Sign in to the account that owns this conversation.');
                await sendMessage(thread.id, { text: forwarding.text, pictureUri: forwarding.pictureUri, voiceUri: forwarding.voiceUri, voiceDuration: forwarding.voiceDuration, profile: forwarding.profile, forwarded: true }); setNotice(`Forwarded to ${thread.name}.`);
              }
              catch (error) { setNotice(error instanceof Error ? error.message : 'Could not forward.'); }
              finally { setForwarding(undefined); setBusy(false); }
            }}><Text style={{ color: colors.primary }}>{thread.name}</Text></Pressable>) : menuMessage && ([
              ['Reply', 'corner-up-left', 'reply'], ['Forward', 'corner-up-right', 'forward'], ['Copy', 'copy', 'copy'],
              ['Edit', 'edit-2', 'edit'], ['Delete for me', 'trash', 'delete-me'], ['Delete for everyone', 'trash-2', 'delete-all'], ['Unsent', 'x-circle', 'unsend'],
            ] as const).map(([label, icon, action]) => {
              const disabled = busy || (action !== 'delete-me' && !!menuMessage.removed) ||
                (['edit', 'delete-all', 'unsend'].includes(action) && menuMessage.sender !== me) ||
                (action === 'edit' && (!menuMessage.text || !!menuMessage.profile)) || (action === 'copy' && !menuMessage.text);
              return <Pressable key={action} accessibilityRole="button" accessibilityLabel={label} disabled={disabled} style={{ flexDirection: 'row', gap: 12, paddingVertical: 12, opacity: disabled ? 0.35 : 1 }} onPress={async () => {
                const actor = currentMemberId();
                if (!actor || (menuMessage.sender !== actor && menuMessage.recipient !== actor)) { setMenuMessage(undefined); setNotice('Sign in to the account that owns this conversation.'); return; }
                if (action === 'reply') { setEditing(undefined); setReplying(menuMessage.id); setDraft(''); setMenuMessage(undefined); }
                else if (action === 'forward') { setForwarding(menuMessage); setMenuMessage(undefined); }
                else if (action === 'edit') { setDraft(menuMessage.text); setEditing(menuMessage.id); setReplying(undefined); setAttachedPicture(undefined); setMenuMessage(undefined); }
                else if (action === 'copy') {
                  try { const copied = await Clipboard.setStringAsync(menuMessage.text); setNotice(copied ? 'Message copied.' : 'Clipboard access was blocked. Select and copy the text.'); }
                  catch { setNotice('Clipboard access was blocked. Select and copy the text.'); }
                  setMenuMessage(undefined);
                } else if (action === 'delete-me') {
                  try { await updateMessage(menuMessage.id, action); } catch (error) { setNotice(error instanceof Error ? error.message : 'Could not remove message.'); }
                  setMenuMessage(undefined);
                } else setRemoval(action);
              }}><Feather name={icon} size={18} color={colors.primary} /><Text style={{ color: colors.foreground }}>{label}</Text></Pressable>;
            })}
            <Pressable accessibilityRole="button" accessibilityLabel="Close message options" onPress={() => { setMenuMessage(undefined); setForwarding(undefined); setRemoval(undefined); }} style={{ paddingVertical: 16 }}><Text style={{ color: colors.primary }}>Cancel</Text></Pressable>
          </ScrollView>
        </View>
      </Modal>
    </KeyboardAwareScrollViewCompat>
  );
}

const styles = StyleSheet.create({
  content: {
    flexGrow: 1,
    paddingHorizontal: 20,
  },
  topRow: {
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
  iconSpacer: {
    width: 22,
  },
  title: {
    fontFamily: 'Inter_700Bold',
    fontSize: 30,
    letterSpacing: -0.8,
    marginTop: 44,
  },
  threadList: {
    gap: 12,
    marginTop: 28,
  },
  thread: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 18,
    padding: 15,
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    fontFamily: 'Inter_700Bold',
    fontSize: 12,
  },
  threadCopy: {
    flex: 1,
    marginLeft: 12,
  },
  threadName: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 14,
  },
  threadRole: {
    fontFamily: 'Inter_500Medium',
    fontSize: 11,
    marginTop: 3,
  },
  preview: {
    fontFamily: 'Inter_400Regular',
    fontSize: 12,
    marginTop: 5,
  },
  conversation: {
    flex: 1,
    marginTop: 24,
  },
  conversationHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 20,
  },
  backConversation: {
    paddingVertical: 3,
  },
  conversationName: {
    flex: 1,
    fontFamily: 'Inter_600SemiBold',
    fontSize: 14,
  },
  messages: {
    gap: 10,
    minHeight: 250,
  },
  messageBubble: {
    maxWidth: '82%',
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 11,
  },
  sentBubble: {
    alignSelf: 'flex-end',
  },
  messageText: {
    fontFamily: 'Inter_400Regular',
    fontSize: 14,
    lineHeight: 20,
  },
  composer: {
    minHeight: 54,
    borderWidth: 1,
    borderRadius: 17,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    paddingLeft: 15,
    paddingRight: 7,
    marginTop: 24,
    gap: 4,
  },
  composerInput: {
    flex: 1,
    fontFamily: 'Inter_400Regular',
    fontSize: 14,
    minHeight: 44,
  },
  sendButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  composerAction: {
    width: 34,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  attachmentChip: {
    width: 42,
    height: 42,
    borderRadius: 7,
    position: 'relative',
  },
  attachmentPreview: {
    width: 42,
    height: 42,
    borderRadius: 7,
  },
  removeAttachment: {
    position: 'absolute',
    top: -6,
    right: -6,
    borderRadius: 12,
    width: 20,
    height: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sentPicture: {
    width: 170,
    height: 120,
    borderRadius: 10,
    marginBottom: 8,
  },
  notice: {
    fontFamily: 'Inter_500Medium',
    fontSize: 12,
    lineHeight: 18,
    marginTop: 12,
  },
});