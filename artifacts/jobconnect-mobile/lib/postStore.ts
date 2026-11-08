import AsyncStorage from '@react-native-async-storage/async-storage';
import { getAccountKey, getCurrentUser, isAccountActive } from './accountStore';
import {
  editCommunityPost, getMemberId, getMemberToken, loadCommunityPosts,
  memberApiError, publishCommunityPost, removeCommunityPost, submitCommunityPostReport,
} from './memberApi';
import type { CommunityPost } from '@workspace/api-client-react';

export type PostMedia = { uri: string; type: 'image' | 'video' };
export type UserPost = {
  id: string;
  body: string;
  media?: PostMedia;
  posted: string;
  likes: number;
  comments: number;
  shares: number;
  ownerId?: string;
  author?: string;
  isJob?: boolean;
  available?: boolean;
  createdAt?: string;
};
export type PostSummary = { id: string; author: string; body: string; posted: string; ownerId?: string };
export type PostComment = { id: string; ownerId?: string; author: string; text: string };
type Flags = { liked: boolean; saved: boolean; muted: boolean; restricted: boolean; blocked: boolean; reported: boolean };
type Metrics = { likes: number; shares: number };
type Report = { postId: string; reporterId: string; reason: string; createdAt: string };
export type ActivityNotification = {
  id: string; postId: string; recipientId: string; actorId: string; actorName: string;
  kind: 'like' | 'comment' | 'share'; body: string; createdAt: string; read: boolean;
};
const STORAGE_KEY = 'jobconnect.posts';
let userPosts: UserPost[] = [];
let communityPosts: CommunityPost[] = [];
let syncedPosts: Record<string, boolean> = {};
let flags: Record<string, Flags> = {};
let metrics: Record<string, Metrics> = {};
let comments: Record<string, PostComment[]> = {
  '1': [{ id: 'sample-1', author: 'Lerato K.', text: 'What time does the event start?' }],
  '2': [{ id: 'sample-2', author: 'Mpho N.', text: 'I have experience with planting and garden care.' }],
};
let summaries: Record<string, PostSummary> = {};
let availability: Record<string, boolean> = {};
let reports: Report[] = [];
let activity: ActivityNotification[] = [];
let postVersion = 0;
let uploadSuccessPending = false;
let loaded: Promise<void> | undefined;
let saveQueue = Promise.resolve();
const listeners = new Set<() => void>();
const emptyFlags = (): Flags => ({ liked: false, saved: false, muted: false, restricted: false, blocked: false, reported: false });
const flagKey = (id: string) => `${getAccountKey()}|${id}`;

export function loadPostStore() {
  if (!loaded) {
    loaded = AsyncStorage.getItem(STORAGE_KEY).then((raw) => {
      if (!raw) return;
      const stored = JSON.parse(raw);
      userPosts = stored.userPosts ?? [];
      syncedPosts = stored.syncedPosts ?? {};
      flags = stored.flags ?? {};
      metrics = stored.metrics ?? {};
      comments = stored.comments ?? comments;
      summaries = stored.summaries ?? {};
      availability = stored.availability ?? {};
      reports = stored.reports ?? [];
      activity = stored.activity ?? [];
      notify(false);
    }).catch((error) => console.error('Could not load saved posts:', error));
  }
  return loaded;
}
function notify(save = true) {
  postVersion += 1;
  listeners.forEach((listener) => listener());
  if (save) {
    const snapshot = JSON.stringify({ userPosts, flags, metrics, comments, summaries, availability, reports, activity, syncedPosts });
    saveQueue = saveQueue.then(() => AsyncStorage.setItem(STORAGE_KEY, snapshot))
      .catch((error) => console.error('Could not save posts:', error));
  }
}
function sameAuthor(left: PostSummary | undefined, right: PostSummary | undefined) {
  if (!left || !right) return false;
  if (left.ownerId || right.ownerId) return !!left.ownerId && left.ownerId === right.ownerId;
  return left.author === right.author;
}
export const getUserPosts = () => userPosts;
export const getCommunityPosts = () => getMemberToken() ? communityPosts : [];
export const getPostVersion = () => postVersion;
export function subscribeToPosts(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
export async function addUserPost(post: UserPost) {
  if (!getCurrentUser() || !getMemberToken()) throw new Error('Sign in before sharing a post.');
  if (post.media) throw new Error('Photo and video posts are not shared between accounts yet. Remove the attachment and post text for now.');
  if (!post.body.trim()) throw new Error('Add text before sharing this post.');
  const saved = await publishCommunityPost({
    clientId: post.id, body: post.body.trim(),
    isJob: post.isJob ?? true, available: post.available ?? true,
  });
  userPosts = [{
    ...post, body: saved.body, createdAt: saved.createdAt,
    ownerId: getAccountKey(), author: saved.author,
  }, ...userPosts.filter((entry) => entry.id !== post.id)];
  communityPosts = [saved, ...communityPosts.filter((entry) => entry.id !== saved.id)];
  syncedPosts[`${getAccountKey()}|${post.id}`] = true;
  summaries[post.id] = { id: post.id, author: saved.author, body: saved.body, posted: post.posted, ownerId: getAccountKey() };
  uploadSuccessPending = true;
  notify();
}
export function registerPostSummary(summary: PostSummary) { summaries[summary.id] = summary; }
export async function updateUserPost(id: string, body: string, media?: PostMedia) {
  const post = userPosts.find(post => post.id === id && post.ownerId === getAccountKey());
  const remote = communityPosts.find(entry =>
    entry.ownerId === getMemberId() && entry.clientId === id,
  );
  if (!getCurrentUser() || !getMemberToken() || (!post && !remote) || media || !body.trim() || body.length > 500) return false;
  try {
    await editCommunityPost(id, {
      clientId: id, body: body.trim(), isJob: post?.isJob ?? remote?.isJob ?? true,
      available: post?.available ?? remote?.available ?? true,
    });
  } catch { return false; }
  userPosts = userPosts.map(post => post.id === id ? { ...post, body: body.trim(), media } : post);
  communityPosts = communityPosts.map(entry => entry.ownerId === getMemberId() && entry.clientId === id
    ? { ...entry, body: body.trim() } : entry);
  if (summaries[id]) summaries[id] = { ...summaries[id], body: body.trim() };
  notify();
  return true;
}
export async function deleteUserPost(id: string) {
  const post = userPosts.find(post => post.id === id && post.ownerId === getAccountKey());
  const remote = communityPosts.find(entry =>
    entry.ownerId === getMemberId() && entry.clientId === id,
  );
  if (!getCurrentUser() || !getMemberToken() || (!post && !remote)) return false;
  try { await removeCommunityPost(id); } catch { return false; }
  userPosts = userPosts.filter(post => post.id !== id);
  delete syncedPosts[`${getAccountKey()}|${id}`];
  communityPosts = communityPosts.filter(entry => !(entry.ownerId === getMemberId() && entry.clientId === id));
  delete summaries[id]; delete metrics[id]; delete comments[id]; delete availability[id];
  Object.keys(flags).filter(key => key.endsWith(`|${id}`)).forEach(key => { delete flags[key]; });
  reports = reports.filter(report => report.postId !== id);
  activity = activity.filter(event => event.postId !== id);
  notify();
  return true;
}
export function getPostInteraction(id: string, defaults = { likes: 0, comments: 0, shares: 0 }) {
  const state = flags[flagKey(id)] ?? emptyFlags();
  const totals = metrics[id] ?? { likes: defaults.likes, shares: defaults.shares };
  const restricted = state.restricted || Object.values(summaries).some((post) =>
    sameAuthor(post, summaries[id]) && flags[flagKey(post.id)]?.restricted,
  );
  return { ...state, restricted, ...totals, comments: (comments[id] ?? []).length };
}
export function togglePostLike(id: string) {
  const interaction = getPostInteraction(id);
  flags[flagKey(id)] = { ...interaction, liked: !interaction.liked };
  metrics[id] = { likes: Math.max(0, interaction.likes + (interaction.liked ? -1 : 1)), shares: interaction.shares };
  if (!interaction.liked) addActivity(id, 'like');
  else activity = activity.filter((event) => !(event.postId === id && event.actorId === getAccountKey() && event.kind === 'like'));
  notify();
}
export function likePost(id: string) {
  if (!getPostInteraction(id).liked) togglePostLike(id);
}
export const getPostComments = (id: string) => comments[id] ?? [];
export function addPostComment(id: string, text: string) {
  if (!text.trim() || !getCurrentUser()) return false;
  const comment = { id: `${Date.now()}-${Math.random()}`, ownerId: getAccountKey(), author: getCurrentUser()!.username, text: text.trim() };
  comments[id] = [...(comments[id] ?? []), comment];
  addActivity(id, 'comment', text.trim());
  notify();
  return true;
}
export function sharePost(id: string) {
  const interaction = getPostInteraction(id);
  metrics[id] = { likes: interaction.likes, shares: interaction.shares + 1 };
  addActivity(id, 'share');
  notify();
}
export async function submitPostReport(id: string, reason: string) {
  if (!reason.trim()) return false;
  if (!getMemberToken()) throw new Error("Please sign in again to report this post.");
  const post = communityPosts.find((entry) => entry.id === id || entry.clientId === id);
  if (!post) throw new Error("This post is not available for reporting.");
  await submitCommunityPostReport(post.id, reason.trim());
  reports.push({ postId: id, reporterId: getAccountKey(), reason: reason.trim(), createdAt: new Date().toISOString() });
  flags[flagKey(id)] = { ...getPostInteraction(id), reported: true };
  notify();
  return true;
}
export function applyPostAction(id: string, action: 'save' | 'mute' | 'restrict' | 'block') {
  const key = ({ save: 'saved', mute: 'muted', restrict: 'restricted', block: 'blocked' } as const)[action];
  const enabled = !getPostInteraction(id)[key];
  const matching = (action === 'mute' || action === 'block' || action === 'restrict')
    ? [...new Set([id, ...Object.values(summaries).filter((post) => sameAuthor(post, summaries[id])).map((post) => post.id)])]
    : [id];
  matching.forEach((postId) => { flags[flagKey(postId)] = { ...getPostInteraction(postId), [key]: enabled }; });
  notify();
}
export function getSavedPosts() {
  const sharedIds = new Set(getCommunityPosts().map((post) => post.id));
  return Object.values(summaries).filter((post) =>
    getPostInteraction(post.id).saved && (sharedIds.has(post.id) || isAccountActive(post.ownerId)),
  );
}
export function getManagedAccounts(action: 'muted' | 'blocked') {
  return [...new Set(Object.values(summaries).filter((post) => getPostInteraction(post.id)[action]).map((post) => post.author))];
}
export function setAccountAction(author: string, action: 'muted' | 'blocked', enabled: boolean) {
  Object.values(summaries).filter((post) => post.author === author).forEach((post) => {
    flags[flagKey(post.id)] = { ...getPostInteraction(post.id), [action]: enabled };
  });
  notify();
}
export function isPostAvailable(id: string, defaultAvailable = true) {
  return availability[id]
    ?? userPosts.find((post) => post.id === id)?.available
    ?? communityPosts.find((post) => post.clientId === id)?.available
    ?? defaultAvailable;
}
export async function setJobAvailability(id: string, available: boolean) {
  const local = userPosts.find((post) => post.id === id && post.ownerId === getAccountKey() && post.isJob);
  const remote = communityPosts.find((post) =>
    post.clientId === id && post.ownerId === getMemberId() && post.isJob,
  );
  if ((!local && !remote) || !getMemberToken()) return false;
  try {
    await editCommunityPost(id, {
      clientId: id, body: local?.body ?? remote!.body,
      isJob: true, available,
    });
  } catch { return false; }
  availability[id] = available;
  userPosts = userPosts.map((post) => post.id === id ? { ...post, available } : post);
  communityPosts = communityPosts.map((post) =>
    post.clientId === id && post.ownerId === getMemberId() ? { ...post, available } : post,
  );
  notify();
  return true;
}
function addActivity(postId: string, kind: ActivityNotification['kind'], body?: string) {
  const post = userPosts.find((candidate) => candidate.id === postId);
  const actor = getCurrentUser();
  if (!post?.ownerId || !actor || post.ownerId === getAccountKey(actor)) return;
  activity = [{
    id: `${Date.now()}-${Math.random()}`, postId, recipientId: post.ownerId,
    actorId: getAccountKey(actor), actorName: actor.username, kind,
    body: body ?? post.body.slice(0, 140), createdAt: new Date().toISOString(), read: false,
  }, ...activity];
}
export function getActivityNotifications() {
  return activity.filter((event) => event.recipientId === getAccountKey());
}
export function markActivityRead() {
  activity = activity.map((event) => event.recipientId === getAccountKey() ? { ...event, read: true } : event);
  notify();
}
export async function refreshPostStore() {
  await loadPostStore();
  await saveQueue;
  const version = postVersion;
  const raw = await AsyncStorage.getItem(STORAGE_KEY);
  if (raw && version === postVersion) {
    const stored = JSON.parse(raw);
    userPosts = stored.userPosts ?? [];
    syncedPosts = stored.syncedPosts ?? {};
    flags = stored.flags ?? {};
    metrics = stored.metrics ?? {};
    comments = stored.comments ?? comments;
    summaries = stored.summaries ?? {};
    availability = stored.availability ?? {};
    reports = stored.reports ?? [];
    activity = stored.activity ?? [];
    notify(false);
  }
  await syncPendingPosts();
}
export async function syncPendingPosts() {
  await loadPostStore();
  if (!getCurrentUser() || !getMemberToken()) return;
  const ownerId = getAccountKey();
  let changed = false;
  for (const post of userPosts) {
    const syncKey = `${ownerId}|${post.id}`;
    if (post.ownerId !== ownerId || syncedPosts[syncKey] || post.media || !post.body.trim()) continue;
    try {
      await publishCommunityPost({
        clientId: post.id, body: post.body.trim(),
        isJob: post.isJob ?? true, available: post.available ?? true,
      });
      syncedPosts[syncKey] = true;
      changed = true;
    } catch {
      // Keep older device-only posts intact if they cannot be imported right now.
      break;
    }
  }
  if (changed) notify();
  try {
    communityPosts = await loadCommunityPosts();
    notify(false);
  } catch (error) {
    throw new Error(memberApiError(error, 'Could not load the shared feed. Please check the API connection and try again.').message);
  }
}
export function removeAccountContent(ownerId: string) {
  const removedIds = new Set(userPosts.filter((post) => post.ownerId === ownerId).map((post) => post.id));
  userPosts = userPosts.filter((post) => !removedIds.has(post.id));
  Object.keys(comments).forEach((id) => { comments[id] = comments[id].filter((comment) => comment.ownerId !== ownerId); });
  Object.keys(flags).filter((key) => key.startsWith(`${ownerId}|`)).forEach((key) => {
    const id = key.slice(ownerId.length + 1);
    if (flags[key].liked && metrics[id]) metrics[id].likes = Math.max(0, metrics[id].likes - 1);
    delete flags[key];
  });
  removedIds.forEach((id) => { delete summaries[id]; delete metrics[id]; delete comments[id]; delete availability[id]; });
  reports = reports.filter((report) => report.reporterId !== ownerId && !removedIds.has(report.postId));
  activity = activity.filter((event) => event.recipientId !== ownerId && event.actorId !== ownerId && !removedIds.has(event.postId));
  notify();
}
export function consumeUploadSuccess() {
  const pending = uploadSuccessPending;
  uploadSuccessPending = false;
  return pending;
}
