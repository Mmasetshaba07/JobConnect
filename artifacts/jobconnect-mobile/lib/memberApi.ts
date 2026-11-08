import './callingApi';
import {
  createCommunityPost,
  createPostReport,
  createMemberSession,
  closeMemberAccount as closeMemberAccountRequest,
  deleteCommunityPost,
  endMemberSession,
  listCommunityPosts,
  updateCommunityPost,
  updateMemberPassword as updateMemberPasswordRequest,
  startMemberSignupVerification as startMemberSignupVerificationRequest,
  verifyMemberSignup as verifyMemberSignupRequest,
  startMemberPasswordReset as startMemberPasswordResetRequest,
  verifyMemberPasswordReset as verifyMemberPasswordResetRequest,
} from '@workspace/api-client-react';
import type {
  CommunityPost,
  CommunityPostInput,
  MemberCredentials,
  MemberLoginSession,
  MemberAccountClosure,
} from '@workspace/api-client-react';
import { callingTimeout } from './callingApi';

let memberSession: MemberLoginSession | null = null;

export const getMemberToken = () => memberSession?.token ?? null;
export const getMemberId = () => memberSession?.member.id ?? null;

function requestOptions(token: string | null = memberSession?.token ?? null): RequestInit {
  return {
    signal: callingTimeout(),
    cache: 'no-store',
    ...(token ? { headers: { Authorization: `Bearer ${token}` } } : {}),
  };
}

export async function openMemberSession(credentials: MemberCredentials) {
  const result = await createMemberSession(credentials, requestOptions(null));
  memberSession = result;
  return result;
}

export function memberApiError(error: unknown, fallback = 'Could not connect to JobConnect. Check your internet and try again.') {
  const value = error as { status?: number; data?: { message?: string } };
  return {
    status: value?.status,
    message: value?.data?.message || fallback,
  };
}

export async function signOutMember() {
  const token = memberSession?.token;
  memberSession = null;
  if (!token) return;
  try { await endMemberSession(requestOptions(token)); } catch { /* the client discards the token either way */ }
}

export async function closeMemberAccount(action: MemberAccountClosure['action'], password: string) {
  const token = memberSession?.token;
  if (!token) throw new Error('Please sign in again to close this account.');
  await closeMemberAccountRequest({ action, password }, requestOptions(token));
  memberSession = null;
}

export async function updateMemberPassword(currentPassword: string, newPassword: string) {
  const token = memberSession?.token;
  if (!token) throw new Error('Please sign in again before changing your password.');
  try {
    await updateMemberPasswordRequest({ currentPassword, newPassword }, requestOptions(token));
  } catch (error) {
    throw new Error(memberApiError(error, 'Could not change your password. Please try again.').message);
  }
}

export async function startMemberSignupVerification(input: {
  email: string; password: string; name: string; username: string; phoneNumber?: string;
}) {
  await startMemberSignupVerificationRequest(input, requestOptions(null));
}

export async function verifyMemberSignup(email: string, code: string) {
  const session = await verifyMemberSignupRequest({ email, code }, requestOptions(null));
  memberSession = session;
  return session;
}

export async function startMemberPasswordReset(email: string) {
  await startMemberPasswordResetRequest({ email }, requestOptions(null));
}

export async function verifyMemberPasswordReset(email: string, code: string, newPassword: string) {
  await verifyMemberPasswordResetRequest({ email, code, newPassword }, requestOptions(null));
  memberSession = null;
}

export async function loadCommunityPosts() {
  return listCommunityPosts(requestOptions());
}

export async function publishCommunityPost(input: CommunityPostInput): Promise<CommunityPost> {
  return createCommunityPost(input, requestOptions());
}

export async function editCommunityPost(id: string, input: CommunityPostInput): Promise<CommunityPost> {
  return updateCommunityPost(id, input, requestOptions());
}

export async function removeCommunityPost(id: string) {
  return deleteCommunityPost(id, requestOptions());
}

export async function submitCommunityPostReport(postId: string, reason: string) {
  const token = memberSession?.token;
  if (!token) throw new Error("Please sign in again to report this post.");
  return createPostReport(postId, { reason }, requestOptions(token));
}
