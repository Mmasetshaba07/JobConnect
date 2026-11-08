import './callingApi';
import {
  createAdminSession,
  endAdminSession,
  getAdminDashboard,
  getAdminSession,
  listAdminReports,
  updateAdminReport,
} from '@workspace/api-client-react';
import type { AdminDashboard, AdminPostReport } from '@workspace/api-client-react';

const ADMIN_REQUEST_TIMEOUT_MS = 12000;
export type AdminSession = { token: string; email: string; expiresAt: number };
export type { AdminDashboard, AdminPostReport };
export type AdminReportUpdateStatus = 'reviewed' | 'dismissed';

async function withTimeout<T>(parent: AbortSignal | undefined, run: (signal: AbortSignal) => Promise<T>): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ADMIN_REQUEST_TIMEOUT_MS);
  const onParentAbort = () => controller.abort();
  if (parent) {
    if (parent.aborted) controller.abort();
    else parent.addEventListener('abort', onParentAbort);
  }
  try {
    return await run(controller.signal);
  } finally {
    clearTimeout(timer);
    parent?.removeEventListener('abort', onParentAbort);
  }
}

function bearer(token: string, signal: AbortSignal): RequestInit {
  return { headers: { Authorization: `Bearer ${token}` }, signal, cache: 'no-store' };
}

export function adminSignIn(email: string, password: string, signal?: AbortSignal) {
  return withTimeout(signal, s => createAdminSession(
    { email: email.trim().toLowerCase(), password },
    { signal: s, cache: 'no-store', headers: { Authorization: '' } },
  ));
}

export function adminVerify(token: string, signal?: AbortSignal) {
  return withTimeout(signal, s => getAdminSession(bearer(token, s)));
}

export function adminLoadDashboard(token: string, signal?: AbortSignal) {
  return withTimeout(signal, s => getAdminDashboard(bearer(token, s)));
}

export function adminLoadReports(token: string, signal?: AbortSignal) {
  return withTimeout(signal, s => listAdminReports(bearer(token, s)));
}

export function adminUpdateReport(token: string, reportId: string, status: AdminReportUpdateStatus, signal?: AbortSignal) {
  return withTimeout(signal, s => updateAdminReport(reportId, { status }, bearer(token, s)));
}

export async function adminRevoke(token: string): Promise<void> {
  try {
    await withTimeout(undefined, s => endAdminSession({ ...bearer(token, s), keepalive: true }));
  } catch {
    // The local session is discarded even when the network cannot revoke it.
  }
}

export function adminErrorMessage(error: unknown): string {
  const e = error as { name?: string; status?: number; data?: { message?: string } } | undefined;
  if (e?.name === 'AbortError') return 'The sign-in request timed out. Check your connection and try again.';
  if (typeof e?.data?.message === 'string' && e.data.message.trim()) return e.data.message;
  if (e?.status === 401 || e?.status === 403) return 'Incorrect admin email or password.';
  if (e?.status === 429) return 'Too many sign-in attempts. Wait a minute and try again.';
  if (e?.status === 503) return 'Admin sign-in is temporarily unavailable. Try again later.';
  return 'Could not sign in. Check your connection and try again.';
}
