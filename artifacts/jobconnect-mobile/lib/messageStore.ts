import AsyncStorage from '@react-native-async-storage/async-storage';
import { getAccountKey, getCurrentUser, getProfileId, getPublicAccount } from './accountStore';

export type Message = {
  id: string; sender: string; recipient: string; text: string; createdAt: number;
  pictureUri?: string; voiceUri?: string; voiceDuration?: number;
  profile?: { id: string; name: string }; replyTo?: string; forwarded?: boolean;
  edited?: boolean; removed?: 'deleted' | 'unsent'; hiddenFor?: string[];
};
const key = 'jobconnect.messages';
let messages: Message[] = [];
let version = 0;
let loaded: Promise<void> | undefined;
let writes = Promise.resolve();
const listeners = new Set<() => void>();
const changed = () => { version++; listeners.forEach(listener => listener()); };
export const subscribeToMessages = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
export const getMessageVersion = () => version;
export function currentMemberId() {
  const account = getCurrentUser();
  return account ? getProfileId(getAccountKey(account), account.name) : '';
}
export function loadMessages() {
  return loaded ??= (async () => {
    const saved = await AsyncStorage.getItem(key);
    if (saved) {
      const parsed: unknown = JSON.parse(saved);
      if (!Array.isArray(parsed)) throw new Error('Conversation history could not be read.');
      messages = parsed;
    }
    changed();
  })().catch(error => { loaded = undefined; throw error; });
}
async function persist(makeNext: () => Message[], actor = currentMemberId()) {
  // Serialize writes so a slower save cannot overwrite a newer edit.
  const write = writes.then(async () => {
    if (!actor || currentMemberId() !== actor) throw new Error('The signed-in account changed. Please try again.');
    const next = makeNext();
    await AsyncStorage.setItem(key, JSON.stringify(next));
    messages = next;
    changed();
  });
  writes = write.catch(() => {});
  return write;
}
export function conversation(peer: string) {
  const me = currentMemberId();
  if (!me) return [];
  return messages.filter(message => (
    message.sender === me && message.recipient === peer || message.sender === peer && message.recipient === me
  ) && !message.hiddenFor?.includes(me));
}
export function conversationPeers() {
  const me = currentMemberId();
  return [...new Set(messages.filter(message => (message.sender === me || message.recipient === me) && !message.hiddenFor?.includes(me))
    .map(message => message.sender === me ? message.recipient : message.sender))];
}
export function messagePreview(message: Message) {
  return message.removed ? message.removed === 'unsent' ? 'Message unsent' : 'Message deleted' :
    message.text || (message.voiceUri ? 'Voice note' : message.profile ? `Profile: ${message.profile.name}` : 'Picture');
}
export async function sendMessage(recipient: string, content: Omit<Message, 'id' | 'sender' | 'recipient' | 'createdAt'>) {
  const sender = currentMemberId();
  await loadMessages();
  if (!sender) throw new Error('Log in to send messages.');
  if (!recipient || recipient === sender) throw new Error('Choose another user.');
  if (!recipient.startsWith('sample:') && !getPublicAccount(recipient)) throw new Error('This user is unavailable.');
  if (!content.text.trim() && !content.pictureUri && !content.voiceUri && !content.profile) throw new Error('Write a message first.');
  const message: Message = { ...content, id: `${Date.now()}-${Math.random().toString(36).slice(2)}`, sender, recipient, createdAt: Date.now() };
  await persist(() => [...messages, message], sender);
  return message;
}
export async function updateMessage(id: string, action: 'edit' | 'delete-me' | 'delete-all' | 'unsend', text = '') {
  const me = currentMemberId();
  await loadMessages();
  await persist(() => {
  const message = messages.find(candidate => candidate.id === id);
  if (!me || !message || (message.sender !== me && message.recipient !== me)) throw new Error('Message is unavailable.');
  if (action !== 'delete-me' && message.sender !== me) throw new Error('Only messages you sent can be changed for everyone.');
  if (action === 'edit' && (!text.trim() || message.removed || !message.text || message.profile)) throw new Error('Only an existing text message can be edited.');
  return messages.map(candidate => candidate.id !== id ? candidate : action === 'delete-me'
    ? { ...candidate, hiddenFor: [...new Set([...(candidate.hiddenFor ?? []), me])] }
    : action === 'edit' ? { ...candidate, text: text.trim(), edited: true }
    : { id: candidate.id, sender: candidate.sender, recipient: candidate.recipient, createdAt: candidate.createdAt,
      hiddenFor: candidate.hiddenFor, text: '', removed: action === 'unsend' ? 'unsent' as const : 'deleted' as const });
  }, me);
}

export async function seedExampleConversation(peer: string, texts: string[]) {
  const me = currentMemberId();
  if (!me || !peer.startsWith('sample:')) return;
  await loadMessages();
  await persist(() => [
    ...messages,
    ...texts.map((text, index): Message => ({ id: `example:${me}:${peer}:${index}`, sender: peer, recipient: me, text, createdAt: 1791792000000 + index }))
      .filter(message => !messages.some(existing => existing.id === message.id)),
  ], me);
}
