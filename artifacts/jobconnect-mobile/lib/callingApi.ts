import { setBaseUrl } from '@workspace/api-client-react';
export { connectCalling, pollCalls, inviteCall, updateCall, disconnectCalling, closeCallingAccount } from '@workspace/api-client-react';
export type { CallingMember, CallingDescription, CallingCandidate, CallingEvent } from '@workspace/api-client-react';

const apiUrl = process.env.EXPO_PUBLIC_API_URL ?? "http://localhost:8080";
setBaseUrl(apiUrl.replace(/\/+$/, ""));
export function callingOptions(token: string): RequestInit {
  return { headers: { Authorization: `Bearer ${token}` }, signal: callingTimeout(), cache: 'no-store' };
}
export function callingTimeout(): AbortSignal {
  const controller = new AbortController();
  setTimeout(() => controller.abort(), 12000);
  return controller.signal;
}
export function callingError(error: unknown) {
  const data = (error as { data?: { message?: string } })?.data;
  if (data?.message) return data.message;
  if (error instanceof Error && /Permission|NotAllowed|denied/i.test(error.name + error.message)) return 'Allow microphone access (and camera access for video) to make this call. If the preview blocks permissions, open the app in its own browser tab.';
  if (error instanceof Error && /NotFound|DevicesNotFound/i.test(error.name)) return 'No microphone or camera was found. Connect a device or try a voice call.';
  return 'Could not complete this action. Check your connection and try again.';
}
